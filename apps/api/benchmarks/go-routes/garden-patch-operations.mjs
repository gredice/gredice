export function gardenPatchMoves(gardenId, startY, endY, moveCount) {
    const operations = [];
    let y = startY;
    for (let move = 0; move < moveCount; move++) {
        const destinationY =
            move === moveCount - 1 ? endY : y === 2 ? startY : 2;
        const from = `/1/${y}/1`;
        operations.push(
            { op: 'test', path: from, value: `cart-${gardenId}` },
            { op: 'move', from, path: `/1/${destinationY}/-` },
        );
        y = destinationY;
    }
    operations.push({
        op: 'test',
        path: `/1/${endY}/1`,
        value: `cart-${gardenId}`,
    });
    return operations;
}
