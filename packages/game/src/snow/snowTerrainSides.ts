// The side order is the terrain rim's +X, -Z, -X, +Z.
export function snowTerrainSide(
    position: { getX(index: number): number; getZ(index: number): number },
    ...vertices: number[]
) {
    if (vertices.every((i) => position.getX(i) === 0.5)) return 0b0001;
    if (vertices.every((i) => position.getZ(i) === -0.5)) return 0b0010;
    if (vertices.every((i) => position.getX(i) === -0.5)) return 0b0100;
    if (vertices.every((i) => position.getZ(i) === 0.5)) return 0b1000;
    return 0;
}
