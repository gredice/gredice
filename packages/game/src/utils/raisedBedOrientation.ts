export type RaisedBedOrientation = 'vertical' | 'horizontal';

export function getRaisedBedCloseupFieldIndex(
    row: number,
    column: number,
    blockCount: number,
) {
    const blockIndex = blockCount - 1 - Math.floor(row / 3);
    return (
        getPositionIndexFromGrid(row % 3, column, 'vertical') + blockIndex * 9
    );
}

export function getPositionIndexFromGrid(
    rowIndex: number,
    colIndex: number,
    orientation: RaisedBedOrientation,
): number {
    if (orientation === 'horizontal') {
        return (2 - colIndex) * 3 + rowIndex;
    }

    return (2 - rowIndex) * 3 + (2 - colIndex);
}

export function getGridPositionFromIndex(
    index: number,
    orientation: RaisedBedOrientation,
): { row: number; col: number } {
    const baseRow = Math.floor(index / 3);
    const baseCol = index % 3;

    if (orientation === 'horizontal') {
        return {
            row: baseRow,
            col: 2 - baseCol,
        };
    }

    return {
        row: baseCol,
        col: baseRow,
    };
}
