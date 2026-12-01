'use client';

import { clientAuthenticated } from '@gredice/client';
import { Button } from '@gredice/ui/Button';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import {
    type AdventReminderPreferences,
    AdventRequestError,
    type AdventScope,
} from '../../hooks/adventCampaignRequests';
import { usePushPermissionOnboarding } from '../../hooks/usePushPermissionOnboarding';
import { useAdventDateSimulation } from '../../hud/AdventDateSimulationProvider';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';

type AdventReminderSettingsProps =
    | { mode: 'live'; scope: AdventScope }
    | { mode: 'simulation' };

const reminderTimeZones = Array.from(
    new Set([
        'UTC',
        'Europe/Zagreb',
        ...(Intl.supportedValuesOf?.('timeZone') ?? []),
    ]),
);
function reminderRoute() {
    return clientAuthenticated().api['advent-reminders'][':campaignId'];
}

function formatReminderTime(minute: number) {
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

function channelLabel(channel: AdventReminderPreferences['channel']) {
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

type ReminderDraft = Pick<
    AdventReminderPreferences,
    'enabled' | 'channel' | 'timeZone'
> & { time: string };

function ReminderForm({
    settings,
    canEnable,
    pushAvailable,
    enablePush,
    save,
    busy,
}: {
    settings: AdventReminderPreferences;
    canEnable: boolean;
    pushAvailable: boolean;
    enablePush?: () => Promise<boolean>;
    save: (
        settings: AdventReminderPreferences,
    ) => Promise<AdventReminderPreferences>;
    busy: boolean;
}) {
    const fieldId = useId();
    const [edits, setEdits] = useState<Partial<ReminderDraft>>({});
    const baseline = {
        enabled: settings.enabled,
        channel: settings.channel,
        timeZone: settings.timeZone,
        time: formatReminderTime(settings.minuteOfDay),
    };
    const draft = { ...baseline, ...edits };
    const [status, setStatus] = useState<{
        error: boolean;
        message: string;
    } | null>(null);
    const [isEnablingPush, setIsEnablingPush] = useState(false);
    const disabled = busy || isEnablingPush;
    const missingPush =
        draft.enabled && draft.channel === 'push' && !pushAvailable;
    const [hours, minutes] = draft.time.split(':').map(Number);
    const minuteOfDay = (hours ?? NaN) * 60 + (minutes ?? NaN);
    const validTime =
        Number.isInteger(minuteOfDay) && minuteOfDay >= 0 && minuteOfDay < 1440;
    const hasChanges =
        draft.enabled !== baseline.enabled ||
        (draft.enabled &&
            (draft.channel !== baseline.channel ||
                draft.timeZone !== baseline.timeZone ||
                draft.time !== baseline.time));
    const canSave =
        !disabled &&
        hasChanges &&
        (!draft.enabled || (canEnable && !missingPush && validTime));

    function updateDraft<Key extends keyof ReminderDraft>(
        key: Key,
        value: ReminderDraft[Key],
    ) {
        setEdits((previous) => {
            const next = { ...previous, [key]: value };
            if (value === baseline[key]) delete next[key];
            return next;
        });
    }

    return (
        <form
            className="space-y-3"
            onSubmit={async (event) => {
                event.preventDefault();
                if (!canSave) return;
                setStatus(null);
                try {
                    const saved = await save(
                        draft.enabled
                            ? {
                                  enabled: true,
                                  channel: draft.channel,
                                  timeZone: draft.timeZone,
                                  minuteOfDay,
                              }
                            : { ...settings, enabled: false },
                    );
                    setEdits({});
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
            <GameSettingsRow
                label="Podsjeti me na današnje vratašce"
                labelId={`${fieldId}-enabled`}
                description="Na zajedničkom računu stiže jedan podsjetnik dnevno."
                descriptionId={`${fieldId}-hint`}
            >
                <GameToggle
                    aria-labelledby={`${fieldId}-enabled`}
                    aria-describedby={`${fieldId}-hint`}
                    checked={draft.enabled}
                    disabled={disabled || (!canEnable && !draft.enabled)}
                    onCheckedChange={(enabled) =>
                        updateDraft('enabled', enabled)
                    }
                />
            </GameSettingsRow>
            {draft.enabled && canEnable && (
                <fieldset
                    className="grid gap-3 sm:grid-cols-2"
                    disabled={disabled}
                >
                    <GameInput
                        label="Vrijeme"
                        type="time"
                        required
                        value={draft.time}
                        onChange={(event) =>
                            updateDraft('time', event.target.value)
                        }
                    />
                    <GameInput
                        label="Vremenska zona"
                        list={`${fieldId}-zones`}
                        required
                        maxLength={100}
                        value={draft.timeZone}
                        onChange={(event) =>
                            updateDraft('timeZone', event.target.value)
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
                                updateDraft(
                                    'channel',
                                    event.target.value === 'push'
                                        ? 'push'
                                        : 'in_app',
                                )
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
            <Button type="submit" disabled={!canSave}>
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
        mutationFn: async (settings: AdventReminderPreferences) => {
            const response = await reminderRoute().$put({
                param,
                json: { expectedAccountId: scope.accountId, settings },
            });
            if (!response.ok) throw await AdventRequestError.from(response);
            return (await response.json()).settings;
        },
        onSuccess: (settings) => {
            queryClient.setQueryData<typeof query.data>(
                queryKey,
                (current) => current && { ...current, settings },
            );
            void queryClient.invalidateQueries({ queryKey });
        },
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

function SimulatedReminderSettings() {
    const simulation = useAdventDateSimulation();
    if (!simulation.active) return null;

    return (
        <>
            <p className="mb-2 text-sm">
                Ogledne postavke. Obavijesti se ne šalju.
            </p>
            <ReminderForm
                settings={simulation.reminderPreferences}
                canEnable={simulation.calendar.campaign.status !== 'closed'}
                pushAvailable
                busy={false}
                save={async (settings) => {
                    simulation.saveReminderPreferences(settings);
                    return settings;
                }}
            />
        </>
    );
}

export function AdventReminderSettings(props: AdventReminderSettingsProps) {
    return (
        <GameSettingsCard className="w-full space-y-3 p-3 text-left">
            <h3 className="font-bold">Postavke podsjetnika</h3>
            {props.mode === 'live' ? (
                <LiveReminderSettings scope={props.scope} />
            ) : (
                <SimulatedReminderSettings />
            )}
        </GameSettingsCard>
    );
}
