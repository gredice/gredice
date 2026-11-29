import type { OperationImageProps } from '@gredice/ui/OperationImage';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage, type PlantSortLike } from '@gredice/ui/plants';
import { cx } from '@gredice/ui/utils';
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
 * other operations.
 */
const bubbleClassName =
    'inline-flex h-8 shrink-0 items-center gap-1 rounded-full border-2 border-b-[3px] px-1 text-xs font-extrabold tabular-nums leading-none';
const bubbleToneClassNames = {
    neutral: 'border-tertiary bg-background text-foreground',
    planting: 'border-[#7bd03a] border-b-[#4c9a1d] bg-[#e5f7d2] text-[#163b06]',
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
                    title={`${bubble.label} (${bubble.count})`}
                >
                    <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-white shadow-[inset_0_-2px_0_rgb(42_27_15_/_0.12)]">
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
