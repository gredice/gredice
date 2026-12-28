import { BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
    createTerrainRimEdgeGeometry,
    createTerrainRimShapedCornerGeometry,
    createTerrainRimUprightLipProfile,
    type TerrainRimCornerShape,
} from './terrainRim/terrainRimGeometry';
import {
    type WinterStepsSideLip,
    winterTileHeight,
} from './winterTerrainLayout';

type Point = [number, number, number];

const treadHeight = winterTileHeight / 2;

/**
 * An upright wall whose top edge lifts with the snow on the tread above it.
 * Its foot stays, so no gap opens under it.
 */
function wall(
    [ax, az]: [number, number],
    [bx, bz]: [number, number],
    bottom: number,
    top: number,
    normal: Point,
) {
    return {
        corners: [
            [ax, bottom, az],
            [bx, bottom, bz],
            [bx, top, bz],
            [ax, top, az],
        ] satisfies Point[],
        layers: [0, 0, 1, 1],
        normal,
    };
}

function tread(from: number, to: number, height: number) {
    return {
        corners: [
            [from, height, 0.5],
            [to, height, 0.5],
            [to, height, -0.5],
            [from, height, -0.5],
        ] satisfies Point[],
        layers: [1, 1, 1, 1],
        normal: [0, 1, 0] satisfies Point,
    };
}

function createTreads() {
    const faces = [
        tread(-0.5, 0, treadHeight),
        tread(0, 0.5, winterTileHeight),
        // The front, the riser and the back.
        wall([-0.5, -0.5], [-0.5, 0.5], 0, treadHeight, [-1, 0, 0]),
        wall([0, -0.5], [0, 0.5], treadHeight, winterTileHeight, [-1, 0, 0]),
        wall([0.5, 0.5], [0.5, -0.5], 0, winterTileHeight, [1, 0, 0]),
        // Each side in two steps.
        wall([-0.5, 0.5], [0, 0.5], 0, treadHeight, [0, 0, 1]),
        wall([0, 0.5], [0.5, 0.5], 0, winterTileHeight, [0, 0, 1]),
        wall([0, -0.5], [-0.5, -0.5], 0, treadHeight, [0, 0, -1]),
        wall([0.5, -0.5], [0, -0.5], 0, winterTileHeight, [0, 0, -1]),
    ];
    const geometry = new BufferGeometry();
    const attribute = (values: number[], size: number) =>
        new Float32BufferAttribute(values, size);
    geometry.setAttribute(
        'position',
        attribute(
            faces.flatMap(({ corners }) => corners.flat()),
            3,
        ),
    );
    geometry.setAttribute(
        'normal',
        attribute(
            faces.flatMap(({ corners, normal }) =>
                corners.flatMap(() => normal),
            ),
            3,
        ),
    );
    geometry.setAttribute(
        'aSnowLayer',
        attribute(
            faces.flatMap(({ layers }) => layers),
            1,
        ),
    );
    geometry.setIndex(
        faces.flatMap((_, face) =>
            [0, 1, 2, 0, 2, 3].map((corner) => face * 4 + corner),
        ),
    );
    return geometry;
}

/**
 * The snow steps while snow lies on them, in the frame of their GLB (the
 * upper step is the +x half). Each tread is a flat top out to the tile edge,
 * so its snow stands as high as that of the tiles and rim lips it meets. The
 * upper tread ends in the lip those rims wear, over the ice nosing, and turns
 * the corner onto the rim that runs along the upper step on its -Z and +Z
 * side.
 */
export function createWinterStepsSnowGeometry(
    minusZ: WinterStepsSideLip,
    plusZ: WinterStepsSideLip,
) {
    const parts = [createTreads()];
    // The rim's pieces sit on the +x side and the +x/+z corner of a tile.
    // Turn them to face -x and set them on the riser, half a tile further in.
    const addLip = (piece: BufferGeometry, turn: number) => {
        piece.deleteAttribute('uv');
        parts.push(piece.rotateY(turn).translate(0.5, winterTileHeight, 0));
    };
    const corner = (upright: TerrainRimCornerShape['upright']) =>
        createTerrainRimShapedCornerGeometry(
            {
                kind: 'corner',
                y: 0,
                k: 1,
                bottom: -winterTileHeight,
                gradients: [
                    [0, 0],
                    [0, 0],
                ],
                upright,
            },
            'lip',
        );
    addLip(
        createTerrainRimEdgeGeometry(createTerrainRimUprightLipProfile()),
        Math.PI,
    );
    // Snow stands upright on the riser and goes over to how it stands on the
    // rim round the corner.
    if (minusZ !== 'none') {
        addLip(corner([1, minusZ === 'upright' ? 1 : 0]), Math.PI);
    }
    if (plusZ !== 'none') {
        addLip(corner([plusZ === 'upright' ? 1 : 0, 1]), -Math.PI / 2);
    }
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
