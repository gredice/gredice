'use client';

import { GameSantaHatIcon } from '@gredice/ui/GameIcons';
import { useSearchParam } from '@gredice/ui/hooks';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useAdventCalendar } from '../hooks/useAdventCalendar';
import {
    GameBump,
    gameHoverWiggleClassName,
    gamePopCardOutClassName,
    useGamePresence,
} from '../shared-ui/game-motion';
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

    // The bubble pops out of its tail (its own entrance) and shrinks back
    // into it when it is dismissed, instead of vanishing. It keeps the
    // words it had while it leaves, because by then the day may be gone.
    const message = useGamePresence(showMessage);
    const messageText =
        dayToOpen === today
            ? 'Novi dan je stigao! 🎄'
            : `Još danas možeš otvoriti ${dayToOpen}. polje!`;
    const [shownMessageText, setShownMessageText] = useState(messageText);
    if (showMessage && shownMessageText !== messageText)
        setShownMessageText(messageText);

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
                    {message.present && (
                        // The wrapper takes no room; it only takes the
                        // leaving bubble out of reach.
                        <div className="contents" inert={message.exiting}>
                            <HudMessageBubble
                                className={
                                    message.exiting
                                        ? gamePopCardOutClassName
                                        : undefined
                                }
                                position="right"
                                variant="green"
                                onClick={
                                    message.exiting
                                        ? undefined
                                        : handleMessageClick
                                }
                            >
                                {shownMessageText}
                            </HudMessageBubble>
                        </div>
                    )}
                    <div className="relative">
                        {/* A day to open: the badge dot pops on, and the
                            hat flops once when the day arrives, instead
                            of a ring that pings without end. */}
                        <GameMedallionButton
                            badge={dayToOpen !== undefined || undefined}
                            icon={
                                <GameBump
                                    className={cx(
                                        'pointer-events-none grid size-4/5 place-items-center [&>svg]:size-full [&>svg]:drop-shadow-[0_2px_2px_rgb(15_23_42/0.3)]',
                                        gameHoverWiggleClassName,
                                    )}
                                    detail="wiggle"
                                    trigger={dayToOpen}
                                >
                                    <GameSantaHatIcon />
                                </GameBump>
                            }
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
