import type { OperationData } from '@gredice/client';
import {
    OperationCategoryIcon,
    OperationImage,
} from '@gredice/ui/OperationImage';

/**
 * The artwork of an operation for game pieces: its own image, or the game
 * icon of its stage when it has none. Decorative; name the piece around it.
 */
export function OperationArtwork({
    operation,
    size,
}: {
    operation: OperationData;
    /** Width and height in pixels. */
    size: number;
}) {
    if (operation.image?.cover?.url) {
        return <OperationImage operation={operation} size={size} />;
    }

    return (
        <OperationCategoryIcon
            aria-hidden
            categoryName={operation.attributes.stage.information?.name}
            className="shrink-0"
            height={size}
            variant="game"
            width={size}
        />
    );
}
