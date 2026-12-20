import { clientAuthenticated, listPushDevices } from '@gredice/client';
import { GameMailboxIcon } from '@gredice/ui/GameIcons';
import {
    Approved,
    Desktop,
    Device,
    Empty,
    Laptop,
    Megaphone,
    Tablet,
} from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { cx } from '@gredice/ui/utils';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import {
    browserPushNeedsSubscriptionRecovery,
    currentPushDevicePermissionReconciliation,
    pushDeviceNeedsSubscriptionRecovery,
} from '../../hooks/pushSubscription';
import { useMarkAllNotificationsRead } from '../../hooks/useMarkAllNotificationsRead';
import {
    type NotificationPreferenceUpdate,
    useNotificationPreferences,
    useSaveNotificationPreferences,
} from '../../hooks/useNotificationPreferences';
import {
    type PushSetupStatus,
    usePushPermissionOnboarding,
} from '../../hooks/usePushPermissionOnboarding';
import { NotificationList } from '../../hud/NotificationList';
import {
    isNotificationsView,
    type NotificationsFilter,
    type NotificationsView,
} from '../../notificationFilters';
import { gameSwapClassName } from '../../shared-ui/game-motion';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { GameSelect } from '../../shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';
import {
    gameSegmentedClassName,
    gameSettingsHintClassName,
    gameSettingsLabelClassName,
    gameSettingsRevealClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { SurveyInbox } from './SurveyInbox';
import { WhatsNewNotificationToggle } from './WhatsNewNotificationToggle';

type ApiClient = ReturnType<typeof clientAuthenticated>;

type PushDeviceUpdate = NonNullable<
    Parameters<ApiClient['api']['notifications']['devices'][':id']['$patch']>[0]
>['json'];

type DigestFrequency = NonNullable<
    NotificationPreferenceUpdate['digestFrequency']
>;
type DigestPeriod = Exclude<DigestFrequency, 'off'>;

type NotificationDeviceListItem = {
    deviceId?: string | null;
    deviceLabel?: string | null;
    enabled: boolean;
    id: string;
    permissionState?: string | null;
    platform?: string | null;
    revokedAt?: string | null;
    userAgent?: string | null;
};

type NotificationPreferenceItem = {
    category: string;
    channel: NotificationPreferenceUpdate['channel'];
    defaultEnabled: boolean;
    description: string;
    digestEligible: boolean;
    label: string;
    quietHoursEligible: boolean;
};

type NotificationPreferencePolicy = Pick<
    NotificationPreferenceItem,
    | 'category'
    | 'channel'
    | 'defaultEnabled'
    | 'digestEligible'
    | 'quietHoursEligible'
>;

const notificationDevicesKey = ['notifications', 'devices'];
const notificationPushStatusKey = ['notifications', 'push-status'];
const pushDeviceIdKey = 'game:push:device-id';
const defaultQuietHoursStartMinute = 22 * 60;
const defaultQuietHoursEndMinute = 7 * 60;
const quietHoursTimeZoneUnavailableMessage =
    'Vremenska zona preglednika nije dostupna. Provjeri postavke uređaja i pokušaj ponovno.';

function readBooleanFlag(value: string | undefined, defaultValue: boolean) {
    const normalizedValue = value?.trim().toLowerCase();
    if (!normalizedValue) {
        return defaultValue;
    }
    return ['1', 'true', 'yes', 'on', 'enabled'].includes(normalizedValue);
}

function readCurrentPushDeviceId() {
    if (typeof window === 'undefined') {
        return undefined;
    }

    return window.localStorage.getItem(pushDeviceIdKey) ?? undefined;
}

function readCurrentTimeZone() {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
    } catch {
        return null;
    }
}

const premiumNotificationControlsRolloutEnabled = readBooleanFlag(
    process.env.NEXT_PUBLIC_GREDICE_NOTIFICATIONS_PREMIUM_CONTROLS_ENABLED,
    true,
);

const requiredNotificationGroups: Array<{
    category: string;
    description: string;
    label: string;
}> = [
    {
        category: 'account_security',
        description:
            'Prijave, promjene lozinke, oporavak računa i važne pravne obavijesti.',
        label: 'Sigurnost računa i pravne obavijesti',
    },
    {
        category: 'billing_order_delivery',
        description:
            'Plaćanja, računi, povrati i potvrde narudžbi ostaju dostupni odmah.',
        label: 'Plaćanja, računi i potvrde narudžbi',
    },
];

const categoryPreferences: NotificationPreferenceItem[] = [
    {
        category: 'garden',
        channel: 'push',
        defaultEnabled: true,
        description:
            'Radovi u vrtu, promjene termina, berba i zdravstvena upozorenja o vrtu.',
        digestEligible: true,
        label: 'Radovi i berba u vrtu',
        quietHoursEligible: true,
    },
    {
        category: 'weather_alerts',
        channel: 'push',
        defaultEnabled: false,
        description:
            'Upozorenja za grmljavinu, vjetar, kišu, snijeg, poledicu i druge vremenske rizike za regiju vrta.',
        digestEligible: false,
        label: 'Vremenska upozorenja',
        quietHoursEligible: false,
    },
    {
        category: 'reminders',
        channel: 'push',
        defaultEnabled: false,
        description:
            'Podsjetnici za zadatke, košaricu i obnovu pretplate kad ih uključiš.',
        digestEligible: true,
        label: 'Podsjetnici i zadaci',
        quietHoursEligible: true,
    },
    {
        category: 'admin_campaigns',
        channel: 'push',
        defaultEnabled: false,
        description:
            'Novosti o usluzi, nove mogućnosti i održavanje koje nije označeno kao obavezno.',
        digestEligible: true,
        label: 'Novosti o usluzi i održavanju',
        quietHoursEligible: true,
    },
    {
        category: 'promotional',
        channel: 'push',
        defaultEnabled: false,
        description:
            'Promotivne ponude, sezonske preporuke i povremene kampanje.',
        digestEligible: true,
        label: 'Promotivne ponude i sezonske preporuke',
        quietHoursEligible: true,
    },
];

const deliveryPreferenceItems: NotificationPreferenceItem[] = [
    {
        category: 'delivery_updates',
        channel: 'in_app',
        defaultEnabled: true,
        description:
            'Status dostave i poveznice za praćenje u popisu obavijesti.',
        digestEligible: false,
        label: 'Ažuriranja dostave u aplikaciji',
        quietHoursEligible: true,
    },
    {
        category: 'delivery_updates',
        channel: 'email',
        defaultEnabled: true,
        description:
            'E-pošta o važnim promjenama statusa i očekivanom vremenu dolaska.',
        digestEligible: false,
        label: 'Ažuriranja dostave e-poštom',
        quietHoursEligible: true,
    },
    {
        category: 'delivery_updates',
        channel: 'push',
        defaultEnabled: true,
        description:
            'Push obavijesti kada dostava krene, približi se ili završi.',
        digestEligible: false,
        label: 'Push ažuriranja dostave',
        quietHoursEligible: true,
    },
];

const globalPreferencePolicies: NotificationPreferencePolicy[] = [
    ...categoryPreferences,
    ...deliveryPreferenceItems,
];

const digestFrequencyItems: Array<{
    label: string;
    value: DigestPeriod;
}> = [
    { label: 'Svaki sat', value: 'hourly' },
    { label: 'Dnevno', value: 'daily' },
    { label: 'Tjedno', value: 'weekly' },
];

function isDigestPeriod(value: string): value is DigestPeriod {
    return digestFrequencyItems.some((item) => item.value === value);
}

function minuteToTimeValue(minute: number) {
    const normalizedMinute = ((minute % 1440) + 1440) % 1440;
    const hours = Math.floor(normalizedMinute / 60)
        .toString()
        .padStart(2, '0');
    const minutes = (normalizedMinute % 60).toString().padStart(2, '0');
    return `${hours}:${minutes}`;
}

function timeValueToMinute(value: string) {
    const [hoursText, minutesText] = value.split(':');
    const hours = Number(hoursText);
    const minutes = Number(minutesText);
    if (
        !Number.isInteger(hours) ||
        !Number.isInteger(minutes) ||
        hours < 0 ||
        hours > 23 ||
        minutes < 0 ||
        minutes > 59
    ) {
        return null;
    }
    return hours * 60 + minutes;
}

function deviceDisplayName(device: NotificationDeviceListItem) {
    const label = device.deviceLabel?.trim();
    if (!label) {
        return 'Nepoznati uređaj';
    }

    return label.replace(/\s*\([^)]*\)\s*$/u, '');
}

function deviceIcon(device: NotificationDeviceListItem) {
    const deviceText =
        `${device.platform ?? ''} ${device.userAgent ?? ''}`.toLowerCase();

    if (/ipad|tablet/u.test(deviceText)) {
        return <Tablet aria-hidden className="size-5" />;
    }

    if (/iphone|android|mobile/u.test(deviceText)) {
        return <Device aria-hidden className="size-5" />;
    }

    if (/mac|linux|windows/u.test(deviceText)) {
        return <Laptop aria-hidden className="size-5" />;
    }

    return <Desktop aria-hidden className="size-5" />;
}

type NotificationsTabProps = {
    initialFilter?: NotificationsFilter;
    initialView?: NotificationsView;
    premiumNotificationControlsEnabled?: boolean;
    pushSetupState?: {
        status: PushSetupStatus;
        subscriptionChecked: boolean;
    };
};

export function NotificationsTab({
    initialFilter = 'unread',
    initialView = 'notifications',
    premiumNotificationControlsEnabled = premiumNotificationControlsRolloutEnabled,
    pushSetupState,
}: NotificationsTabProps = {}) {
    const [activeView, setActiveView] =
        useState<NotificationsView>(initialView);
    // After the first switch, the panel slides in from the side its tab
    // stands on; the panel the tab opened with simply shows.
    const [viewSwitched, setViewSwitched] = useState(false);
    // Quiet hours and the digest period ease open when they are switched on
    // here, not when saved settings arrive.
    const [quietHoursToggled, setQuietHoursToggled] = useState(false);
    const [digestToggled, setDigestToggled] = useState(false);
    const [notificationsFilter, setNotificationsFilter] =
        useState<NotificationsFilter>(initialFilter);
    const [quietHoursEnabled, setQuietHoursEnabled] = useState(false);
    const [quietHoursStartMinute, setQuietHoursStartMinute] = useState(
        defaultQuietHoursStartMinute,
    );
    const [quietHoursEndMinute, setQuietHoursEndMinute] = useState(
        defaultQuietHoursEndMinute,
    );
    const [quietHoursTimeZone, setQuietHoursTimeZone] = useState<string | null>(
        null,
    );
    const [quietHoursTimeZoneError, setQuietHoursTimeZoneError] = useState<
        string | null
    >(null);
    const [digestEnabled, setDigestEnabled] = useState(false);
    const [digestFrequency, setDigestFrequency] =
        useState<DigestPeriod>('daily');
    const markAllNotificationsRead = useMarkAllNotificationsRead();
    const { track } = useGameAnalytics();
    const pushOnboarding = usePushPermissionOnboarding();
    const pushSetupStatus = pushSetupState?.status ?? pushOnboarding.status;
    const pushSubscriptionChecked =
        pushSetupState?.subscriptionChecked ??
        pushOnboarding.subscriptionChecked;
    const queryClient = useQueryClient();
    const lastPermissionReconciliationKey = useRef<string | null>(null);

    useEffect(() => {
        setNotificationsFilter(initialFilter);
    }, [initialFilter]);

    useEffect(() => {
        setActiveView(initialView);
    }, [initialView]);

    const preferencesQuery = useNotificationPreferences();

    const devicesQuery = useQuery({
        queryKey: notificationDevicesKey,
        queryFn: listPushDevices,
    });

    const pushStatusQuery = useQuery({
        queryKey: notificationPushStatusKey,
        queryFn: async () => {
            const response =
                await clientAuthenticated().api.notifications[
                    'push-status'
                ].$get();
            if (!response.ok) throw new Error('Status obavijesti nije učitan');
            return response.json();
        },
    });

    const savePreferencesMutation = useSaveNotificationPreferences();

    const updateDeviceMutation = useMutation({
        mutationFn: async ({
            id,
            payload,
        }: {
            id: string;
            payload: PushDeviceUpdate;
        }) => {
            const response =
                await clientAuthenticated().api.notifications.devices[
                    ':id'
                ].$patch({
                    param: { id },
                    json: payload,
                });
            if (!response.ok) throw new Error('Uređaj nije ažuriran');
        },
        onError: (_error, { id, payload }) => {
            if (
                payload.permissionState !== 'default' &&
                payload.permissionState !== 'denied'
            ) {
                return;
            }
            const reconciliationKey = `${id}:${payload.permissionState}`;
            if (lastPermissionReconciliationKey.current === reconciliationKey) {
                lastPermissionReconciliationKey.current = null;
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: notificationDevicesKey });
            queryClient.invalidateQueries({
                queryKey: notificationPushStatusKey,
            });
        },
        retry: 1,
        retryDelay: 0,
    });

    const currentPushDeviceId = readCurrentPushDeviceId();
    const browserPermissionToReconcile =
        pushSetupStatus === 'denied'
            ? 'denied'
            : pushSetupStatus === 'default' ||
                pushSetupStatus === 'prompt-dismissed'
              ? 'default'
              : null;
    const permissionReconciliation = browserPermissionToReconcile
        ? currentPushDevicePermissionReconciliation({
              browserPermission: browserPermissionToReconcile,
              currentDeviceId: currentPushDeviceId,
              devices: devicesQuery.data ?? [],
          })
        : null;
    const permissionReconciliationDeviceId = permissionReconciliation?.id;
    const permissionReconciliationState =
        permissionReconciliation?.permissionState;
    const reconcileCurrentDevicePermission = updateDeviceMutation.mutate;

    useEffect(() => {
        if (
            !permissionReconciliationDeviceId ||
            !permissionReconciliationState
        ) {
            lastPermissionReconciliationKey.current = null;
            return;
        }

        const reconciliationKey = `${permissionReconciliationDeviceId}:${permissionReconciliationState}`;
        if (lastPermissionReconciliationKey.current === reconciliationKey) {
            return;
        }
        lastPermissionReconciliationKey.current = reconciliationKey;
        reconcileCurrentDevicePermission({
            id: permissionReconciliationDeviceId,
            payload: {
                enabled: false,
                permissionState: permissionReconciliationState,
            },
        });
    }, [
        permissionReconciliationDeviceId,
        permissionReconciliationState,
        reconcileCurrentDevicePermission,
    ]);

    const sendTestMutation = useMutation({
        mutationFn: async () => {
            const response =
                await clientAuthenticated().api.notifications.test.$post();
            if (!response.ok) throw new Error('Probna obavijest nije poslana');
            return response.json();
        },
    });

    useEffect(() => {
        if (!preferencesQuery.data?.length) {
            return;
        }

        const quietHoursPreference = preferencesQuery.data.find(
            (preference) =>
                globalPreferencePolicies.some(
                    (item) =>
                        item.quietHoursEligible &&
                        item.category === preference.category &&
                        item.channel === preference.channel,
                ) &&
                preference.quietHoursStartMinute !== null &&
                preference.quietHoursEndMinute !== null &&
                typeof preference.timezone === 'string' &&
                preference.timezone.length > 0,
        );
        if (
            typeof quietHoursPreference?.quietHoursStartMinute === 'number' &&
            typeof quietHoursPreference.quietHoursEndMinute === 'number' &&
            typeof quietHoursPreference.timezone === 'string'
        ) {
            setQuietHoursEnabled(true);
            setQuietHoursStartMinute(
                quietHoursPreference.quietHoursStartMinute,
            );
            setQuietHoursEndMinute(quietHoursPreference.quietHoursEndMinute);
            setQuietHoursTimeZone(quietHoursPreference.timezone);
            setQuietHoursTimeZoneError(null);
        } else {
            setQuietHoursEnabled(false);
            setQuietHoursTimeZone(null);
        }

        const digestPreference = preferencesQuery.data.find(
            (preference) =>
                categoryPreferences.some(
                    (item) =>
                        item.digestEligible &&
                        item.category === preference.category &&
                        item.channel === preference.channel,
                ) &&
                preference.digestFrequency &&
                preference.digestFrequency !== 'off',
        );
        if (
            digestPreference?.digestFrequency &&
            isDigestPeriod(digestPreference.digestFrequency)
        ) {
            setDigestEnabled(true);
            setDigestFrequency(digestPreference.digestFrequency);
        } else {
            setDigestEnabled(false);
        }
    }, [preferencesQuery.data]);

    function findPreference(item: NotificationPreferencePolicy) {
        return preferencesQuery.data?.find(
            (preference) =>
                preference.category === item.category &&
                preference.channel === item.channel &&
                preference.scope === 'global',
        );
    }

    function buildPreferenceUpdate(
        item: NotificationPreferencePolicy,
        enabled: boolean,
        options: {
            quietEnabled?: boolean;
            quietStart?: number;
            quietEnd?: number;
            quietTimeZone?: string;
            summaryEnabled?: boolean;
            summaryFrequency?: DigestPeriod;
        } = {},
    ): NotificationPreferenceUpdate {
        const nextQuietEnabled = options.quietEnabled ?? quietHoursEnabled;
        const nextSummaryEnabled = options.summaryEnabled ?? digestEnabled;

        return {
            scope: 'global',
            category: item.category,
            channel: item.channel,
            enabled,
            quietHoursStartMinute:
                item.quietHoursEligible && nextQuietEnabled
                    ? (options.quietStart ?? quietHoursStartMinute)
                    : null,
            quietHoursEndMinute:
                item.quietHoursEligible && nextQuietEnabled
                    ? (options.quietEnd ?? quietHoursEndMinute)
                    : null,
            timezone:
                item.quietHoursEligible && nextQuietEnabled
                    ? (options.quietTimeZone ?? quietHoursTimeZone)
                    : null,
            digestFrequency:
                item.digestEligible && nextSummaryEnabled
                    ? (options.summaryFrequency ?? digestFrequency)
                    : 'off',
        };
    }

    function saveAllPreferenceSettings(
        options: Parameters<typeof buildPreferenceUpdate>[2] = {},
    ) {
        const nextQuietEnabled = options.quietEnabled ?? quietHoursEnabled;
        const nextQuietTimeZone = nextQuietEnabled
            ? (options.quietTimeZone ??
              quietHoursTimeZone ??
              readCurrentTimeZone())
            : null;
        if (nextQuietEnabled && !nextQuietTimeZone) {
            setQuietHoursTimeZoneError(quietHoursTimeZoneUnavailableMessage);
            return false;
        }

        setQuietHoursTimeZoneError(null);
        setQuietHoursTimeZone(nextQuietTimeZone);
        savePreferencesMutation.mutate(
            globalPreferencePolicies.map((item) =>
                buildPreferenceUpdate(
                    item,
                    findPreference(item)?.enabled ?? item.defaultEnabled,
                    {
                        ...options,
                        quietTimeZone: nextQuietTimeZone ?? undefined,
                    },
                ),
            ),
        );
        return true;
    }

    const handleEnablePush = async (replaceExistingSubscription = false) => {
        track('game_push_enable_clicked', {
            source: 'overview_notifications_tab',
            status: pushSetupStatus,
        });
        const result = await pushOnboarding.requestPermission({
            replaceExistingSubscription,
        });
        if (result === 'subscribed') {
            queryClient.invalidateQueries({ queryKey: notificationDevicesKey });
            queryClient.invalidateQueries({
                queryKey: notificationPushStatusKey,
            });
        }
        track('game_push_permission_result', {
            source: 'overview_notifications_tab',
            result,
        });
    };

    const handleMarkAllNotificationsRead = () => {
        track('game_notifications_mark_all_read', { source: 'overview_tab' });
        markAllNotificationsRead.mutate({ readWhere: 'game' });
    };

    const settingsBusy =
        savePreferencesMutation.isPending ||
        preferencesQuery.isPending ||
        preferencesQuery.isError;
    const deviceMutationBusy = updateDeviceMutation.isPending;
    const testNotificationResult = sendTestMutation.data;
    const currentNotificationDevice = currentPushDeviceId
        ? devicesQuery.data?.find(
              (device) => device.deviceId === currentPushDeviceId,
          )
        : undefined;
    const browserSubscriptionNeedsRecovery =
        browserPushNeedsSubscriptionRecovery({
            status: pushSetupStatus,
            subscriptionChecked: pushSubscriptionChecked,
        });
    const currentDeviceNeedsRecovery = currentNotificationDevice
        ? pushDeviceNeedsSubscriptionRecovery(currentNotificationDevice) ||
          browserSubscriptionNeedsRecovery
        : false;
    const currentDeviceNotificationsEnabled =
        Boolean(currentNotificationDevice?.enabled) &&
        !currentDeviceNeedsRecovery;
    const currentDeviceSubscriptionChecking =
        Boolean(currentNotificationDevice) &&
        pushSetupStatus === 'granted' &&
        !pushSubscriptionChecked;
    const currentDeviceStatusLabel =
        devicesQuery.isPending || currentDeviceSubscriptionChecking
            ? 'Učitavanje'
            : currentDeviceNotificationsEnabled
              ? 'Uključeno'
              : 'Isključeno';
    const canRequestPush =
        pushSetupStatus !== 'denied' &&
        pushSetupStatus !== 'unsupported' &&
        pushSetupStatus !== 'unconfigured';
    const currentDeviceToggleDisabled =
        pushStatusQuery.isPending ||
        devicesQuery.isPending ||
        devicesQuery.isError ||
        pushStatusQuery.isError ||
        deviceMutationBusy ||
        currentDeviceSubscriptionChecking ||
        ((!currentNotificationDevice || currentDeviceNeedsRecovery) &&
            !canRequestPush);
    const visibleCategoryPreferences = premiumNotificationControlsEnabled
        ? [...categoryPreferences, ...deliveryPreferenceItems]
        : deliveryPreferenceItems;

    function handleCurrentDeviceToggle() {
        if (currentNotificationDevice && !currentDeviceNeedsRecovery) {
            updateDeviceMutation.mutate({
                id: currentNotificationDevice.id,
                payload: { enabled: !currentDeviceNotificationsEnabled },
            });
            return;
        }

        void handleEnablePush(true);
    }

    return (
        <Stack spacing={4}>
            <GameSectionHeader icon={<GameMailboxIcon aria-hidden />}>
                Obavijesti
            </GameSectionHeader>
            <Tabs
                value={activeView}
                onValueChange={(value: string) => {
                    if (isNotificationsView(value)) {
                        setViewSwitched(true);
                        setActiveView(value);
                    }
                }}
                className="flex flex-col"
            >
                <TabsList
                    className={cx(gameSegmentedClassName, 'w-fit self-center')}
                >
                    <TabsTrigger value="notifications">Obavijesti</TabsTrigger>
                    <TabsTrigger value="settings">Postavke</TabsTrigger>
                </TabsList>
                <TabsContent
                    value="notifications"
                    // Only the view coming in swaps: the one going out
                    // would stay beside it until its own swap had ended.
                    className={cx(
                        'mt-3',
                        viewSwitched &&
                            activeView === 'notifications' &&
                            gameSwapClassName,
                    )}
                    data-motion-direction="backward"
                >
                    <Stack spacing={3}>
                        <span className={gameSettingsLabelClassName}>
                            Popis obavijesti
                        </span>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <GameSelect
                                className="min-w-44"
                                placeholder="Popis obavijesti"
                                value={notificationsFilter}
                                onValueChange={(value) => {
                                    track('game_notifications_filter_changed', {
                                        filter: value,
                                    });
                                    setNotificationsFilter(value);
                                }}
                                items={[
                                    {
                                        label: 'Nepročitane',
                                        value: 'unread',
                                        icon: <Empty className="size-4" />,
                                    },
                                    {
                                        label: 'Sve obavijesti',
                                        value: 'all',
                                        icon: <Approved className="size-4" />,
                                    },
                                ]}
                            />
                            <GameCandyButton
                                onClick={handleMarkAllNotificationsRead}
                                startDecorator={
                                    <Approved aria-hidden className="size-4" />
                                }
                                tone="cream"
                            >
                                Sve pročitano
                            </GameCandyButton>
                        </div>
                        <GameSettingsCard className="max-h-[calc(100dvh-18rem)] overflow-y-auto p-0 md:max-h-[calc(100dvh-24rem)]">
                            <SurveyInbox />
                            <NotificationList
                                read={notificationsFilter === 'all'}
                            />
                        </GameSettingsCard>
                    </Stack>
                </TabsContent>
                <TabsContent
                    value="settings"
                    className={cx(
                        'mt-3 min-h-0',
                        viewSwitched &&
                            activeView === 'settings' &&
                            gameSwapClassName,
                    )}
                >
                    <Stack spacing={3}>
                        <WhatsNewNotificationToggle />
                        <GameSettingsCard>
                            <GameSettingsRow
                                description={currentDeviceStatusLabel}
                                label="Obavijesti na ovom uređaju"
                            >
                                <GameToggle
                                    aria-label={
                                        currentDeviceNotificationsEnabled
                                            ? 'Isključi obavijesti na ovom uređaju'
                                            : 'Uključi obavijesti na ovom uređaju'
                                    }
                                    checked={currentDeviceNotificationsEnabled}
                                    disabled={currentDeviceToggleDisabled}
                                    onCheckedChange={handleCurrentDeviceToggle}
                                />
                            </GameSettingsRow>
                            {pushStatusQuery.isError && (
                                <span className={gameSettingsHintClassName}>
                                    Status obavijesti nije učitan.
                                </span>
                            )}
                            {pushSetupStatus === 'denied' && (
                                <span className={gameSettingsHintClassName}>
                                    Obavijesti su blokirane u pregledniku.
                                    Otvori postavke preglednika i omogući
                                    obavijesti za ovu stranicu.
                                </span>
                            )}
                            {pushSetupStatus === 'failed' && (
                                <GameNotice
                                    aria-atomic="true"
                                    role="alert"
                                    tone="ripe"
                                >
                                    Push obavijesti nisu ponovno povezane.
                                    Provjeri vezu i pokušaj ponovno.
                                </GameNotice>
                            )}
                        </GameSettingsCard>

                        <GameSettingsCard>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={gameSettingsLabelClassName}>
                                    Vrste obavijesti
                                </span>
                                <GameCandyButton
                                    disabled={settingsBusy}
                                    onClick={() =>
                                        savePreferencesMutation.mutate(
                                            visibleCategoryPreferences.map(
                                                (item) =>
                                                    buildPreferenceUpdate(
                                                        item,
                                                        true,
                                                    ),
                                            ),
                                        )
                                    }
                                    tone="cream"
                                >
                                    Omogući sve
                                </GameCandyButton>
                            </div>
                            <div className={gameSettingsRuleClassName} />
                            <div className="flex flex-col gap-3">
                                {requiredNotificationGroups.map((item) => (
                                    <GameSettingsRow
                                        key={item.category}
                                        description={item.description}
                                        label={item.label}
                                    >
                                        <span className="flex shrink-0 flex-col items-center gap-0.5">
                                            <GameToggle
                                                aria-label={`Obavezna obavijest ${item.label.toLowerCase()}`}
                                                checked
                                                readOnly
                                            />
                                            <span
                                                className={
                                                    gameSettingsHintClassName
                                                }
                                            >
                                                Obavezno
                                            </span>
                                        </span>
                                    </GameSettingsRow>
                                ))}
                                {preferencesQuery.isPending ? (
                                    <span className={gameSettingsHintClassName}>
                                        Postavke se učitavaju.
                                    </span>
                                ) : preferencesQuery.isError ? (
                                    <span className={gameSettingsHintClassName}>
                                        Postavke obavijesti nisu učitane.
                                    </span>
                                ) : (
                                    visibleCategoryPreferences.map((item) => {
                                        const preference = findPreference(item);
                                        const checked =
                                            preference?.enabled ??
                                            item.defaultEnabled;
                                        return (
                                            <GameSettingsRow
                                                key={`${item.category}:${item.channel}`}
                                                description={item.description}
                                                label={item.label}
                                            >
                                                <GameToggle
                                                    aria-label={`${
                                                        checked
                                                            ? 'Isključi'
                                                            : 'Uključi'
                                                    } ${item.label.toLowerCase()}`}
                                                    checked={checked}
                                                    disabled={settingsBusy}
                                                    onCheckedChange={(
                                                        checked,
                                                    ) =>
                                                        savePreferencesMutation.mutate(
                                                            [
                                                                buildPreferenceUpdate(
                                                                    item,
                                                                    checked,
                                                                ),
                                                            ],
                                                        )
                                                    }
                                                />
                                            </GameSettingsRow>
                                        );
                                    })
                                )}
                            </div>
                            {savePreferencesMutation.isError && (
                                <span className={gameSettingsHintClassName}>
                                    Postavke obavijesti nisu spremljene.
                                </span>
                            )}
                        </GameSettingsCard>
                        {premiumNotificationControlsEnabled ? (
                            <>
                                <GameSettingsCard>
                                    <GameSettingsRow
                                        description={
                                            quietHoursEnabled
                                                ? 'Vrijedi samo za prilagodljive obavijesti koje podržavaju tihi period.'
                                                : undefined
                                        }
                                        label="Ne ometaj"
                                    >
                                        <GameToggle
                                            aria-label={
                                                quietHoursEnabled
                                                    ? 'Isključi ne ometaj'
                                                    : 'Uključi ne ometaj'
                                            }
                                            checked={quietHoursEnabled}
                                            disabled={settingsBusy}
                                            onCheckedChange={(checked) => {
                                                if (checked) {
                                                    const timeZone =
                                                        readCurrentTimeZone();
                                                    if (!timeZone) {
                                                        setQuietHoursTimeZoneError(
                                                            quietHoursTimeZoneUnavailableMessage,
                                                        );
                                                        return;
                                                    }
                                                    setQuietHoursToggled(true);
                                                    setQuietHoursEnabled(true);
                                                    saveAllPreferenceSettings({
                                                        quietEnabled: true,
                                                        quietTimeZone: timeZone,
                                                    });
                                                    return;
                                                }

                                                setQuietHoursEnabled(false);
                                                setQuietHoursTimeZone(null);
                                                saveAllPreferenceSettings({
                                                    quietEnabled: false,
                                                });
                                            }}
                                        />
                                    </GameSettingsRow>
                                    {quietHoursTimeZoneError && (
                                        <GameNotice role="alert" tone="ripe">
                                            {quietHoursTimeZoneError}
                                        </GameNotice>
                                    )}
                                    {quietHoursEnabled && (
                                        <div
                                            className={cx(
                                                'grid grid-cols-1 gap-3 md:grid-cols-2',
                                                quietHoursToggled &&
                                                    gameSettingsRevealClassName,
                                            )}
                                        >
                                            <GameInput
                                                label="Od"
                                                type="time"
                                                value={minuteToTimeValue(
                                                    quietHoursStartMinute,
                                                )}
                                                disabled={settingsBusy}
                                                onChange={(event) => {
                                                    const minute =
                                                        timeValueToMinute(
                                                            event.target.value,
                                                        );
                                                    if (minute === null) {
                                                        return;
                                                    }
                                                    setQuietHoursStartMinute(
                                                        minute,
                                                    );
                                                    saveAllPreferenceSettings({
                                                        quietStart: minute,
                                                    });
                                                }}
                                            />
                                            <GameInput
                                                label="Do"
                                                type="time"
                                                value={minuteToTimeValue(
                                                    quietHoursEndMinute,
                                                )}
                                                disabled={settingsBusy}
                                                onChange={(event) => {
                                                    const minute =
                                                        timeValueToMinute(
                                                            event.target.value,
                                                        );
                                                    if (minute === null) {
                                                        return;
                                                    }
                                                    setQuietHoursEndMinute(
                                                        minute,
                                                    );
                                                    saveAllPreferenceSettings({
                                                        quietEnd: minute,
                                                    });
                                                }}
                                            />
                                        </div>
                                    )}
                                </GameSettingsCard>

                                <GameSettingsCard>
                                    <GameSettingsRow
                                        description="Sažetak vrijedi za prilagodljive kategorije; obavezne poruke ne čekaju sažetak."
                                        label="Primaj sažetak obavijesti"
                                    >
                                        <GameToggle
                                            aria-label={
                                                digestEnabled
                                                    ? 'Isključi primanje sažetka obavijesti'
                                                    : 'Uključi primanje sažetka obavijesti'
                                            }
                                            checked={digestEnabled}
                                            disabled={settingsBusy}
                                            onCheckedChange={(checked) => {
                                                setDigestToggled(true);
                                                setDigestEnabled(checked);
                                                saveAllPreferenceSettings({
                                                    summaryEnabled: checked,
                                                });
                                            }}
                                        />
                                    </GameSettingsRow>
                                    {digestEnabled && (
                                        <GameSelect
                                            className={
                                                digestToggled
                                                    ? gameSettingsRevealClassName
                                                    : undefined
                                            }
                                            label="Razdoblje sažetka"
                                            value={digestFrequency}
                                            onValueChange={(value) => {
                                                if (!isDigestPeriod(value)) {
                                                    return;
                                                }
                                                setDigestFrequency(value);
                                                saveAllPreferenceSettings({
                                                    summaryFrequency: value,
                                                });
                                            }}
                                            items={digestFrequencyItems}
                                        />
                                    )}
                                </GameSettingsCard>
                            </>
                        ) : (
                            <GameSettingsCard>
                                <span className={gameSettingsHintClassName}>
                                    Napredne postavke obavijesti trenutno nisu
                                    dostupne. Kanale dostave i dalje možeš
                                    prilagoditi iznad.
                                </span>
                            </GameSettingsCard>
                        )}

                        <GameSettingsCard>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={gameSettingsLabelClassName}>
                                    Uređaji za obavijesti
                                </span>
                                <GameCandyButton
                                    disabled={sendTestMutation.isPending}
                                    onClick={() => sendTestMutation.mutate()}
                                    startDecorator={
                                        <Megaphone
                                            aria-hidden
                                            className="size-4"
                                        />
                                    }
                                    tone="cream"
                                >
                                    Pošalji probnu obavijest
                                </GameCandyButton>
                            </div>
                            {sendTestMutation.isError && (
                                <span className={gameSettingsHintClassName}>
                                    Probna obavijest nije poslana.
                                </span>
                            )}
                            {sendTestMutation.isSuccess && (
                                <span className={gameSettingsHintClassName}>
                                    Probna obavijest je poslana. Ciljano:{' '}
                                    {testNotificationResult?.targeted ?? 0} ·
                                    Prihvaćeno:{' '}
                                    {testNotificationResult?.accepted ?? 0} ·
                                    Neuspjelo:{' '}
                                    {testNotificationResult?.failed ?? 0}
                                </span>
                            )}
                            <div className={gameSettingsRuleClassName} />
                            <div className="flex flex-col gap-3">
                                {devicesQuery.isPending ? (
                                    <span className={gameSettingsHintClassName}>
                                        Uređaji se učitavaju.
                                    </span>
                                ) : devicesQuery.isError ? (
                                    <span className={gameSettingsHintClassName}>
                                        Uređaji za obavijesti nisu učitani.
                                    </span>
                                ) : devicesQuery.data?.length ? (
                                    devicesQuery.data.map((device) => {
                                        const label = deviceDisplayName(device);
                                        const isCurrentDevice =
                                            device.deviceId ===
                                            currentPushDeviceId;
                                        const subscriptionChecking =
                                            isCurrentDevice &&
                                            currentDeviceSubscriptionChecking;
                                        const needsRecovery =
                                            pushDeviceNeedsSubscriptionRecovery(
                                                device,
                                            ) ||
                                            (isCurrentDevice &&
                                                browserSubscriptionNeedsRecovery);
                                        const notificationsEnabled =
                                            device.enabled && !needsRecovery;
                                        const statusLabel = subscriptionChecking
                                            ? 'Provjera veze'
                                            : needsRecovery
                                              ? 'Potrebno ponovno povezivanje'
                                              : notificationsEnabled
                                                ? 'Uključeno'
                                                : 'Isključeno';

                                        return (
                                            <GameSettingsRow
                                                key={device.id}
                                                description={statusLabel}
                                                icon={
                                                    <GameMedallion>
                                                        {deviceIcon(device)}
                                                    </GameMedallion>
                                                }
                                                label={label}
                                            >
                                                <GameToggle
                                                    aria-label={`${
                                                        needsRecovery
                                                            ? 'Ponovno poveži'
                                                            : notificationsEnabled
                                                              ? 'Isključi'
                                                              : 'Uključi'
                                                    } ${label}${
                                                        needsRecovery
                                                            ? ' na tom uređaju'
                                                            : ''
                                                    }`}
                                                    checked={
                                                        notificationsEnabled
                                                    }
                                                    disabled={
                                                        deviceMutationBusy ||
                                                        needsRecovery ||
                                                        subscriptionChecking
                                                    }
                                                    onCheckedChange={() => {
                                                        if (needsRecovery) {
                                                            return;
                                                        }
                                                        updateDeviceMutation.mutate(
                                                            {
                                                                id: device.id,
                                                                payload: {
                                                                    enabled:
                                                                        !notificationsEnabled,
                                                                },
                                                            },
                                                        );
                                                    }}
                                                />
                                            </GameSettingsRow>
                                        );
                                    })
                                ) : (
                                    <span className={gameSettingsHintClassName}>
                                        Nema uređaja prijavljenih za obavijesti.
                                    </span>
                                )}
                            </div>
                        </GameSettingsCard>
                    </Stack>
                </TabsContent>
            </Tabs>
        </Stack>
    );
}
