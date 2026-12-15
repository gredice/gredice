import type { PublicGardenViewerProps } from '@gredice/game';

export function PublicGardenViewerDynamic({
    garden,
    visitorPresence,
}: PublicGardenViewerProps) {
    return (
        <p
            data-testid="garden-scene"
            data-garden-id={garden?.id}
            data-has-presence={Boolean(visitorPresence)}
        >
            Pregled vrta: {garden?.name}
        </p>
    );
}
