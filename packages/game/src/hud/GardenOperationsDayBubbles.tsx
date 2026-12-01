import type { OperationImageProps } from '@gredice/ui/OperationImage';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage, type PlantSortLike } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
import { gameToneClassName } from '../shared-ui/game-pieces/GamePieces';
import type {
    GardenOperationsDayBubble,
    GardenOperationsDayBubbleItem,
} from './gardenOperationsDayGrouping';

/**
 * A bubble only needs what the images read, so full `OperationData` and
 * `PlantSortData` records satisfy it without the bubble depending on them.
 */
export type GardenOperationsBubbleItem = GardenOperationsDayBubbleItem & {
    operationData?: OperationImageProps['operation'];
    plantSortData?: PlantSortLike;
};

/**
 * A small cream token with a thick rim: grass for plantings, cream for
 * other operations. The grass one takes the tinted grass surface, which
 * darkens at night.
 */
const bubbleClassName =
    'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border-2 border-b-[3px] px-1 text-xs font-extrabold tabular-nums leading-none';
const bubbleToneClassNames = {
    neutral: 'border-tertiary bg-background text-foreground',
    planting: cx(
        gameToneClassName,
        'border-(--tone) border-b-(--tone-rim) bg-(--tone-surface) text-(--tone-surface-ink)',
    ),
} as const;

function BubbleMedia({ bubble }: { bubble: GardenOperationsBubbleItem }) {
    if (bubble.plantSortData) {
        return (
            <PlantOrSortImage
                plantSort={bubble.plantSortData}
                alt={bubble.label}
                width={24}
                height={24}
            />
        );
    }

    if (bubble.operationData) {
        return <OperationImage operation={bubble.operationData} size={24} />;
    }

    return null;
}

export function GardenOperationsDayBubbles({
    bubbles,
    overflowCount,
}: {
    bubbles: GardenOperationsDayBubble<GardenOperationsBubbleItem>[];
    overflowCount: number;
}) {
    if (!bubbles.length) {
        return null;
    }

    return (
        <>
            {bubbles.map((bubble) => (
                <span
                    key={bubble.key}
                    className={cx(
                        bubbleClassName,
                        'pr-2',
                        bubbleToneClassNames[
                            bubble.kind === 'planting' ? 'planting' : 'neutral'
                        ],
                    )}
                    data-tone={bubble.kind === 'planting' ? 'grass' : undefined}
                    title={`${bubble.label} (${bubble.count})`}
                >
                    <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-white shadow-[inset_0_-2px_0_rgb(42_27_15_/_0.12)] dark:bg-white/15 dark:shadow-[inset_0_-2px_0_rgb(0_0_0_/_0.25)]">
                        <BubbleMedia bubble={bubble} />
                    </span>
                    {bubble.count}
                    <span className="sr-only">{bubble.label}</span>
                </span>
            ))}
            {overflowCount > 0 ? (
                <span
                    className={cx(
                        bubbleClassName,
                        'px-2.5',
                        bubbleToneClassNames.neutral,
                    )}
                    title={`Još ${overflowCount} radnji`}
                >
                    +{overflowCount}
                </span>
            ) : null}
        </>
    );
}
