import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    BufferAttribute,
    BufferGeometry,
    Float32BufferAttribute,
    SphereGeometry,
} from 'three';
import { pineDetail } from '../FoliageDetails';
import { createFoliagePreview, isPineWood } from '../scene/foliagePreview';
import { adventPineDesign, layoutAdventPine } from './pineAdventLayout';
import { createAdventLeafPress } from './pineAdventLeaves';
import { getAdventPineTiers } from './pineAdventShape';
import { adventPineScale } from './pineAdventSnow';

// The wood of Pine.glb and one foliage face to take the leaf swatch from.
function pineSource() {
    const source = new BufferGeometry();
    source.setAttribute(
        'position',
        new Float32BufferAttribute(
            [0, -1, 0, 0, -0.5, 0, 0.5, -1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1],
            3,
        ),
    );
    source.setAttribute(
        'uv',
        new Float32BufferAttribute(
            [
                0.24, 0.08, 0.24, 0.08, 0.24, 0.08, 0.04, 0.21, 0.04, 0.21,
                0.04, 0.21,
            ],
            2,
        ),
    );
    source.setIndex([0, 1, 2, 3, 4, 5]);
    source.computeVertexNormals();
    return source;
}

const layout = layoutAdventPine(getAdventPineTiers(true));
const leafVertices = 7;

describe('advent pine leaves under the snow', () => {
    for (const quality of [0.6, 1, 1.4]) {
        const detail = pineDetail(quality);
        it(`detail ${detail}: no leaf of a tier sticks out through its own cap`, () => {
            const pine = createFoliagePreview(
                pineSource(),
                'pine',
                'clusters',
                'evergreen',
                detail,
            );
            const position = pine.getAttribute('position');
            const uv = pine.getAttribute('uv');
            const press = createAdventLeafPress(pine, layout);
            assert.ok(press && position instanceof BufferAttribute);
            const { rest, pressed } = press;
            assert.deepEqual(rest, Float32Array.from(position.array));
            let first = 0;
            while (isPineWood(uv.getX(first))) first++;
            assert.ok(first > 0);
            assert.equal((position.count - first) % leafVertices, 0);
            const reach = (positions: Float32Array, vertex: number) =>
                Math.hypot(
                    positions[vertex * 3] * adventPineScale[0],
                    positions[vertex * 3 + 2] * adventPineScale[2],
                );
            const { depth, lobes } = adventPineDesign.snow;
            let stoodOut = 0;
            let moved = 0;
            for (let vertex = 0; vertex < position.count; vertex++) {
                const y = rest[vertex * 3 + 1];
                // Leaves only lie down: none rises, drops or spreads.
                assert.equal(pressed[vertex * 3 + 1], y);
                const before = reach(rest, vertex);
                const after = reach(pressed, vertex);
                assert.ok(after <= before + 1e-6);
                if (after < before - 1e-6) moved++;
                // The wood stays where it is.
                if (vertex < first) assert.equal(after, before);
                const root =
                    vertex < first
                        ? undefined
                        : first +
                          Math.floor((vertex - first) / leafVertices) *
                              leafVertices;
                for (const { tier, green } of layout.tiers) {
                    const notch = tier.hem + green;
                    // The hem under the deepest lobe keeps its leaves.
                    if (
                        y > tier.hem - 0.1 &&
                        y <= notch - green * lobes * 1.3 &&
                        root !== undefined &&
                        rest[root * 3 + 1] <= tier.tip
                    ) {
                        continue;
                    }
                    const covered =
                        y >= notch - green * lobes * 0.7 && y <= tier.top;
                    if (!covered) continue;
                    if (before > tier.radius(y) + depth) stoodOut++;
                    if (after <= tier.radius(y)) continue;
                    // What still reaches past the cap's resting surface
                    // grows from the tier above and hangs over the cap.
                    assert.ok(root !== undefined);
                    assert.ok(rest[root * 3 + 1] > tier.top - 0.03);
                    assert.equal(after, before);
                }
            }
            // At rest some sprays stand out through the snow.
            assert.ok(stoodOut > 10, String(stoodOut));
            assert.ok(moved > 30 && moved < position.count * 0.6);

            press.press(true);
            assert.deepEqual(Float32Array.from(position.array), pressed);
            const uploaded = position.version;
            press.press(false);
            assert.deepEqual(Float32Array.from(position.array), rest);
            assert.ok(position.version > uploaded);
            pine.dispose();
        });
    }

    it('leaves a crown that is not leaf sprays alone', () => {
        // All wood: no leaves follow it.
        const smooth = new SphereGeometry(0.4);
        smooth.attributes.uv.array.fill(0.24);
        assert.equal(createAdventLeafPress(smooth, layout), null);
        // Foliage that is not whole sprays, as the smooth model's own faces.
        const faces = new SphereGeometry(0.4, 4, 3);
        faces.attributes.uv.array.fill(0.04);
        assert.notEqual(faces.attributes.position.count % leafVertices, 0);
        assert.equal(createAdventLeafPress(faces, layout), null);
    });
});
