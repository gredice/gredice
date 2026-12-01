'use client';

import { useSearchParam } from '@gredice/ui/hooks';
import { useEffect, useState } from 'react';
import { useAdventCalendar } from '../hooks/useAdventCalendar';
import { SantaCapIcon } from '../icons/SantaCap';
import { GameMedallionButton } from '../shared-ui/game-pieces/GamePieces';
import { useAdventDateSimulation } from './AdventDateSimulationProvider';
import { HudMessageBubble } from './components/HudMessageBubble';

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

export function AdventHud() {
    const [, setAdventParam] = useSearchParam('advent');

    const simulation = useAdventDateSimulation();
    const { data, scope, isError } = useAdventCalendar(!simulation.active);
    const calendar = simulation.active ? simulation.calendar : data;
    const label = simulation.active
        ? 'Adventski kalendar · simulacija'
        : 'Adventski kalendar';
    const today = calendar?.campaign.today;
    const hasDayToOpen = calendar?.days.some(
        (day) => day.day === today && day.status === 'available',
    );
    const liveMessage = useAdventMessageDismissed(
        !simulation.active && hasDayToOpen && scope
            ? `gredice:advent-dismissed:${scope.accountId}:${scope.campaignId}:${today}`
            : null,
    );
    const [simulatedDismissals, setSimulatedDismissals] = useState<
        number[] | null
    >(null);

    if (!simulation.active && simulatedDismissals !== null)
        setSimulatedDismissals(null);

    const showMessage = simulation.active
        ? hasDayToOpen && today != null && !simulatedDismissals?.includes(today)
        : liveMessage.showMessage;

    if (
        !calendar ||
        (!simulation.active &&
            (isError ||
                (calendar.campaign.status === 'closed' &&
                    calendar.openedCount === 0)))
    )
        return null;

    const handleMessageClick = () => {
        if (simulation.active) {
            if (today != null)
                setSimulatedDismissals((days) => [...(days ?? []), today]);
        } else {
            liveMessage.dismiss();
        }
        setAdventParam('open');
    };

    return (
        <div className="relative flex items-center gap-2">
            {/* Message bubble */}
            {showMessage && (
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
                    label={label}
                    medallionClassName="md:size-14"
                    onClick={() => setAdventParam('open')}
                    size="md"
                    tone="sunflower"
                />
            </div>
        </div>
    );
}
