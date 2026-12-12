'use client';

import { Button } from '@gredice/ui/Button';
import { Card } from '@gredice/ui/Card';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useState } from 'react';
import {
    campaignStatusAction,
    reviewCampaignAction,
    sendTestNotificationAction,
} from './actions';
import { CampaignFields } from './CampaignFields';
import { ChannelPreview } from './ChannelPreview';
import { campaignStatuses, channels, initialDraft } from './campaignDraft';

type Campaign = NonNullable<
    Awaited<ReturnType<typeof reviewCampaignAction>>['campaign']
>;
type Action = 'test' | 'review' | 'queue' | 'cancel' | 'check' | 'edit';

function dateTime(value: Date) {
    const format = new Intl.DateTimeFormat('hr-HR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'shortOffset',
    });
    return `${format.format(value)} · ${format.resolvedOptions().timeZone}`;
}

export function NotificationComposerClient() {
    const [draft, setDraft] = useState(initialDraft);
    const [schedule, setSchedule] = useState('');
    const [campaign, setCampaign] = useState<Campaign>();
    const [pending, setPending] = useState<Action>();
    const [error, setError] = useState('');
    const [tested, setTested] = useState(false);
    const [unknown, setUnknown] = useState(false);
    const busy = Boolean(pending);
    const reviewing = campaign?.status === 'draft';

    function edit(reset: boolean) {
        setCampaign(undefined);
        setError('');
        setTested(false);
        if (reset) {
            setDraft(initialDraft);
            setSchedule('');
        }
    }

    async function run(action: Action) {
        if (pending) return;
        setPending(action);
        setError('');
        setTested(false);
        try {
            if (action === 'test') {
                const result = await sendTestNotificationAction(draft);
                if (result.error) setError(result.error);
                else setTested(true);
            } else if (action === 'review') {
                // datetime-local uses this browser's zone. Send an instant so
                // the server never interprets the wall time in its own zone.
                const when = schedule ? new Date(schedule) : null;
                if (
                    when &&
                    (Number.isNaN(when.getTime()) ||
                        when.getHours() !== Number(schedule.slice(11, 13)))
                ) {
                    setError('Odaberite valjano lokalno vrijeme slanja.');
                    return;
                }
                const result = await reviewCampaignAction(draft, when);
                if (result.campaign) setCampaign(result.campaign);
                else setError(result.error);
            } else if (campaign) {
                const result = await campaignStatusAction(campaign.id, action);
                if (action === 'edit' && result.status === 'cancelled') {
                    edit(false);
                } else if (result.status) {
                    setCampaign({ ...campaign, status: result.status });
                    setUnknown(false);
                } else setError(result.error);
            }
        } catch {
            if (campaign) {
                setUnknown(true);
                setError(
                    'Odgovor poslužitelja nije dostupan. Provjerite status kampanje prije nastavka.',
                );
            } else {
                setError(
                    action === 'test'
                        ? 'Slanje testa nije potvrđeno.'
                        : 'Pregled nije dostupan. Pokušajte ponovno.',
                );
            }
        } finally {
            setPending(undefined);
        }
    }

    return (
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card className="min-w-0 p-4">
                {campaign ? (
                    <Stack
                        spacing={4}
                        className="text-sm [overflow-wrap:anywhere]"
                    >
                        <Typography level="h5">
                            {reviewing && !unknown
                                ? 'Pregled'
                                : 'Status kampanje'}
                        </Typography>
                        <div role="status">
                            <p className="font-semibold">
                                {campaign.draft.name} ·{' '}
                                {unknown
                                    ? 'Status nije potvrđen'
                                    : campaignStatuses[campaign.status]}
                            </p>
                            <p className="text-xs text-muted-foreground">
                                Spremljeno {dateTime(campaign.savedAt)} · #
                                {campaign.id.slice(0, 8)}
                            </p>
                        </div>
                        <dl className="grid gap-3 border-y py-3">
                            <div>
                                <dt className="text-muted-foreground">
                                    Primatelji
                                </dt>
                                <dd>
                                    Svi korisnici prema postavkama obavijesti
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Procijenjeni doseg
                                </dt>
                                <dd>
                                    {campaign.targetCount} primatelja ·{' '}
                                    {campaign.userCount} korisnika na{' '}
                                    {campaign.accountCount} računa
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Kanali
                                </dt>
                                <dd>
                                    {channels
                                        .filter(
                                            ({ key }) => campaign.draft[key],
                                        )
                                        .map(({ label }) => label)
                                        .join(', ')}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Vrijeme slanja
                                </dt>
                                <dd>
                                    {campaign.scheduledAt
                                        ? dateTime(campaign.scheduledAt)
                                        : `Odmah nakon potvrde · ${dateTime(campaign.savedAt)} (vrijeme pregleda)`}
                                </dd>
                            </div>
                        </dl>
                        <div className="flex flex-wrap gap-2">
                            {reviewing && !unknown && (
                                <>
                                    <Button
                                        variant="outlined"
                                        disabled={busy}
                                        loading={pending === 'edit'}
                                        onClick={() => run('edit')}
                                    >
                                        Uredi skicu
                                    </Button>
                                    <Button
                                        disabled={busy || !campaign.targetCount}
                                        loading={pending === 'queue'}
                                        onClick={() => run('queue')}
                                    >
                                        {campaign.scheduledAt
                                            ? 'Zakaži slanje'
                                            : 'Stavi u red za slanje'}
                                    </Button>
                                </>
                            )}
                            {(!reviewing || unknown) && (
                                <Button
                                    variant="outlined"
                                    disabled={busy}
                                    loading={pending === 'check'}
                                    onClick={() => run('check')}
                                >
                                    Provjeri status
                                </Button>
                            )}
                            {!unknown &&
                                ['draft', 'queued', 'scheduled'].includes(
                                    campaign.status,
                                ) && (
                                    <Button
                                        variant="plain"
                                        color="neutral"
                                        disabled={busy}
                                        loading={pending === 'cancel'}
                                        onClick={() => run('cancel')}
                                    >
                                        {reviewing
                                            ? 'Odbaci skicu'
                                            : 'Otkaži slanje'}
                                    </Button>
                                )}
                            {!unknown && !reviewing && (
                                <Button
                                    variant="plain"
                                    disabled={busy}
                                    onClick={() => edit(true)}
                                >
                                    Nova kampanja
                                </Button>
                            )}
                        </div>
                    </Stack>
                ) : (
                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            void run('review');
                        }}
                    >
                        <fieldset disabled={busy} className="min-w-0">
                            <CampaignFields
                                draft={draft}
                                disabled={busy}
                                onChange={(update) => {
                                    setDraft({ ...draft, ...update });
                                    setTested(false);
                                    setError('');
                                }}
                                schedule={schedule}
                                onSchedule={(value) => {
                                    setSchedule(value);
                                    setError('');
                                }}
                            />
                            <div className="flex flex-wrap gap-2 mt-4">
                                <Button
                                    type="submit"
                                    disabled={busy}
                                    loading={pending === 'review'}
                                >
                                    Spremi i pregledaj
                                </Button>
                                <Button
                                    type="button"
                                    disabled={busy}
                                    variant="outlined"
                                    loading={pending === 'test'}
                                    onClick={() => run('test')}
                                >
                                    Pošalji test sebi u aplikaciju
                                </Button>
                            </div>
                            {tested && (
                                <p role="status" className="text-sm mt-2">
                                    Testna obavijest poslana je samo vama u
                                    aplikaciju.
                                </p>
                            )}
                        </fieldset>
                    </form>
                )}
                {error && (
                    <p role="alert" className="mt-3 text-sm text-red-600">
                        {error}
                    </p>
                )}
            </Card>
            <ChannelPreview
                key={campaign?.id ?? 'draft'}
                draft={campaign?.draft ?? draft}
            />
        </div>
    );
}
