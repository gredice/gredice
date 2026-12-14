'use client';
import {
    advent2026EndsAt,
    advent2026SurveyKey,
} from '@gredice/storage/adventPhysicalGiftSurveyContract';
import { Button } from '@gredice/ui/Button';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { useEffect, useState, useTransition } from 'react';
import {
    previewSurveyAudienceAction,
    type SurveyPreviewActionState,
    searchSurveyAudienceAction,
    sendSurveyAction,
} from './actions';

export function SurveySendPanel({
    survey,
}: {
    survey: {
        activeVersionId: string | null;
        id: string;
        key: string;
        title: string;
    };
}) {
    const advent = survey.key === advent2026SurveyKey;
    const [target, setTarget] = useState(advent ? 'advent-2026' : 'shared');
    const [name, setName] = useState(`${survey.title} · ručno slanje`);
    const [input, setInput] = useState('');
    const [search, setSearch] = useState('');
    const [matches, setMatches] = useState<
        Awaited<ReturnType<typeof searchSurveyAudienceAction>>
    >([]);
    const [inApp, setInApp] = useState(true);
    const [email, setEmail] = useState(false);
    const [state, setState] = useState<SurveyPreviewActionState>({});
    const [pending, start] = useTransition();
    const [sent, setSent] = useState(false);
    const preview = state.preview;
    useEffect(() => {
        let canceled = false;
        setMatches([]);
        if (search.trim().length < 2) return;
        const timer = setTimeout(() => {
            void searchSurveyAudienceAction(search)
                .then((rows) => {
                    if (!canceled) setMatches(rows);
                })
                .catch(() => {
                    if (!canceled)
                        setState({ message: 'Pretraga nije uspjela.' });
                });
        }, 250);
        return () => {
            canceled = true;
            clearTimeout(timer);
        };
    }, [search]);
    function act() {
        const data = new FormData();
        data.set('surveyId', survey.id);
        data.set('surveyKey', survey.key);
        data.set('versionId', survey.activeVersionId ?? '');
        data.set('name', name);
        data.set('targetType', target);
        data.set(
            target === 'explicit'
                ? 'explicitRecipients'
                : target === 'users'
                  ? 'userIds'
                  : 'accountIds',
            input,
        );
        if (inApp) data.set('inApp', 'on');
        if (email) data.set('email', 'on');
        if (preview) {
            data.set('requestId', preview.id);
            data.set('fingerprint', preview.fingerprint);
        }
        start(async () => {
            try {
                const result = preview
                    ? await sendSurveyAction(data)
                    : await previewSurveyAudienceAction(data);
                setState(result);
                if (preview) setSent(true);
            } catch {
                setState({
                    message: 'Radnja nije potvrđena. Provjeri povijest slanja.',
                });
                if (preview) setSent(true);
            }
        });
    }
    return (
        <div className="space-y-4">
            <fieldset
                className="min-w-0 space-y-3"
                disabled={pending || sent}
                onChange={() => setState({})}
            >
                <Input
                    fullWidth
                    label="Naziv slanja"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                {advent ? (
                    <p>
                        Jedan odgovor po računu s ostvarenom nagradom. Uključeni
                        su samo računi bez pozivnice. Samo obavijest u
                        aplikaciji od 26. prosinca 2026.
                    </p>
                ) : (
                    <>
                        <label className="block text-sm">
                            Tko odgovara?
                            <select
                                className="mt-1 h-10 w-full rounded-md border bg-field px-2"
                                value={target}
                                onChange={(e) => {
                                    setTarget(e.target.value);
                                    setInput('');
                                    setSearch('');
                                }}
                            >
                                <option value="shared">
                                    Jedan odgovor po računu
                                </option>
                                <option value="accounts">
                                    Svaki član računa zasebno
                                </option>
                                <option value="explicit">
                                    Odabrani korisnici na računu
                                </option>
                                <option value="users">
                                    Korisnici na svim svojim računima
                                </option>
                            </select>
                        </label>
                        <Input
                            fullWidth
                            label="Pronađi primatelje"
                            placeholder="Ime, e-pošta ili ID"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                        {matches.length > 0 && (
                            <div className="max-h-52 divide-y overflow-auto rounded-md border">
                                {matches.map((m) => (
                                    <button
                                        type="button"
                                        className="block w-full px-3 py-2 text-left text-sm hover:bg-muted"
                                        key={m.accountId + m.userId}
                                        onClick={() => {
                                            const row =
                                                target === 'explicit'
                                                    ? m.accountId +
                                                      ' ' +
                                                      m.userId
                                                    : target === 'users'
                                                      ? m.userId
                                                      : m.accountId;
                                            setInput(
                                                [
                                                    ...new Set(
                                                        [
                                                            ...input.split(
                                                                '\n',
                                                            ),
                                                            row,
                                                        ].filter(Boolean),
                                                    ),
                                                ].join('\n'),
                                            );
                                            setSearch('');
                                            setState({});
                                        }}
                                    >
                                        {m.displayName || m.userName}
                                        <span className="block break-all text-xs text-muted-foreground">
                                            {m.accountId}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        )}
                        <label className="block text-sm">
                            {target === 'explicit'
                                ? 'ID računa i korisnika po retku'
                                : target === 'users'
                                  ? 'ID korisnika'
                                  : 'ID računa'}
                            <textarea
                                rows={3}
                                className="mt-1 w-full rounded-md border bg-field p-2"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                            />
                        </label>
                        <div className="flex flex-wrap gap-3">
                            <Checkbox
                                label="Obavijest u aplikaciji"
                                checked={inApp}
                                disabled={pending || sent}
                                onCheckedChange={(v) => {
                                    setState({});
                                    setInApp(v === true);
                                }}
                            />
                            <Checkbox
                                label="E-pošta"
                                checked={email}
                                disabled={pending || sent}
                                onCheckedChange={(v) => {
                                    setState({});
                                    setEmail(v === true);
                                }}
                            />
                        </div>
                        {!email && !inApp && (
                            <p role="alert">Odaberi barem jedan kanal.</p>
                        )}
                    </>
                )}
            </fieldset>
            {!survey.activeVersionId && <p>Najprije objavi verziju ankete.</p>}
            {preview && (
                <div
                    className="space-y-2 rounded-lg bg-muted p-3 text-sm"
                    aria-live="polite"
                >
                    <strong>Dodjele · {preview.targetCount}</strong>
                    <p>
                        Računi · {preview.accountCount} &nbsp; Korisnici ·{' '}
                        {preview.userCount}
                    </p>
                    <p>
                        Obavijesti · {preview.notificationCount} &nbsp; E-poruke
                        · {preview.emailCount}
                    </p>
                    <p>Uklonjeni duplikati · {preview.duplicateCount}</p>
                    <details>
                        <summary>Prvi primatelji</summary>
                        {preview.sample.map((row) => (
                            <p key={row} className="break-all">
                                {row}
                            </p>
                        ))}
                    </details>
                </div>
            )}
            {state.message && (
                <p
                    role="status"
                    className={
                        state.success ? 'text-sm' : 'text-sm text-destructive'
                    }
                >
                    {state.message}
                </p>
            )}
            {sent ? (
                <Button
                    variant="outlined"
                    onClick={() => {
                        setSent(false);
                        setState({});
                        setInput('');
                    }}
                >
                    Novo slanje
                </Button>
            ) : (
                <Button
                    fullWidth
                    onClick={act}
                    loading={pending}
                    disabled={
                        pending ||
                        !survey.activeVersionId ||
                        (!advent && !input.trim()) ||
                        (!inApp && !email) ||
                        Boolean(
                            preview && advent && Date.now() < advent2026EndsAt,
                        )
                    }
                >
                    {preview ? 'Potvrdi i pošalji' : 'Pregledaj publiku'}
                </Button>
            )}
        </div>
    );
}
