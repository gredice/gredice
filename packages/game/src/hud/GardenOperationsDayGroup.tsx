import { Collapse } from '@gredice/ui/Collapse';
import { ExpandDown } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useState } from 'react';
import {
    type GardenOperationsBubbleItem,
    GardenOperationsDayBubbles,
} from './GardenOperationsDayBubbles';
import {
    type GardenOperationsDayBubbles as GardenOperationsDayBubblesModel,
    type GardenOperationsDayCounts,
    gardenOperationsDayCountsLabel,
    gardenOperationsDayLabel,
} from './gardenOperationsDayGrouping';

const collapseDurationMs = 200;

export function GardenOperationsDayGroup({
    bubbles,
    children,
    counts,
    dayKey,
    isExpanded,
    onToggle,
}: {
    bubbles: GardenOperationsDayBubblesModel<GardenOperationsBubbleItem>;
    children: ReactNode;
    counts: GardenOperationsDayCounts;
    dayKey: string;
    isExpanded: boolean;
    onToggle: (dayKey: string) => void;
}) {
    // Collapsed days keep their cards unmounted so a long history does not pay
    // for cards nobody looks at. The unmount waits out the collapse animation.
    const [isContentMounted, setIsContentMounted] = useState(isExpanded);
    const contentId = `garden-operations-day-${dayKey}`;

    useEffect(() => {
        if (isExpanded) {
            setIsContentMounted(true);
            return;
        }

        const timeout = setTimeout(
            () => setIsContentMounted(false),
            collapseDurationMs,
        );

        return () => clearTimeout(timeout);
    }, [isExpanded]);

    return (
        <div
            className="w-full min-w-0 max-w-full"
            data-garden-operations-day-group
        >
            <button
                type="button"
                aria-controls={contentId}
                aria-expanded={isExpanded}
                onClick={() => onToggle(dayKey)}
                className={cx(
                    'flex w-full min-w-0 items-start gap-3 rounded-2xl border-2 border-transparent px-2 py-2 text-left transition-colors hover:bg-tertiary/20 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[#4c9a1d]',
                    isExpanded && 'border-tertiary/60 bg-tertiary/15',
                )}
            >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <Stack
                        spacing={0.5}
                        className="min-w-0 max-w-full flex-auto"
                    >
                        <Typography
                            level="body2"
                            className="min-w-0 truncate font-extrabold first-letter:uppercase"
                        >
                            {gardenOperationsDayLabel(dayKey)}
                        </Typography>
                        <Typography level="body3" secondary noWrap>
                            {gardenOperationsDayCountsLabel(counts)}
                        </Typography>
                    </Stack>
                    <GardenOperationsDayBubbles
                        bubbles={bubbles.bubbles}
                        overflowCount={bubbles.overflowCount}
                    />
                </div>
                <ExpandDown
                    aria-hidden="true"
                    className={cx(
                        'mt-1 size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                        isExpanded && 'rotate-180',
                    )}
                />
            </button>
            <Collapse
                appear={isExpanded}
                duration={collapseDurationMs}
                className="grid-cols-1"
            >
                {isContentMounted ? (
                    <Stack spacing={2} id={contentId} className="pt-2 pb-1">
                        {children}
                    </Stack>
                ) : null}
            </Collapse>
        </div>
    );
}
