'use client';

import { useSearchParam } from '@gredice/ui/hooks';
import { IconButton } from '@gredice/ui/IconButton';
import { cx } from '@gredice/ui/utils';
import { useEffect, useState } from 'react';
import { useAdventCalendar } from '../hooks/useAdventCalendar';
import { SantaCapIcon } from '../icons/SantaCap';
import { useAdventDateSimulation } from './AdventDateSimulationProvider';
import { HudCard } from './components/HudCard';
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
        <HudCard open position="floating" className="static p-0.5">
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
                    {/* Pulsating ring when there's a day to open */}
                    {hasDayToOpen && (
                        <div className="absolute -inset-1 rounded-full border-2 border-green-400 motion-safe:animate-ping pointer-events-none" />
                    )}
                    <IconButton
                        variant="plain"
                        className={cx(
                            'rounded-full size-10',
                            hasDayToOpen &&
                                'border-[1.5px] border-green-400 !bg-green-500 dark:!bg-green-800 hover:!bg-green-400 dark:hover:!bg-green-600',
                        )}
                        title={label}
                        aria-label={label}
                        onClick={() => setAdventParam('open')}
                    >
                        <SantaCapIcon className="size-6 shrink-0" />
                    </IconButton>
                </div>
            </div>
        </HudCard>
    );
}
