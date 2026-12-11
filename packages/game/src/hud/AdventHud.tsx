'use client';

import { GameSantaHatIcon } from '@gredice/ui/GameIcons';
import { useSearchParam } from '@gredice/ui/hooks';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useAdventCalendar } from '../hooks/useAdventCalendar';
import { GameMedallionButton } from '../shared-ui/game-pieces/GamePieces';
import { useAdventDateSimulation } from './AdventDateSimulationProvider';
import { HudMessageBubble } from './components/HudMessageBubble';

const AdventModal = dynamic(
    () =>
        import('../modals/advent/AdventModal').then(
            (module) => module.AdventModal,
        ),
    { loading: () => null },
);

function useAdventMessageDismissed(key: string | null) {
    const [shownKey, setShownKey] = useState<string | null>(null);
    useEffect(() => {
        if (!key) return;
        try {
            setShownKey(localStorage.getItem(key) ? null : key);
        } catch {
            setShownKey(key);
        }
    }, [key]);

    return {
        showMessage: Boolean(key && shownKey === key),
        dismiss: () => {
            if (!key) return;
            setShownKey(null);
            try {
                localStorage.setItem(key, 'true');
            } catch {
                // The bubble still dismisses for the current page.
            }
        },
    };
}

export function AdventHud({ showTrigger = true }: { showTrigger?: boolean }) {
    const [adventParam, setAdventParam] = useSearchParam('advent');

    const simulation = useAdventDateSimulation();
    const calendarQuery = useAdventCalendar(!simulation.active);
    const { data, scope, isError } = calendarQuery;
    const calendar = simulation.active ? simulation.calendar : data;
    const label = simulation.active
        ? 'Adventski kalendar · simulacija'
        : 'Adventski kalendar';
    const today = calendar?.campaign.today;
    // Doors are chronological. Surface the first claim that will expire.
    const dayToOpen = calendar?.days.find(
        (day) => day.status === 'available',
    )?.day;
    const liveMessage = useAdventMessageDismissed(
        !simulation.active && dayToOpen !== undefined && scope
            ? `gredice:advent-dismissed:${scope.accountId}:${scope.campaignId}:${dayToOpen}`
            : null,
    );
    const [simulatedDismissals, setSimulatedDismissals] = useState<
        number[] | null
    >(null);

    if (!simulation.active && simulatedDismissals !== null)
        setSimulatedDismissals(null);

    const showMessage = simulation.active
        ? dayToOpen !== undefined && !simulatedDismissals?.includes(dayToOpen)
        : liveMessage.showMessage;

    const triggerVisible =
        showTrigger &&
        calendar &&
        (simulation.active ||
            (!isError &&
                (calendar.campaign.status !== 'closed' ||
                    calendar.openedCount > 0)));

    const openCalendar = () => {
        if (!simulation.active && calendarQuery.isStale) {
            void calendarQuery.refetch({ cancelRefetch: false });
        }
        setAdventParam('open');
    };

    const handleMessageClick = () => {
        if (simulation.active) {
            if (dayToOpen !== undefined)
                setSimulatedDismissals((days) => [...(days ?? []), dayToOpen]);
        } else {
            liveMessage.dismiss();
        }
        openCalendar();
    };

    return (
        <>
            {triggerVisible && (
                <div className="relative flex items-center gap-2">
                    {/* Message bubble */}
                    {showMessage && (
                        <HudMessageBubble
                            position="right"
                            variant="green"
                            onClick={handleMessageClick}
                        >
                            {dayToOpen === today
                                ? 'Novi dan je stigao! 🎄'
                                : `Još danas možeš otvoriti ${dayToOpen}. polje!`}
                        </HudMessageBubble>
                    )}
                    <div className="relative">
                        {/* Pulsating sunflower ring when there's a day to open */}
                        {dayToOpen !== undefined && (
                            <div className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#ffb300] animate-ping motion-reduce:hidden" />
                        )}
                        <GameMedallionButton
                            badge={dayToOpen !== undefined || undefined}
                            icon={<GameSantaHatIcon />}
                            label={label}
                            medallionClassName="md:size-14"
                            onClick={openCalendar}
                            size="md"
                            tone="sunflower"
                        />
                    </div>
                </div>
            )}
            {adventParam === 'open' && (scope || simulation.active) && (
                <AdventModal
                    calendar={calendarQuery}
                    onClose={() => void setAdventParam(undefined)}
                />
            )}
        </>
    );
}
