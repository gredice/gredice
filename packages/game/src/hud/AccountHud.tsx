import {
    GameContactIcon,
    GameGardenIcon,
    GameGardenPlanIcon,
    GameLogoutIcon,
    GameProfileIcon,
    GameSettingsIcon,
    GameMailboxIcon as Inbox,
    GameSeedlingIcon as Sprout,
} from '@gredice/ui/GameIcons';
import { useSearchParam } from '@gredice/ui/hooks';
import { IconButton } from '@gredice/ui/IconButton';
import { Approved, ExpandDown, ExternalLink, Save } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { Popper } from '@gredice/ui/Popper';
import { Row } from '@gredice/ui/Row';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { type GardenViewMode, getGardenViewModeHref } from '../gardenViewMode';
import { requestTemporaryAccountUpgrade } from '../hooks/useCheckout';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useMarkAllNotificationsRead } from '../hooks/useMarkAllNotificationsRead';
import { useNotifications } from '../hooks/useNotifications';
import { KnownPages } from '../knownPages';
import {
    type NotificationsFilter,
    notificationsFilterSearchParam,
    notificationsViewSearchParam,
} from '../notificationFilters';
import { GameEmptyState } from '../shared-ui/GameEmptyState';
import {
    GameBump,
    gameFadeInClassName,
    gameHoverHopClassName,
} from '../shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallionButton,
    gameCardClassName,
    gameCardRuleClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { ProfileAvatar } from '../shared-ui/ProfileAvatar';
import { ProfileInfo } from '../shared-ui/ProfileInfo';
import { HudCard } from './components/HudCard';
import { GardenAccountMenuItems } from './GardenAccountMenuItems';
import { GardenOperationsHud } from './GardenOperationsHud';
import { NotificationList } from './NotificationList';

function countUnreadNotifications(
    notifications: { readAt: Date | null }[] | undefined,
) {
    return (
        notifications?.filter((notification) => !notification.readAt).length ??
        0
    );
}

function formatBadgeCount(count: number) {
    return count > 99 ? '99+' : count;
}

function useOpenNotificationsOverview() {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    return useCallback(
        (filter: NotificationsFilter = 'unread') => {
            const next = new URLSearchParams(
                Array.from(searchParams.entries()),
            );
            next.set('pregled', 'obavijesti');
            next.set(notificationsViewSearchParam, 'notifications');

            if (filter === 'all') {
                next.set(notificationsFilterSearchParam, filter);
            } else {
                next.delete(notificationsFilterSearchParam);
            }

            const query = next.toString();
            const nextUrl = `${pathname}${query ? `?${query}` : ''}`;
            router.replace(nextUrl as Parameters<typeof router.replace>[0]);
        },
        [pathname, router, searchParams],
    );
}

export function NotificationsCard({
    onNotificationSelected,
    readOnly = false,
}: {
    onNotificationSelected: () => void;
    readOnly?: boolean;
}) {
    const openNotificationsOverview = useOpenNotificationsOverview();
    const markAllNotificationsRead = useMarkAllNotificationsRead();
    const { track } = useGameAnalytics();
    const { data: currentUser } = useCurrentUser();
    const { data: notifications } = useNotifications(currentUser?.id, false);
    const hasUnreadNotifications = notifications?.some(
        (notification) => !notification.readAt,
    );

    const handleMarkAllNotificationsRead = () => {
        track('game_notifications_mark_all_read', {
            source: 'quick_panel',
        });
        markAllNotificationsRead.mutate({ readWhere: 'game' });
    };

    return (
        <Stack>
            <Row className="px-4 pt-2.5 pb-1.5" justifyContent="space-between">
                <Typography level="body1" className="font-extrabold">
                    Obavijesti
                </Typography>
                {!readOnly && (
                    <IconButton
                        variant="plain"
                        size="sm"
                        className="rounded-full"
                        title="Označi sve kao pročitane"
                        onClick={handleMarkAllNotificationsRead}
                    >
                        <Approved />
                    </IconButton>
                )}
            </Row>
            <div className="overflow-y-auto max-h-[50vh]">
                {!readOnly && (hasUnreadNotifications || !notifications) ? (
                    <NotificationList
                        short
                        unreadOnly
                        onNotificationSelected={onNotificationSelected}
                    />
                ) : (
                    <GameEmptyState
                        icon={<Inbox aria-hidden />}
                        title="Nema nepročitanih obavijesti"
                    >
                        <GameCandyButton
                            size="sm"
                            tone="cream"
                            onClick={() => {
                                track('game_notifications_view_all_opened', {
                                    source: 'quick_panel_no_unread',
                                });
                                openNotificationsOverview('all');
                            }}
                        >
                            Prikaži sve pročitane
                        </GameCandyButton>
                    </GameEmptyState>
                )}
            </div>
            <div className="px-2.5 pt-1 pb-2.5">
                <GameCandyButton
                    fullWidth
                    tone="cream"
                    onClick={() => {
                        track('game_notifications_view_all_opened', {
                            source: 'quick_panel',
                        });
                        openNotificationsOverview('all');
                    }}
                >
                    Prikaži sve obavijesti
                </GameCandyButton>
            </div>
        </Stack>
    );
}

function ProfileCard({
    viewMode,
    readOnly,
}: {
    viewMode: GardenViewMode;
    readOnly: boolean;
}) {
    const [, setProfileModalOpen] = useSearchParam('pregled');
    const openNotificationsOverview = useOpenNotificationsOverview();
    const { track } = useGameAnalytics();
    const searchParams = useSearchParams();
    const { data: currentUser } = useCurrentUser();
    const { data: notifications } = useNotifications(currentUser?.id, false);
    const unreadNotificationsCount = readOnly
        ? 0
        : countUnreadNotifications(notifications);
    const nextViewMode = viewMode === '2d' ? '3d' : '2d';
    const viewModeHref = getGardenViewModeHref(
        viewMode,
        searchParams.entries(),
    );

    const handleSaveTemporaryAccount = () => {
        track('game_temporary_account_upgrade_opened', {
            source: 'profile_menu',
        });
        requestTemporaryAccountUpgrade();
    };

    return (
        <DropdownMenuContent
            className={cx(gameCardClassName, 'w-80 p-4')}
            align="end"
            sideOffset={12}
        >
            <ProfileInfo />
            {!readOnly && currentUser?.isTemporary && (
                <Stack
                    spacing={2}
                    className="mt-3 rounded-2xl border-2 border-tertiary/60 bg-tertiary/15 p-3"
                >
                    <Typography level="body3" className="font-extrabold">
                        Privremeni vrt
                    </Typography>
                    <Typography
                        level="body3"
                        className="font-semibold text-muted-foreground"
                    >
                        Spremi račun za plaćanje i povratak kasnije.
                    </Typography>
                    <GameCandyButton
                        fullWidth
                        size="sm"
                        tone="grass"
                        startDecorator={<Save className="size-4" />}
                        onClick={handleSaveTemporaryAccount}
                    >
                        Spremi račun
                    </GameCandyButton>
                </Stack>
            )}
            <DropdownMenuSeparator className="my-4" />
            {!readOnly && (
                <GardenAccountMenuItems
                    onGardenOverviewOpen={() => setProfileModalOpen('vrt')}
                />
            )}
            {!readOnly && (
                <DropdownMenuItem
                    className="gap-3 rounded-xl font-semibold"
                    href={viewModeHref}
                    onClick={() =>
                        track('game_view_mode_changed', {
                            from: viewMode,
                            source: 'profile_menu',
                            to: nextViewMode,
                        })
                    }
                >
                    {nextViewMode === '2d' ? (
                        <GameGardenPlanIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                    ) : (
                        <GameGardenIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                    )}
                    <span>{nextViewMode.toUpperCase()} prikaz vrta</span>
                </DropdownMenuItem>
            )}
            {!readOnly && <DropdownMenuSeparator className="my-4" />}
            <DropdownMenuItem
                className="gap-3 rounded-xl font-semibold"
                onClick={() => setProfileModalOpen('generalno')}
            >
                <GameProfileIcon aria-hidden className="size-6 shrink-0" />
                <span>Profil</span>
            </DropdownMenuItem>
            <DropdownMenuItem
                className="gap-3 rounded-xl font-semibold"
                onClick={() => openNotificationsOverview()}
                endDecorator={
                    unreadNotificationsCount > 0 ? (
                        <span
                            aria-hidden
                            className="ml-auto inline-grid h-5 min-w-5 place-items-center rounded-full bg-[#d93224] px-1.5 text-xs font-extrabold tabular-nums leading-none text-white shadow-[0_2px_0_#9d1f15]"
                        >
                            {formatBadgeCount(unreadNotificationsCount)}
                        </span>
                    ) : undefined
                }
            >
                <Inbox aria-hidden className="size-6 shrink-0" />
                <span>Obavijesti</span>
            </DropdownMenuItem>
            <DropdownMenuItem
                className="gap-3 rounded-xl font-semibold"
                onClick={() => setProfileModalOpen('generalno')}
            >
                <GameSettingsIcon aria-hidden className="size-6 shrink-0" />
                <span>Postavke</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="my-4" />
            <DropdownMenuItem
                className="gap-3 justify-between rounded-xl font-semibold"
                href={KnownPages.GredicePlants}
                onClick={() =>
                    track('game_external_link_opened', {
                        destination: 'plant_database',
                        source: 'profile_menu',
                    })
                }
            >
                <Row spacing={3}>
                    <Sprout aria-hidden className="size-6 shrink-0" />
                    <span>Baza biljaka</span>
                </Row>
                <ExternalLink className="size-4 self-end" />
            </DropdownMenuItem>
            <DropdownMenuItem
                className="gap-3 justify-between rounded-xl font-semibold"
                href={KnownPages.GrediceContact}
                onClick={() =>
                    track('game_external_link_opened', {
                        destination: 'contact',
                        source: 'profile_menu',
                    })
                }
            >
                <Row spacing={3}>
                    <GameContactIcon aria-hidden className="size-6 shrink-0" />
                    <span>Kontaktiraj nas</span>
                </Row>
                <ExternalLink className="size-4 self-end" />
            </DropdownMenuItem>
            {!readOnly && (
                <>
                    <DropdownMenuSeparator className="my-4" />
                    <DropdownMenuItem
                        className="gap-3 rounded-xl font-semibold"
                        href="/odjava"
                    >
                        <GameLogoutIcon
                            aria-hidden
                            className="size-6 shrink-0"
                        />
                        <span>Odjava</span>
                    </DropdownMenuItem>
                </>
            )}
        </DropdownMenuContent>
    );
}

export function AccountHud({
    viewMode = '3d',
    readOnly = false,
}: {
    viewMode?: GardenViewMode;
    readOnly?: boolean;
}) {
    const { track } = useGameAnalytics();
    const [isProfileMenuOpen, setProfileMenuOpen] = useState(false);
    const [isNotificationsOpen, setNotificationsOpen] = useState(false);
    const { data: currentUser } = useCurrentUser();
    const { data: currentGarden, isLoading } = useCurrentGarden();
    const { data: notifications } = useNotifications(currentUser?.id, false);
    const unreadNotificationsCount = readOnly
        ? 0
        : countUnreadNotifications(notifications);

    return (
        <HudCard
            open
            position="floating"
            className="static flex items-center gap-2 p-1.5 md:gap-2.5 md:p-1.5 md:pr-2.5"
        >
            <DropdownMenu onOpenChange={setProfileMenuOpen}>
                <DropdownMenuTrigger asChild>
                    <GameMedallionButton
                        active={isProfileMenuOpen}
                        icon={
                            <ProfileAvatar className="size-9 border-none md:size-10" />
                        }
                        label="Profil"
                        medallionClassName="md:size-12"
                        onClick={() => track('game_profile_menu_opened')}
                        size="md"
                        tone="cream"
                    />
                </DropdownMenuTrigger>
                <ProfileCard readOnly={readOnly} viewMode={viewMode} />
            </DropdownMenu>
            {isLoading ? (
                <Skeleton className="hidden h-10 w-28 rounded-xl md:block" />
            ) : (
                currentGarden && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                className={cx(
                                    'hidden min-h-11 max-w-44 min-w-0 flex-col items-start justify-center rounded-xl px-1.5 text-left transition-[background-color,translate] duration-150 ease-out hover:bg-tertiary/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:hover:-translate-y-px motion-safe:active:translate-y-0.5 md:flex',
                                    gameFadeInClassName,
                                )}
                                title="Odaberi vrt"
                            >
                                <span className="w-full truncate text-[15px] font-extrabold leading-5">
                                    {currentGarden.name}
                                </span>
                                <span
                                    aria-hidden
                                    className="flex items-center gap-1 text-xs font-semibold text-muted-foreground"
                                >
                                    Odaberi vrt
                                    <ExpandDown
                                        aria-hidden
                                        className="size-3 shrink-0"
                                        strokeWidth={3}
                                    />
                                </span>
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            className={cx(gameCardClassName, 'w-72 p-2')}
                            align="start"
                            sideOffset={12}
                        >
                            {readOnly ? (
                                <DropdownMenuItem disabled>
                                    {currentGarden.name}
                                </DropdownMenuItem>
                            ) : (
                                <GardenAccountMenuItems />
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            )}
            <span
                aria-hidden
                className={cx(gameCardRuleClassName, 'mx-0.5 h-8 w-0.5')}
            />
            <Popper
                className={cx(
                    gameCardClassName,
                    'w-[min(24rem,calc(100vw-1rem))] overflow-hidden',
                )}
                side="bottom"
                sideOffset={12}
                open={isNotificationsOpen}
                onOpenChange={setNotificationsOpen}
                trigger={
                    <GameMedallionButton
                        active={isNotificationsOpen}
                        aria-label={
                            unreadNotificationsCount > 0
                                ? `Obavijesti, nepročitano: ${unreadNotificationsCount}`
                                : 'Obavijesti'
                        }
                        badge={
                            unreadNotificationsCount > 0
                                ? formatBadgeCount(unreadNotificationsCount)
                                : undefined
                        }
                        icon={
                            // The inbox hops when a new notification
                            // arrives while the garden is open.
                            <GameBump
                                className={cx(
                                    'pointer-events-none grid size-4/5 place-items-center [&>svg]:size-full [&>svg]:drop-shadow-[0_2px_2px_rgb(15_23_42/0.3)]',
                                    gameHoverHopClassName,
                                )}
                                detail="hop"
                                trigger={unreadNotificationsCount}
                                when="increase"
                            >
                                <Inbox />
                            </GameBump>
                        }
                        label="Obavijesti"
                        onClick={() =>
                            track('game_notifications_opened', {
                                source: 'quick_panel',
                            })
                        }
                        size="md"
                        tone="water"
                    />
                }
            >
                <NotificationsCard
                    onNotificationSelected={() => setNotificationsOpen(false)}
                    readOnly={readOnly}
                />
            </Popper>
            <GardenOperationsHud />
        </HudCard>
    );
}
