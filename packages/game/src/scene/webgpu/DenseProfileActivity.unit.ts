import assert from 'node:assert/strict';
import test from 'node:test';
import { createMockGarden } from '../../hooks/useCurrentGarden';
import { createSceneCurrentGardenAdapter } from '../../hooks/useSceneCurrentGarden';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import { denseProfileHabitats } from './DenseProfileActivity';
import { createProfileActivityClock } from './profileActivityClock';

test('dense replay seeds visible bird perches and real pollinator targets without changing the garden', () => {
    const garden = createSceneCurrentGardenAdapter()(
        createMockGarden('summer', 'dense'),
    );
    assert(garden);
    const data = getLocalSandboxBlockData();
    const activity = denseProfileHabitats(garden, data, 0.5);
    assert.equal(garden.stacks.length, 625);
    assert.equal(
        garden.stacks.reduce((count, stack) => count + stack.blocks.length, 0),
        661,
    );
    assert.equal(new Set(activity.birds.map((bird) => bird.home.id)).size, 2);
    assert(
        activity.birds.every(
            ({ home }) => Math.hypot(home.position.x, home.position.z) < 3,
        ),
    );
    assert(activity.butterfly);
    assert(
        activity.butterfly.habitat.targets.every(
            (flower) =>
                flower.kind === 'ground-flower' &&
                Math.hypot(flower.position.x, flower.position.z) < 4,
        ),
    );
    assert.deepEqual(
        activity.butterfly,
        denseProfileHabitats(garden, data, 0.5).butterfly,
    );
});

test('seeking a replay consumes one tick per frame and holds the resulting pose', () => {
    const clock = createProfileActivityClock('stepped');
    assert.equal(clock.advance(), 0);
    clock.request(3);
    clock.request(2);
    assert.deepEqual(
        [clock.advance(), clock.advance(), clock.advance()],
        [1, 2, 3],
    );
    assert.equal(clock.frame.now, 0.05);
    assert.equal(clock.readDelta(), 1 / 60);
    assert.equal(clock.advance(), 3);
    assert.equal(clock.readDelta(), 0);
    clock.request();
    assert.equal(clock.advance(), 4);
});
