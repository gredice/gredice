import { GameMailboxIcon } from '@gredice/ui/GameIcons';
import { useSearchParam } from '@gredice/ui/hooks';
import { Stack } from '@gredice/ui/Stack';
import { cx } from '@gredice/ui/utils';
import type { Route } from 'next';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useMarkTutorialChecklistTaskReady } from '../hooks/useTutorialChecklist';
import {
    isNotificationsFilter,
    isNotificationsView,
    notificationsFilterSearchParam,
    notificationsViewSearchParam,
} from '../notificationFilters';
import { GameModal } from '../shared-ui/game-modal';
import {
    gameSwapClassName,
    gameSwapFrameClassName,
} from '../shared-ui/game-motion';
import { GameSectionHeader } from '../shared-ui/game-pieces/GameSectionHeader';
import { NoNotificationsPlaceholder } from '../shared-ui/NoNotificationsPlaceholder';
import { ProfileInfo } from '../shared-ui/ProfileInfo';
import { AccountUsersTab } from './components/AccountUsersTab';
import { AchievementsTab } from './components/AchievementsTab';
import { DeliveryTab } from './components/DeliveryTab';
import { GameTab } from './components/GameTab';
import { GardenTab } from './components/GardenTab';
import {
    GeneralTabArrival,
    GeneralTabSkeleton,
} from './components/GeneralTabSkeleton';
import { NotificationsTab } from './components/NotificationsTab';
import { ReferralsTab } from './components/ReferralsTab';
import { SecurityTab } from './components/SecurityTab';
import { SoundTab } from './components/SoundTab';
import { SunflowersTab } from './components/SunflowersTab';
import { OverviewNavigation } from './OverviewNavigation';
import { overviewNavItems } from './overviewNavigationItems';
import { overviewSectionHelp } from './overviewSectionHelp';

const GeneralTab = dynamic(
    () => import('./components/GeneralTab').then((module) => module.GeneralTab),
    { loading: () => <GeneralTabSkeleton /> },
);

function sectionOrder(value: string | null | undefined) {
    return overviewNavItems.findIndex((item) => item.value === value);
}

const localOverviewSections = new Set([
    'igra',
    'zvuk',
    'obavijesti',
    'suncokreti',
]);

export function OverviewModal({
    readOnly = false,
}: {
    readOnly?: boolean;
} = {}) {
    const router = useRouter();
    const [requestedMode, setProfileModalOpen] = useSearchParam('pregled');
    const settingsMode =
        readOnly && requestedMode && !localOverviewSections.has(requestedMode)
            ? 'igra'
            : requestedMode;
    const [notificationsFilterParam] = useSearchParam(
        notificationsFilterSearchParam,
    );
    const [notificationsViewParam] = useSearchParam(
        notificationsViewSearchParam,
    );
    const { track } = useGameAnalytics();
    const notificationsFilter = isNotificationsFilter(notificationsFilterParam)
        ? notificationsFilterParam
        : 'unread';
    const notificationsView = isNotificationsView(notificationsViewParam)
        ? notificationsViewParam
        : 'notifications';
    const { mutate: markNotificationsTaskReady } =
        useMarkTutorialChecklistTaskReady();
    const { mutate: markConfigureNotificationsTaskReady } =
        useMarkTutorialChecklistTaskReady();
    const markedNotificationChecklistTasksRef = useRef(false);
    const sectionPaneRef = useRef<HTMLDivElement>(null);
    const overviewScrollRef = useRef<HTMLDivElement>(null);
    // The section shown before, to slide the next one in from the side it
    // lies on in the navigation. The first section of an opening simply
    // comes with the dialog.
    const [shownSection, setShownSection] = useState(settingsMode);
    const [sectionSwap, setSectionSwap] = useState<
        'forward' | 'backward' | null
    >(null);
    // The dialog keeps the last section while it closes, so it does not
    // fade out empty.
    const [lastSection, setLastSection] = useState(settingsMode);
    if (settingsMode && lastSection !== settingsMode) {
        setLastSection(settingsMode);
    }
    const section = settingsMode || lastSection;
    if (shownSection !== settingsMode) {
        setShownSection(settingsMode);
        setSectionSwap(
            shownSection && settingsMode
                ? sectionOrder(settingsMode) < sectionOrder(shownSection)
                    ? 'backward'
                    : 'forward'
                : null,
        );
    }

    // A new section starts at its top, not where the last one was scrolled.
    // On phones the whole dialog scrolls, on wider screens only the pane.
    useEffect(() => {
        if (!settingsMode) return;
        sectionPaneRef.current?.scrollTo({ top: 0 });
        overviewScrollRef.current?.scrollTo({ top: 0 });
    }, [settingsMode]);

    useEffect(() => {
        if (
            readOnly ||
            settingsMode !== 'obavijesti' ||
            markedNotificationChecklistTasksRef.current
        ) {
            return;
        }

        markedNotificationChecklistTasksRef.current = true;
        markNotificationsTaskReady('open-notifications');
        markConfigureNotificationsTaskReady('configure-notifications');
    }, [
        markConfigureNotificationsTaskReady,
        markNotificationsTaskReady,
        readOnly,
        settingsMode,
    ]);

    useEffect(() => {
        if (!settingsMode) {
            return;
        }

        track('game_overview_section_opened', {
            section: settingsMode,
        });
    }, [settingsMode, track]);

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            setProfileModalOpen(undefined);
        }
    };

    const handleNavSelection = (value: string) => {
        const selectedItem = overviewNavItems.find(
            (item) => item.value === value,
        );
        if (selectedItem?.href) {
            router.push(selectedItem.href as Route);
            return;
        }

        setProfileModalOpen(value);
    };

    return (
        <GameModal
            open={Boolean(settingsMode)}
            onOpenChange={handleOpenChange}
            className="max-h-[90dvh] overflow-hidden md:min-w-full lg:min-w-[80%] xl:min-w-[60%] md:min-h-[70%] md:max-h-full"
            help={section ? overviewSectionHelp[section] : undefined}
            title="Profil"
        >
            <div
                className="grid max-h-[calc(90dvh-5rem)] min-h-0 grid-rows-[auto_1fr] gap-4 overflow-y-auto pr-1 md:gap-0 md:grid-rows-1 md:grid-cols-[minmax(230px,auto)_1fr] md:overflow-hidden md:pr-0"
                ref={overviewScrollRef}
            >
                <Stack
                    spacing={4}
                    className="md:min-h-0 md:overflow-y-auto md:border-r-2 md:border-tertiary/50 md:pb-1.5 md:pl-1.5"
                >
                    <div className="rounded-[1.125rem] border-2 border-tertiary/60 bg-tertiary/20 p-2 md:mr-4">
                        <ProfileInfo />
                    </div>
                    <OverviewNavigation
                        allowedSections={
                            readOnly ? localOverviewSections : undefined
                        }
                        // The kept section, so the nav does not lose its
                        // selection while the dialog closes.
                        value={section}
                        onValueChange={handleNavSelection}
                    />
                </Stack>
                <div
                    className={cx(
                        'min-h-0 md:overflow-y-auto md:pl-6',
                        gameSwapFrameClassName,
                    )}
                    ref={sectionPaneRef}
                >
                    <div
                        className={cx(sectionSwap && gameSwapClassName)}
                        data-motion-direction={sectionSwap ?? undefined}
                        key={section ?? 'none'}
                    >
                        {section === 'generalno' && (
                            <GeneralTabArrival>
                                <GeneralTab />
                            </GeneralTabArrival>
                        )}
                        {section === 'vrt' && <GardenTab />}
                        {section === 'igra' && <GameTab />}
                        {section === 'sigurnost' && <SecurityTab />}
                        {section === 'dostava' && <DeliveryTab />}
                        {section === 'zvuk' && <SoundTab />}
                        {section === 'obavijesti' &&
                            (readOnly ? (
                                <Stack spacing={6}>
                                    <GameSectionHeader
                                        icon={<GameMailboxIcon aria-hidden />}
                                    >
                                        Obavijesti
                                    </GameSectionHeader>
                                    <NoNotificationsPlaceholder />
                                </Stack>
                            ) : (
                                <NotificationsTab
                                    initialFilter={notificationsFilter}
                                    initialView={notificationsView}
                                />
                            ))}
                        {section === 'suncokreti' && (
                            <SunflowersTab readOnly={readOnly} />
                        )}
                        {section === 'postignuca' && <AchievementsTab />}
                        {section === 'korisnici' && <AccountUsersTab />}
                        {section === 'preporuke' && <ReferralsTab />}
                    </div>
                </div>
            </div>
        </GameModal>
    );
}
