import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {
    getChunkyFrondStalkLength,
    isChunkyFrondLeafType,
} from './chunkyPlantDefinition';
import {
    getPlantLeafGeometry,
    getPlantLeafGeometryTriangleCount,
    type PlantLeafType,
} from './plantLeafGeometry';
import { getWitheredLeafTip } from './witheredLeafShape';

const leafTypes: PlantLeafType[] = [
    'round',
    'oval',
    'heart',
    'serrated',
    'compound',
    'ruffled',
    'lobed',
    'strap',
    'tubular',
    'lanceolate',
    'trifoliate',
    'pinnate',
    'feathery',
    'palmate',
];

test('all leaf silhouettes produce finite, index-valid geometry', () => {
    for (const leafType of leafTypes) {
        for (const detail of ['compact', 'full'] as const) {
            const geometry = getPlantLeafGeometry(leafType, detail);
            const positions = geometry.getAttribute('position');
            const triangleCount = getPlantLeafGeometryTriangleCount(
                leafType,
                detail,
            );
            geometry.computeBoundingBox();
            geometry.computeBoundingSphere();

            assert.ok(positions.count >= 3, `${leafType} ${detail} vertices`);
            assert.ok(
                Array.from(positions.array).every(Number.isFinite),
                `${leafType} ${detail} positions should be finite`,
            );
            assert.ok(
                Number.isInteger(triangleCount) && triangleCount > 0,
                `${leafType} ${detail} triangle count`,
            );
            assert.ok(geometry.boundingBox);
            assert.ok(geometry.boundingSphere);
            assert.ok(
                geometry.boundingBox.min
                    .toArray()
                    .concat(geometry.boundingBox.max.toArray())
                    .every(Number.isFinite),
                `${leafType} ${detail} bounds should be finite`,
            );
            assert.ok(
                Number.isFinite(geometry.boundingSphere.radius) &&
                    geometry.boundingSphere.radius > 0,
                `${leafType} ${detail} bounding sphere`,
            );

            if (geometry.index) {
                assert.equal(geometry.index.count % 3, 0);
                assert.ok(
                    Array.from(geometry.index.array).every(
                        (index) =>
                            Number.isInteger(index) &&
                            index >= 0 &&
                            index < positions.count,
                    ),
                    `${leafType} ${detail} indices should reference vertices`,
                );
            }
        }
    }
});

test('compact leaf silhouettes retain their footprint without adding triangles', () => {
    for (const leafType of leafTypes) {
        const full = getPlantLeafGeometry(leafType, 'full');
        const compact = getPlantLeafGeometry(leafType, 'compact');
        full.computeBoundingBox();
        compact.computeBoundingBox();

        const fullBounds = full.boundingBox;
        const compactBounds = compact.boundingBox;
        assert.ok(fullBounds);
        assert.ok(compactBounds);
        assert.ok(
            getPlantLeafGeometryTriangleCount(leafType, 'compact') <=
                getPlantLeafGeometryTriangleCount(leafType, 'full'),
            `${leafType} compact geometry should not add triangles`,
        );

        if (leafType !== 'tubular') {
            assert.ok(
                getPlantLeafGeometryTriangleCount(leafType, 'compact') <
                    getPlantLeafGeometryTriangleCount(leafType, 'full'),
                `${leafType} should use fewer compact triangles`,
            );
        }

        const fullWidth = fullBounds.max.x - fullBounds.min.x;
        const fullHeight = fullBounds.max.y - fullBounds.min.y;
        const compactWidth = compactBounds.max.x - compactBounds.min.x;
        const compactHeight = compactBounds.max.y - compactBounds.min.y;
        const minimumWidthRatio =
            leafType === 'lobed' ||
            leafType === 'feathery' ||
            leafType === 'pinnate' ||
            leafType === 'compound'
                ? 0.68
                : 0.8;
        assert.ok(
            compactWidth >= fullWidth * minimumWidthRatio,
            `${leafType} compact width should retain its silhouette`,
        );
        assert.ok(
            compactHeight >= fullHeight * 0.8,
            `${leafType} compact height should retain its silhouette`,
        );
    }
});

test('compound fronds read as tapering leaflets, not a thin saw', () => {
    const frondLeafTypes = [
        'feathery',
        'pinnate',
        'compound',
    ] satisfies PlantLeafType[];

    for (const leafType of frondLeafTypes) {
        const geometry = getPlantLeafGeometry(leafType, 'full');
        geometry.computeBoundingBox();
        const bounds = geometry.boundingBox;
        assert.ok(bounds);
        const width = bounds.max.x - bounds.min.x;
        const height = bounds.max.y - bounds.min.y;
        assert.ok(
            width / height >= 0.55,
            `${leafType} should stay triangular, not a strip`,
        );
        assert.ok(
            getPlantLeafGeometryTriangleCount(leafType, 'full') >= 24,
            `${leafType} should be built from multiple leaflets`,
        );
    }
});

function getSignedVolume(geometry: ReturnType<typeof getPlantLeafGeometry>) {
    const positions = geometry.getAttribute('position');
    const index = geometry.index;
    assert.ok(index);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let volume = 0;
    for (let triangle = 0; triangle < index.count; triangle += 3) {
        a.fromBufferAttribute(positions, index.getX(triangle));
        b.fromBufferAttribute(positions, index.getX(triangle + 1));
        c.fromBufferAttribute(positions, index.getX(triangle + 2));
        volume += a.dot(b.cross(c)) / 6;
    }
    return volume;
}

function getOpenEdgeCount(geometry: ReturnType<typeof getPlantLeafGeometry>) {
    const index = geometry.index;
    assert.ok(index);
    const edges = new Set<string>();
    for (let triangle = 0; triangle < index.count; triangle += 3) {
        const corners = [0, 1, 2].map((corner) =>
            index.getX(triangle + corner),
        );
        corners.forEach((from, corner) => {
            edges.add(`${from}:${corners[(corner + 1) % 3]}`);
        });
    }
    let open = 0;
    for (const edge of edges) {
        const [from, to] = edge.split(':');
        if (!edges.has(`${to}:${from}`)) {
            open += 1;
        }
    }
    return open;
}

test('leaves are closed lenses wound outward', () => {
    for (const leafType of leafTypes) {
        for (const detail of ['compact', 'full'] as const) {
            const geometry = getPlantLeafGeometry(leafType, detail);
            const positions = geometry.getAttribute('position');

            assert.equal(
                geometry,
                getPlantLeafGeometry(leafType, detail),
                `${leafType} ${detail} geometry should be shared`,
            );
            assert.ok(
                Array.from(positions.array).every(Number.isFinite),
                `${leafType} ${detail} positions should be finite`,
            );
            assert.equal(
                getOpenEdgeCount(geometry),
                0,
                `${leafType} ${detail} leaf should be closed`,
            );
            assert.ok(
                getSignedVolume(geometry) > 0,
                `${leafType} ${detail} leaf should wind outward`,
            );
        }
    }
});

test('leaves grow out from their origin and have real thickness', () => {
    for (const leafType of leafTypes) {
        for (const detail of ['compact', 'full'] as const) {
            const leaf = getPlantLeafGeometry(leafType, detail);
            leaf.computeBoundingBox();
            const bounds = leaf.boundingBox;
            assert.ok(bounds);
            const frond = isChunkyFrondLeafType(leafType);

            // Blades start just behind the petiole end; fronds run back
            // along the stalk the petiole draws, and never past its base.
            assert.ok(
                bounds.min.y >=
                    (frond ? -getChunkyFrondStalkLength(leafType) : -0.25),
                `${leafType} ${detail} leaf should start at its origin`,
            );
            assert.ok(
                bounds.max.y >= (frond ? 0.5 : 0.9),
                `${leafType} ${detail} leaf should grow forward`,
            );
            assert.ok(
                bounds.max.z - bounds.min.z >= 0.09,
                `${leafType} ${detail} leaf should be thick`,
            );
        }
    }
});

test('compact leaves cost fewer triangles than full ones', () => {
    for (const leafType of leafTypes) {
        assert.ok(
            getPlantLeafGeometryTriangleCount(leafType, 'compact') <
                getPlantLeafGeometryTriangleCount(leafType, 'full'),
            `${leafType} compact geometry should be cheaper`,
        );
    }
});

function getExtent(geometry: ReturnType<typeof getPlantLeafGeometry>) {
    geometry.computeBoundingBox();
    assert.ok(geometry.boundingBox);
    return geometry.boundingBox.getSize(new THREE.Vector3());
}

test('every leaf shape has one shared dry version, shrivelled and curled', () => {
    for (const leafType of leafTypes) {
        for (const detail of ['compact', 'full'] as const) {
            const label = `${leafType} ${detail}`;
            const living = getPlantLeafGeometry(leafType, detail);
            const dry = getPlantLeafGeometry(leafType, detail, 'dead');

            assert.notEqual(dry, living, label);
            assert.equal(
                dry,
                getPlantLeafGeometry(leafType, detail, 'dead'),
                `${label} dry geometry should be shared`,
            );
            for (const name of ['position', 'normal']) {
                assert.ok(
                    Array.from(dry.getAttribute(name).array).every(
                        Number.isFinite,
                    ),
                    `${label} dry ${name} should be finite`,
                );
            }
            assert.ok(
                getExtent(dry).y < getExtent(living).y,
                `${label} should droop`,
            );
            assert.ok(
                getExtent(dry).z > 0.3,
                `${label} should curl out of its plane`,
            );
            assert.ok(
                getPlantLeafGeometryTriangleCount(leafType, detail, 'dead') <=
                    Math.max(
                        getPlantLeafGeometryTriangleCount(leafType, detail),
                        120,
                    ),
                `${label} dry geometry should stay in budget`,
            );
        }
    }
});

test('dry leaves stay closed and wound outward', () => {
    for (const leafType of leafTypes) {
        for (const detail of ['compact', 'full'] as const) {
            const dry = getPlantLeafGeometry(leafType, detail, 'dead');
            assert.equal(getOpenEdgeCount(dry), 0, `${leafType} ${detail}`);
            assert.ok(getSignedVolume(dry) > 0, `${leafType} ${detail}`);
        }
    }
});

test('a dead plant knows where the tips of its dry leaves are', () => {
    for (const leafType of leafTypes) {
        const { y, z } = getWitheredLeafTip(leafType);
        const positions = getPlantLeafGeometry(
            leafType,
            'full',
            'dead',
        ).getAttribute('position');
        let nearest = Number.POSITIVE_INFINITY;
        for (let index = 0; index < positions.count; index += 1) {
            nearest = Math.min(
                nearest,
                Math.hypot(
                    positions.getY(index) - y,
                    positions.getZ(index) - z,
                ),
            );
        }
        assert.ok(
            nearest < 0.16,
            `${leafType} ends ${nearest.toFixed(2)} away`,
        );
    }
});
