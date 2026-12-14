import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { getMovingPickupAnchor, getPickupSpringPose } from './PickableGroup';

test('a remote actor holds from its current footing and aligns with the chosen placement cell', () => {
    const home = new Vector3(2, 0.4, 3);
    const actor = new Group();
    actor.position.set(6, 1, 4);
    actor.scale.setScalar(0.5);
    const body = new Mesh(new BoxGeometry(0.2, 1, 0.2));
    body.position.y = 0.5;
    actor.add(body);
    const pickup = new Group();
    pickup.add(actor);
    const anchor = getMovingPickupAnchor(actor, home);
    assert.ok(anchor);
    assert.deepEqual(anchor.position.toArray(), [6, 1, 4]);
    assert.equal(anchor.topY, 1.5);

    // The logical source is still the home tile. Removing the frozen pose
    // offset places the carried actor on the selected cell's rendered origin.
    const destination = new Vector3(7, 0.5, 6);
    const pose = getPickupSpringPose(5, 0.1, 3, anchor);
    pickup.position.set(...pose.internalPosition);
    const visual = new Group();
    visual.position.set(...pose.visualOffset);
    pickup.add(visual);
    visual.add(actor);
    assert.ok(
        actor.getWorldPosition(new Vector3()).distanceTo(destination) < 1e-8,
    );

    actor.visible = false;
    assert.equal(getMovingPickupAnchor(actor, home), undefined);
    actor.visible = true;
    actor.position.copy(home);
    assert.equal(getMovingPickupAnchor(actor, home), undefined);
    assert.deepEqual(getPickupSpringPose(5, 0.1, 3), {
        internalPosition: [5, 0.1, 3],
        visualOffset: [0, 0, 0],
    });
});

test('a remote actor’s correction leaves the footprint and recycler at the preview cell', () => {
    const home = new Vector3(-2, 0.4, 0);
    const pickup = new Group();
    const visual = new Group();
    const animal = new Group();
    animal.position.set(1, 0.4, 0);
    visual.add(animal);
    pickup.add(visual);

    const marker = new Group();
    marker.position.copy(home);
    const recycler = new Group();
    recycler.position.copy(home).add(new Vector3(0, 0.2, 0));
    pickup.add(marker, recycler);

    const anchor = getMovingPickupAnchor(animal, home);
    assert.ok(anchor);
    const pose = getPickupSpringPose(2, 0.2, 3, anchor);
    pickup.position.set(...pose.internalPosition);
    visual.position.set(...pose.visualOffset);

    const cell = new Vector3(0, 0.6, 3);
    assert.ok(animal.getWorldPosition(new Vector3()).distanceTo(cell) < 1e-8);
    assert.ok(marker.getWorldPosition(new Vector3()).distanceTo(cell) < 1e-8);
    assert.ok(
        recycler
            .getWorldPosition(new Vector3())
            .distanceTo(new Vector3(0, 0.8, 3)) < 1e-8,
    );
});
