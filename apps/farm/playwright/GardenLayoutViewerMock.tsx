import type { GardenLayoutViewerProps } from '@gredice/game/layout-viewer';

export function GardenLayoutViewer({
    stacks,
    onChange,
    onUnavailable,
}: GardenLayoutViewerProps) {
    function move() {
        const snapshot = stacks.map(({ x, y, blocks }) => ({
            position: { x, y: 0, z: y },
            blocks: [...blocks],
        }));
        const source = snapshot.find((s) => s.blocks.at(-1)?.id === 'bed-2');
        const bed = source?.blocks.pop();
        if (!source || !bed) throw Error('Missing bed');
        const target = snapshot.find(
            (s) =>
                s.position.x === 1 - source.position.x &&
                s.position.z === source.position.z,
        );
        target?.blocks.push(bed);
        onChange(snapshot, 'current');
    }
    return (
        <>
            <button type="button" onClick={move}>
                Pomakni gredicu
            </button>
            <button type="button" onClick={onUnavailable}>
                Izgubljen grafički kontekst
            </button>
        </>
    );
}
