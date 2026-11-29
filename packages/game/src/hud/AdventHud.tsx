'use client';

import { useSearchParam } from '@gredice/ui/hooks';
import { useCallback, useEffect, useState } from 'react';
import { useAdventCalendar } from '../hooks/useAdventCalendar';
import { SantaCapIcon } from '../icons/SantaCap';
import { GameMedallionButton } from '../shared-ui/game-pieces/GamePieces';
import { isAdventCalendarHudPeriod } from './adventCalendarPeriod';
import { HudMessageBubble } from './components/HudMessageBubble';

const ADVENT_MESSAGE_DISMISSED_KEY = 'advent-message-dismissed-day';

function useAdventMessageDismissed(currentDay: number | null) {
    const [isDismissed, setIsDismissed] = useState(true); // Default to dismissed to prevent flash

    useEffect(() => {
        if (typeof window === 'undefined' || currentDay === null) return;
        const dismissedDay = localStorage.getItem(ADVENT_MESSAGE_DISMISSED_KEY);
        setIsDismissed(dismissedDay === String(currentDay));
    }, [currentDay]);

    const dismiss = useCallback(() => {
        if (typeof window === 'undefined' || currentDay === null) return;
        localStorage.setItem(ADVENT_MESSAGE_DISMISSED_KEY, String(currentDay));
        setIsDismissed(true);
    }, [currentDay]);

    return { isDismissed, dismiss };
}

export function AdventHud() {
    const [, setAdventParam] = useSearchParam('advent');

    const now = new Date();
    const isAdventPeriod = isAdventCalendarHudPeriod(now);
    const currentDay = now.getDate();

    // Determine if there's a day to open (today's day exists and is not opened yet)
    const { data: calendar } = useAdventCalendar(isAdventPeriod);
    const todayStatus = calendar?.days?.find((d) => d.day === currentDay);
    const hasDayToOpen = todayStatus && !todayStatus.opened;

    const { isDismissed, dismiss } = useAdventMessageDismissed(
        hasDayToOpen ? currentDay : null,
    );

    // Only show advent period
    if (!isAdventPeriod) {
        return null;
    }

    const handleMessageClick = () => {
        dismiss();
        setAdventParam('open');
    };

    return (
        <div className="relative flex items-center gap-2">
            {/* Message bubble */}
            {hasDayToOpen && !isDismissed && (
                <HudMessageBubble
                    position="right"
                    variant="green"
                    onClick={handleMessageClick}
                >
                    Novi dan je stigao! 🎄
                </HudMessageBubble>
            )}
            <div className="relative">
                {/* Pulsating sunflower ring when there's a day to open */}
                {hasDayToOpen && (
                    <div className="pointer-events-none absolute -inset-1 rounded-full border-2 border-[#ffb300] animate-ping motion-reduce:hidden" />
                )}
                <GameMedallionButton
                    badge={hasDayToOpen ? true : undefined}
                    icon={<SantaCapIcon draggable={false} />}
                    label="Adventski kalendar"
                    medallionClassName="md:size-14"
                    onClick={() => setAdventParam('open')}
                    size="md"
                    tone="sunflower"
                />
            </div>
        </div>
    );
}
