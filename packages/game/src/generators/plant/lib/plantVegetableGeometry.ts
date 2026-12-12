import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VegetableType } from './plant-definitions';
import type { PlantGeometryDetail } from './plantPartRendering';

interface LatheProducePoint {
    radius: number;
    y: number;
}

interface LatheProduceOptions {
    ribCount?: number;
    ribStrength?: number;
    scaleY?: number;
}

function centerGeometry(geometry: THREE.BufferGeometry) {
    geometry.computeBoundingBox();
    const boundingBox = geometry.boundingBox;
    if (!boundingBox) {
        return geometry;
    }

    geometry.translate(0, -(boundingBox.max.y + boundingBox.min.y) / 2, 0);
    return geometry;
}

function applyRadialRibbing(
    geometry: THREE.BufferGeometry,
    ribCount: number,
    ribStrength: number,
) {
    geometry.computeBoundingBox();
    const boundingBox = geometry.boundingBox;
    const position = geometry.getAttribute('position');

    if (!boundingBox || !position) {
        return geometry;
    }

    const halfHeight = Math.max(
        (boundingBox.max.y - boundingBox.min.y) / 2,
        0.001,
    );
    for (let index = 0; index < position.count; index++) {
        const x = position.getX(index);
        const y = position.getY(index);
        const z = position.getZ(index);
        const radialDistance = Math.hypot(x, z);

        if (radialDistance === 0) {
            continue;
        }

        const theta = Math.atan2(z, x);
        const heightFade = Math.max(0, 1 - (Math.abs(y) / halfHeight) ** 1.35);
        const radialScale =
            1 + Math.sin(theta * ribCount) * ribStrength * heightFade;

        position.setXYZ(index, x * radialScale, y, z * radialScale);
    }

    position.needsUpdate = true;
    return geometry;
}

function createLatheProduceGeometry(
    detail: PlantGeometryDetail,
    profile: LatheProducePoint[],
    options: LatheProduceOptions = {},
) {
    // Keep every ring in the vertical profile, including the tips. On
    // constrained devices use three samples per deep rib and at least two
    // per shallow rib. With exactly two, start at a peak/trough so the
    // samples don't all land on zero crossings of the sine.
    const ribs = options.ribCount ?? 0;
    const deep = (options.ribStrength ?? 0) >= 0.1;
    const segments =
        detail === 'compact'
            ? Math.max(12, ribs * (deep ? 3 : 2))
            : Math.max(24, deep ? ribs * 6 : 0);
    const geometry = new THREE.LatheGeometry(
        profile.map((point) => new THREE.Vector2(point.radius, point.y)),
        segments,
        segments === ribs * 2 ? Math.PI / segments : 0,
    );

    centerGeometry(geometry);

    if (options.scaleY) {
        geometry.scale(1, options.scaleY, 1);
    }

    if (options.ribCount && options.ribStrength) {
        applyRadialRibbing(geometry, options.ribCount, options.ribStrength);
    }

    geometry.computeVertexNormals();
    return geometry;
}

function createTomatoGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.05 },
            { y: 0.08, radius: 0.3 },
            { y: 0.22, radius: 0.5 },
            { y: 0.44, radius: 0.58 },
            { y: 0.64, radius: 0.55 },
            { y: 0.82, radius: 0.38 },
            { y: 0.95, radius: 0.14 },
            { y: 1, radius: 0.04 },
        ],
        {
            ribCount: 5,
            ribStrength: 0.08,
            scaleY: 0.82,
        },
    );
}

function createBellPepperGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.03 },
            { y: 0.08, radius: 0.18 },
            { y: 0.2, radius: 0.36 },
            { y: 0.42, radius: 0.52 },
            { y: 0.62, radius: 0.48 },
            { y: 0.8, radius: 0.4 },
            { y: 0.95, radius: 0.24 },
            { y: 1.08, radius: 0.08 },
            { y: 1.14, radius: 0.02 },
        ],
        {
            ribCount: 4,
            ribStrength: 0.15,
            scaleY: 0.98,
        },
    );
}

function createCarrotGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.1 },
            { y: 0.05, radius: 0.32 },
            { y: 0.12, radius: 0.4 },
            { y: 0.28, radius: 0.36 },
            { y: 0.48, radius: 0.28 },
            { y: 0.68, radius: 0.18 },
            { y: 0.86, radius: 0.09 },
            { y: 1, radius: 0.035 },
            { y: 1.1, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.06,
            scaleY: 1.06,
        },
    );
}

function applyProduceBend(geometry: THREE.BufferGeometry, amount: number) {
    geometry.computeBoundingBox();
    const boundingBox = geometry.boundingBox;
    const position = geometry.getAttribute('position');
    if (!boundingBox || !position) {
        return geometry;
    }

    const minY = boundingBox.min.y;
    const height = Math.max(boundingBox.max.y - minY, 0.001);
    for (let index = 0; index < position.count; index += 1) {
        const t = (position.getY(index) - minY) / height;
        position.setX(index, position.getX(index) + amount * t * t);
    }

    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return centerGeometry(geometry);
}

function mergeProduceGeometries(geometries: THREE.BufferGeometry[]) {
    const mergedGeometry =
        mergeGeometries(geometries) ?? new THREE.BufferGeometry();
    geometries.forEach((geometry) => {
        geometry.dispose();
    });
    return centerGeometry(mergedGeometry);
}

function createOnionGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.08 },
            { y: 0.06, radius: 0.16 },
            { y: 0.18, radius: 0.38 },
            { y: 0.42, radius: 0.52 },
            { y: 0.68, radius: 0.48 },
            { y: 0.88, radius: 0.28 },
            { y: 1, radius: 0.1 },
            { y: 1.06, radius: 0.02 },
        ],
        {
            scaleY: 0.86,
        },
    );
}

function createEggplantGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.04 },
            { y: 0.08, radius: 0.16 },
            { y: 0.22, radius: 0.3 },
            { y: 0.46, radius: 0.36 },
            { y: 0.7, radius: 0.28 },
            { y: 0.9, radius: 0.14 },
            { y: 1.04, radius: 0.03 },
            { y: 1.1, radius: 0 },
        ],
        {
            scaleY: 1.32,
        },
    );
}

function createCucumberGeometry(detail: PlantGeometryDetail) {
    return applyProduceBend(
        createLatheProduceGeometry(
            detail,
            [
                { y: 0, radius: 0.04 },
                { y: 0.06, radius: 0.16 },
                { y: 0.22, radius: 0.22 },
                { y: 0.52, radius: 0.24 },
                { y: 0.82, radius: 0.2 },
                { y: 0.96, radius: 0.1 },
                { y: 1.04, radius: 0.02 },
            ],
            {
                ribCount: 8,
                ribStrength: 0.04,
                scaleY: 1.18,
            },
        ),
        0.12,
    );
}

function createZucchiniGeometry(detail: PlantGeometryDetail) {
    return applyProduceBend(
        createLatheProduceGeometry(
            detail,
            [
                { y: 0, radius: 0.05 },
                { y: 0.08, radius: 0.14 },
                { y: 0.28, radius: 0.2 },
                { y: 0.58, radius: 0.24 },
                { y: 0.84, radius: 0.22 },
                { y: 0.98, radius: 0.12 },
                { y: 1.06, radius: 0.02 },
            ],
            {
                ribCount: 8,
                ribStrength: 0.035,
                scaleY: 1.28,
            },
        ),
        0.08,
    );
}

function createPumpkinGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.08 },
            { y: 0.08, radius: 0.32 },
            { y: 0.22, radius: 0.52 },
            { y: 0.48, radius: 0.6 },
            { y: 0.72, radius: 0.52 },
            { y: 0.9, radius: 0.3 },
            { y: 1, radius: 0.08 },
            { y: 1.04, radius: 0.02 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.14,
            scaleY: 0.72,
        },
    );
}

function createMelonGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.06 },
            { y: 0.1, radius: 0.3 },
            { y: 0.28, radius: 0.48 },
            { y: 0.5, radius: 0.54 },
            { y: 0.74, radius: 0.46 },
            { y: 0.92, radius: 0.26 },
            { y: 1.02, radius: 0.06 },
            { y: 1.06, radius: 0 },
        ],
        {
            ribCount: 10,
            ribStrength: 0.06,
            scaleY: 0.9,
        },
    );
}

function createBeetGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.12 },
            { y: 0.08, radius: 0.34 },
            { y: 0.22, radius: 0.44 },
            { y: 0.42, radius: 0.4 },
            { y: 0.64, radius: 0.26 },
            { y: 0.84, radius: 0.12 },
            { y: 1, radius: 0.04 },
            { y: 1.08, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.05,
            scaleY: 0.92,
        },
    );
}

function createRadishGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.1 },
            { y: 0.08, radius: 0.3 },
            { y: 0.22, radius: 0.36 },
            { y: 0.4, radius: 0.3 },
            { y: 0.62, radius: 0.16 },
            { y: 0.84, radius: 0.07 },
            { y: 1, radius: 0.03 },
            { y: 1.08, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.04,
            scaleY: 1.08,
        },
    );
}

function createTurnipGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.1 },
            { y: 0.08, radius: 0.34 },
            { y: 0.24, radius: 0.48 },
            { y: 0.46, radius: 0.5 },
            { y: 0.68, radius: 0.36 },
            { y: 0.86, radius: 0.16 },
            { y: 1, radius: 0.05 },
            { y: 1.08, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.045,
            scaleY: 0.78,
        },
    );
}

function createLeekGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.1 },
            { y: 0.12, radius: 0.13 },
            { y: 0.4, radius: 0.16 },
            { y: 0.72, radius: 0.2 },
            { y: 0.94, radius: 0.22 },
            { y: 1.04, radius: 0.1 },
            { y: 1.08, radius: 0.02 },
        ],
        {
            scaleY: 1.22,
        },
    );
}

function createKohlrabiGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.1 },
            { y: 0.1, radius: 0.34 },
            { y: 0.28, radius: 0.48 },
            { y: 0.5, radius: 0.5 },
            { y: 0.72, radius: 0.42 },
            { y: 0.9, radius: 0.22 },
            { y: 1.02, radius: 0.06 },
            { y: 1.08, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.05,
            scaleY: 0.88,
        },
    );
}

function createFennelGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.16 },
            { y: 0.1, radius: 0.36 },
            { y: 0.28, radius: 0.5 },
            { y: 0.5, radius: 0.46 },
            { y: 0.72, radius: 0.28 },
            { y: 0.9, radius: 0.12 },
            { y: 1.02, radius: 0.03 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.16,
            scaleY: 0.7,
        },
    );
}

function createOkraGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.03 },
            { y: 0.08, radius: 0.1 },
            { y: 0.28, radius: 0.16 },
            { y: 0.58, radius: 0.14 },
            { y: 0.84, radius: 0.08 },
            { y: 1, radius: 0.03 },
            { y: 1.06, radius: 0 },
        ],
        {
            ribCount: 8,
            ribStrength: 0.18,
            scaleY: 1.2,
        },
    );
}

function createArtichokeGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.06 },
            { y: 0.1, radius: 0.22 },
            { y: 0.28, radius: 0.38 },
            { y: 0.5, radius: 0.4 },
            { y: 0.72, radius: 0.3 },
            { y: 0.9, radius: 0.14 },
            { y: 1.04, radius: 0.02 },
        ],
        {
            ribCount: 10,
            ribStrength: 0.12,
            scaleY: 1.12,
        },
    );
}

function createBeanpodGeometry(detail: PlantGeometryDetail) {
    return applyProduceBend(
        createLatheProduceGeometry(
            detail,
            [
                { y: 0, radius: 0.02 },
                { y: 0.06, radius: 0.07 },
                { y: 0.28, radius: 0.09 },
                { y: 0.62, radius: 0.09 },
                { y: 0.9, radius: 0.06 },
                { y: 1.02, radius: 0.02 },
                { y: 1.06, radius: 0 },
            ],
            {
                scaleY: 1.16,
            },
        ),
        0.16,
    );
}

function createPeapodGeometry(detail: PlantGeometryDetail) {
    return applyProduceBend(
        createLatheProduceGeometry(
            detail,
            [
                { y: 0, radius: 0.02 },
                { y: 0.08, radius: 0.08 },
                { y: 0.3, radius: 0.12 },
                { y: 0.52, radius: 0.11 },
                { y: 0.74, radius: 0.12 },
                { y: 0.92, radius: 0.07 },
                { y: 1.04, radius: 0.02 },
            ],
            {
                ribCount: 4,
                ribStrength: 0.12,
                scaleY: 1.08,
            },
        ),
        0.2,
    );
}

// Keep the number, position and scale of every berry, floret and clove.
function createProduceSphere(
    detail: PlantGeometryDetail,
    radius: number,
    width: number,
    height: number,
) {
    return detail === 'compact'
        ? new THREE.SphereGeometry(radius, width - 2, 4)
        : new THREE.SphereGeometry(radius, width, height);
}

function createCabbageGeometry(detail: PlantGeometryDetail) {
    const leafOffsets = [
        { x: 0, y: 0.02, z: 0, radius: 0.42, flatten: 0.62 },
        { x: 0.08, y: -0.04, z: 0.06, radius: 0.4, flatten: 0.58 },
        { x: -0.07, y: 0.04, z: -0.05, radius: 0.39, flatten: 0.6 },
        { x: 0.04, y: 0.08, z: -0.08, radius: 0.36, flatten: 0.54 },
        { x: -0.06, y: -0.06, z: 0.07, radius: 0.35, flatten: 0.52 },
        { x: 0, y: 0, z: 0, radius: 0.3, flatten: 0.7 },
    ];
    const geometries = leafOffsets.map((leaf, index) => {
        const geometry = createProduceSphere(detail, leaf.radius, 10, 8);
        geometry.scale(1.12, leaf.flatten, 1.12);
        geometry.rotateY(index * 0.7);
        geometry.translate(leaf.x, leaf.y, leaf.z);
        return geometry;
    });

    return mergeProduceGeometries(geometries);
}

function createProduceClusterGeometry(
    detail: PlantGeometryDetail,
    {
        count,
        flatten,
        radius,
        spread,
    }: {
        count: number;
        flatten: number;
        radius: number;
        spread: number;
    },
) {
    const geometries: THREE.BufferGeometry[] = [];
    for (let index = 0; index < count; index += 1) {
        const t = index / Math.max(count - 1, 1);
        const y = (0.5 - t) * 0.22;
        const ringRadius = Math.sin(t * Math.PI * 0.82) * spread;
        const angle = index * 2.399;
        const geometry = createProduceSphere(
            detail,
            radius * (0.28 - t * 0.08),
            8,
            6,
        );
        geometry.scale(1, flatten, 1);
        geometry.translate(
            Math.cos(angle) * ringRadius,
            y,
            Math.sin(angle) * ringRadius,
        );
        geometries.push(geometry);
    }

    return mergeProduceGeometries(geometries);
}

function createGarlicGeometry(detail: PlantGeometryDetail) {
    const cloveCount = 6;
    const geometries = Array.from({ length: cloveCount }, (_, index) => {
        const angle = (index / cloveCount) * Math.PI * 2;
        const geometry = createProduceSphere(detail, 0.2, 8, 6);
        geometry.scale(0.62, 1.12, 0.5);
        geometry.rotateY(angle);
        geometry.translate(
            Math.cos(angle) * 0.14,
            0.02,
            Math.sin(angle) * 0.14,
        );
        return geometry;
    });
    const neck = createProduceSphere(detail, 0.12, 8, 6);
    neck.scale(0.7, 0.55, 0.7);
    neck.translate(0, -0.16, 0);
    geometries.push(neck);

    return mergeProduceGeometries(geometries);
}

function createStrawberryGeometry(detail: PlantGeometryDetail) {
    return createLatheProduceGeometry(
        detail,
        [
            { y: 0, radius: 0.03 },
            { y: 0.08, radius: 0.2 },
            { y: 0.22, radius: 0.32 },
            { y: 0.42, radius: 0.42 },
            { y: 0.62, radius: 0.38 },
            { y: 0.82, radius: 0.26 },
            { y: 1.02, radius: 0.12 },
            { y: 1.16, radius: 0.03 },
        ],
        {
            scaleY: 1.06,
        },
    );
}

function createBlueberryClusterGeometry(detail: PlantGeometryDetail) {
    const berryOffsets = [
        { x: 0, y: 0.12, z: 0, radius: 0.22 },
        { x: 0.18, y: 0.02, z: 0.05, radius: 0.2 },
        { x: -0.18, y: 0.02, z: -0.04, radius: 0.2 },
        { x: 0.08, y: -0.12, z: -0.16, radius: 0.19 },
        { x: -0.08, y: -0.12, z: 0.16, radius: 0.19 },
        { x: 0, y: -0.02, z: 0.18, radius: 0.18 },
    ];
    const geometries = berryOffsets.map((berry) => {
        const geometry = createProduceSphere(detail, berry.radius, 10, 8);
        geometry.translate(berry.x, berry.y, berry.z);
        return geometry;
    });

    return mergeProduceGeometries(geometries);
}

function createRaspberryGeometry(detail: PlantGeometryDetail) {
    const berryOffsets = [
        { x: 0, y: 0.28, z: 0, radius: 0.14 },
        { x: 0.12, y: 0.16, z: 0.08, radius: 0.13 },
        { x: -0.12, y: 0.16, z: -0.06, radius: 0.13 },
        { x: 0.14, y: 0.02, z: -0.1, radius: 0.125 },
        { x: -0.14, y: 0.02, z: 0.1, radius: 0.125 },
        { x: 0, y: 0.02, z: 0.16, radius: 0.125 },
        { x: 0, y: -0.12, z: 0, radius: 0.13 },
        { x: 0.12, y: -0.1, z: 0.08, radius: 0.12 },
        { x: -0.12, y: -0.1, z: -0.08, radius: 0.12 },
        { x: 0.08, y: -0.24, z: -0.08, radius: 0.11 },
        { x: -0.08, y: -0.24, z: 0.08, radius: 0.11 },
        { x: 0, y: -0.26, z: 0, radius: 0.11 },
    ];
    const geometries = berryOffsets.map((berry) => {
        const geometry = createProduceSphere(detail, berry.radius, 8, 7);
        geometry.scale(1, 1.08, 1);
        geometry.translate(berry.x, berry.y, berry.z);
        return geometry;
    });

    return mergeProduceGeometries(geometries);
}

const vegetableBuilders: Record<
    VegetableType,
    (detail: PlantGeometryDetail) => THREE.BufferGeometry
> = {
    strawberry: createStrawberryGeometry,
    blueberry: createBlueberryClusterGeometry,
    raspberry: createRaspberryGeometry,
    tomato: createTomatoGeometry,
    cucumber: createCucumberGeometry,
    bellpepper: createBellPepperGeometry,
    carrot: createCarrotGeometry,
    onion: createOnionGeometry,
    eggplant: createEggplantGeometry,
    zucchini: createZucchiniGeometry,
    pumpkin: createPumpkinGeometry,
    melon: createMelonGeometry,
    beet: createBeetGeometry,
    radish: createRadishGeometry,
    turnip: createTurnipGeometry,
    garlic: createGarlicGeometry,
    leek: createLeekGeometry,
    broccoli: (detail) =>
        createProduceClusterGeometry(detail, {
            count: 16,
            flatten: 0.82,
            radius: 0.5,
            spread: 0.34,
        }),
    cauliflower: (detail) =>
        createProduceClusterGeometry(detail, {
            count: 16,
            flatten: 0.78,
            radius: 0.52,
            spread: 0.36,
        }),
    cabbage: createCabbageGeometry,
    beanpod: createBeanpodGeometry,
    peapod: createPeapodGeometry,
    artichoke: createArtichokeGeometry,
    okra: createOkraGeometry,
    fennel: createFennelGeometry,
    kohlrabi: createKohlrabiGeometry,
};

// A garden often uses only a few of the 26 shapes. Share immutable topology
// between batches, building each shape only on first use at that detail.
const geometries = {
    compact: new Map<VegetableType, THREE.BufferGeometry>(),
    full: new Map<VegetableType, THREE.BufferGeometry>(),
};

export function getPlantVegetableGeometry(
    type: VegetableType,
    detail: PlantGeometryDetail,
) {
    const cache = geometries[detail];
    let geometry = cache.get(type);
    if (!geometry) {
        geometry = vegetableBuilders[type](detail);
        cache.set(type, geometry);
    }
    return geometry;
}
