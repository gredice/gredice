'use client';

import { clientAuthenticated } from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import {
    AdventRequestError,
    type AdventScope,
} from '../../hooks/adventCampaignRequests';
import { usePushPermissionOnboarding } from '../../hooks/usePushPermissionOnboarding';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';

type AdventReminderSettingsProps =
    | { mode: 'live'; scope: AdventScope }
    | { mode: 'simulation' };

type ReminderRoute = ReturnType<
    typeof clientAuthenticated
>['api']['advent-reminders'][':campaignId'];
type Preferences = Parameters<ReminderRoute['$put']>[0]['json']['settings'];
const reminderTimeZones = Array.from(
    new Set([
        'UTC',
        'Europe/Zagreb',
        ...(Intl.supportedValuesOf?.('timeZone') ?? []),
    ]),
);
const previewPreferences = {
    enabled: false,
    channel: 'in_app',
    minuteOfDay: 18 * 60,
    timeZone: 'Europe/Zagreb',
} satisfies Preferences;

function reminderRoute() {
    return clientAuthenticated().api['advent-reminders'][':campaignId'];
}

function formatReminderTime(minute: number) {
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function channelLabel(channel: Preferences['channel']) {
    return channel === 'push' ? 'Obavijest preglednika' : 'Obavijest u vrtu';
}

function errorMessage(error: unknown) {
    if (
        error instanceof AdventRequestError &&
        error.code === 'ADVENT_REMINDER_TIMEZONE_UNAVAILABLE'
    ) {
        return 'Odabrana vremenska zona nije dostupna.';
    }
    if (
        error instanceof AdventRequestError &&
        error.code === 'ADVENT_REMINDER_PUSH_UNAVAILABLE'
    ) {
        return 'Najprije omogući obavijesti preglednika.';
    }
    return 'Spremanje podsjetnika nije uspjelo. Pokušaj ponovno.';
}

function ReminderForm({
    settings,
    canEnable,
    pushAvailable,
    enablePush,
    save,
    busy,
}: {
    settings: Preferences;
    canEnable: boolean;
    pushAvailable: boolean;
    enablePush?: () => Promise<boolean>;
    save: (settings: Preferences) => Promise<Preferences>;
    busy: boolean;
}) {
    const fieldId = useId();
    const [draft, setDraft] = useState(settings);
    const [time, setTime] = useState(() =>
        formatReminderTime(settings.minuteOfDay),
    );
    const [status, setStatus] = useState<{
        error: boolean;
        message: string;
    } | null>(null);
    const [isEnablingPush, setIsEnablingPush] = useState(false);
    const disabled = busy || isEnablingPush;
    const missingPush =
        draft.enabled && draft.channel === 'push' && !pushAvailable;
    const [hours, minutes] = time.split(':').map(Number);
    const minuteOfDay = (hours ?? NaN) * 60 + (minutes ?? NaN);

    return (
        <form
            className="space-y-3"
            onSubmit={async (event) => {
                event.preventDefault();
                if (disabled || missingPush || !Number.isInteger(minuteOfDay))
                    return;
                setStatus(null);
                try {
                    const saved = await save({ ...draft, minuteOfDay });
                    setDraft(saved);
                    setStatus({
                        error: false,
                        message: saved.enabled
                            ? 'Podsjetnik je spremljen.'
                            : 'Podsjetnik je isključen.',
                    });
                } catch (error) {
                    setStatus({ error: true, message: errorMessage(error) });
                }
            }}
        >
            <label
                className="flex items-center gap-2 font-semibold"
                htmlFor={`${fieldId}-enabled`}
            >
                <input
                    id={`${fieldId}-enabled`}
                    type="checkbox"
                    checked={draft.enabled}
                    disabled={disabled || (!canEnable && !draft.enabled)}
                    onChange={(event) =>
                        setDraft({ ...draft, enabled: event.target.checked })
                    }
                />
                Podsjeti me na današnje vratašce
            </label>
            <p className="text-sm">
                Na zajedničkom računu stiže jedan podsjetnik dnevno.
            </p>
            {draft.enabled && canEnable && (
                <fieldset
                    className="grid gap-3 sm:grid-cols-2"
                    disabled={disabled}
                >
                    <GameInput
                        label="Vrijeme"
                        type="time"
                        required
                        value={time}
                        onChange={(event) => setTime(event.target.value)}
                    />
                    <GameInput
                        label="Vremenska zona"
                        list={`${fieldId}-zones`}
                        required
                        maxLength={100}
                        value={draft.timeZone}
                        onChange={(event) =>
                            setDraft({ ...draft, timeZone: event.target.value })
                        }
                    />
                    <datalist id={`${fieldId}-zones`}>
                        {reminderTimeZones.map((timeZone) => (
                            <option key={timeZone} value={timeZone} />
                        ))}
                    </datalist>
                    <label
                        className="grid gap-1 text-sm font-semibold sm:col-span-2"
                        htmlFor={`${fieldId}-channel`}
                    >
                        Kanal
                        <select
                            id={`${fieldId}-channel`}
                            className="min-h-11 rounded-xl border bg-background px-3 text-foreground"
                            value={draft.channel}
                            onChange={(event) =>
                                setDraft({
                                    ...draft,
                                    channel:
                                        event.target.value === 'push'
                                            ? 'push'
                                            : 'in_app',
                                })
                            }
                        >
                            <option value="in_app">
                                {channelLabel('in_app')}
                            </option>
                            <option value="push">{channelLabel('push')}</option>
                        </select>
                    </label>
                </fieldset>
            )}
            {missingPush && canEnable && enablePush && (
                <Button
                    type="button"
                    disabled={disabled}
                    onClick={async () => {
                        setIsEnablingPush(true);
                        setStatus(null);
                        try {
                            if (!(await enablePush()))
                                setStatus({
                                    error: true,
                                    message:
                                        'Obavijesti preglednika nije moguće omogućiti. Provjeri dozvole preglednika ili odaberi obavijest u vrtu.',
                                });
                        } catch {
                            setStatus({
                                error: true,
                                message:
                                    'Obavijesti preglednika trenutačno nije moguće omogućiti.',
                            });
                        } finally {
                            setIsEnablingPush(false);
                        }
                    }}
                >
                    Omogući obavijesti preglednika
                </Button>
            )}
            {!canEnable && <p className="text-sm">Darivanje je završilo.</p>}
            <Button
                type="submit"
                disabled={
                    disabled || missingPush || (draft.enabled && !canEnable)
                }
            >
                Spremi podsjetnik
            </Button>
            {status && (
                <p role={status.error ? 'alert' : 'status'} className="text-sm">
                    {status.message}
                </p>
            )}
        </form>
    );
}

function LiveReminderSettings({ scope }: { scope: AdventScope }) {
    const queryClient = useQueryClient();
    const queryKey = [
        'advent-reminders',
        scope.campaignId,
        scope.accountId,
        scope.userId,
    ];
    const param = { campaignId: scope.campaignId };
    const push = usePushPermissionOnboarding();
    const query = useQuery({
        queryKey,
        queryFn: async ({ signal }) => {
            const response = await reminderRoute().$get(
                { param, query: { expectedAccountId: scope.accountId } },
                { init: { signal } },
            );
            if (!response.ok) throw await AdventRequestError.from(response);
            return response.json();
        },
        retry: false,
    });
    const save = useMutation({
        mutationFn: async (settings: Preferences) => {
            const response = await reminderRoute().$put({
                param,
                json: { expectedAccountId: scope.accountId, settings },
            });
            if (!response.ok) throw await AdventRequestError.from(response);
            return (await response.json()).settings;
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey }),
        retry: false,
    });
    if (query.isError) {
        return (
            <p role="alert" className="text-sm">
                Postavke podsjetnika nisu učitane.{' '}
                <Button type="button" onClick={() => void query.refetch()}>
                    Pokušaj ponovno
                </Button>
            </p>
        );
    }
    if (!query.data)
        return (
            <p role="status" className="text-sm">
                Učitavanje podsjetnika…
            </p>
        );

    return (
        <ReminderForm
            settings={query.data.settings}
            canEnable={query.data.canEnable}
            pushAvailable={query.data.pushAvailable}
            busy={save.isPending}
            save={save.mutateAsync}
            enablePush={async () => {
                if ((await push.requestPermission()) !== 'subscribed')
                    return false;
                const refreshed = await query.refetch();
                return refreshed.data?.pushAvailable ?? false;
            }}
        />
    );
}

export function AdventReminderSettings(props: AdventReminderSettingsProps) {
    const [expanded, setExpanded] = useState(false);
    const [preview, setPreview] = useState<Preferences>(previewPreferences);
    const regionId = useId();
    return (
        <GameSettingsCard className="w-full space-y-3 p-3 text-left">
            <Button
                type="button"
                className="min-h-11"
                aria-expanded={expanded}
                aria-controls={regionId}
                onClick={() => setExpanded(!expanded)}
            >
                Postavke podsjetnika
            </Button>
            <div id={regionId} hidden={!expanded}>
                {expanded &&
                    (props.mode === 'live' ? (
                        <LiveReminderSettings scope={props.scope} />
                    ) : (
                        <>
                            <p className="mb-2 text-sm">
                                Ogledne postavke. Obavijesti se ne šalju.
                            </p>
                            <ReminderForm
                                settings={preview}
                                canEnable
                                pushAvailable
                                busy={false}
                                save={async (settings) => {
                                    setPreview(settings);
                                    return settings;
                                }}
                            />
                        </>
                    ))}
            </div>
        </GameSettingsCard>
    );
}
