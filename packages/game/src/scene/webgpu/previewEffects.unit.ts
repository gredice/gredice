import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BoxGeometry,
    Group,
    InstancedMesh,
    Matrix4,
    MeshStandardMaterial,
    Scene,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { registerParticlePools } from '../../particles/particlePools';
import { createOpaquePreviewLighting } from './opaquePreviewLighting';
import { createPreviewEffects } from './previewEffects';

void test('idle pools wake, animate, empty and respawn with matching bounds on both backends', () => {
    const source = new Scene();
    const group = new Group();
    group.position.y = 2;
    source.add(group);
    const material = new MeshStandardMaterial({
        transparent: true,
        opacity: 0.85,
        color: '#8fcfc4',
    });
    const geometry = new BoxGeometry();
    const pool = new InstancedMesh(geometry, material, 3);
    pool.name = 'Particles:water';
    pool.renderOrder = 12;
    pool.count = 0;
    pool.visible = false;
    group.add(pool);
    source.updateMatrixWorld();
    const disposed: string[] = [];
    geometry.addEventListener('dispose', () => disposed.push('geometry'));
    material.addEventListener('dispose', () => disposed.push('material'));
    pool.instanceMatrix.addEventListener('dispose', () =>
        disposed.push('source matrix'),
    );

    for (const lighting of [undefined, createOpaquePreviewLighting()]) {
        const projected = new Scene();
        const effects = createPreviewEffects(source, projected, lighting);
        effects.update();
        assert.equal(projected.children.length, 0);
        const unregister = registerParticlePools(source, [pool]);
        effects.update();
        const draw = projected.getObjectByName(pool.name);
        assert.ok(draw instanceof InstancedMesh);
        assert.equal(draw.count, 0);
        assert.equal(draw.visible, false);
        assert.equal(draw.renderOrder, pool.renderOrder);
        assert.equal(draw.geometry, geometry);
        assert.notEqual(draw.instanceMatrix, pool.instanceMatrix);
        assert.equal(draw.instanceMatrix.array, pool.instanceMatrix.array);
        if (lighting) {
            assert.ok(draw.material instanceof MeshStandardNodeMaterial);
            assert.equal(draw.material.transparent, true);
            assert.equal(draw.material.opacity, material.opacity);
            assert.ok(draw.material.color.equals(material.color));
            assert.equal(draw.material.depthWrite, material.depthWrite);
            assert.equal(draw.material.depthTest, material.depthTest);
            draw.material.addEventListener('dispose', () =>
                disposed.push('node'),
            );
        } else {
            assert.equal(draw.material, material);
        }
        pool.visible = true;
        pool.count = 2;
        pool.setMatrixAt(0, new Matrix4().makeTranslation(3, 0, 0));
        pool.setMatrixAt(1, new Matrix4().makeTranslation(5, 0, 0));
        pool.instanceMatrix.needsUpdate = true;
        effects.update();
        assert.equal(draw.visible, true);
        assert.equal(draw.count, 2);
        assert.equal(draw.matrix.elements[13], 2);
        assert.equal(draw.boundingSphere?.center.x, 4);
        const matrix = new Matrix4();
        draw.getMatrixAt(1, matrix);
        assert.equal(matrix.elements[12], 5);
        group.visible = false;
        effects.update();
        assert.equal(draw.visible, false);
        group.visible = true;
        pool.count = 0;
        effects.update();
        assert.equal(draw.visible, false);
        pool.count = 1;
        pool.setMatrixAt(0, new Matrix4().makeTranslation(-14, 0, 0));
        pool.instanceMatrix.needsUpdate = true;
        effects.update();
        assert.equal(draw.boundingSphere?.center.x, -14);
        unregister();
        effects.update();
        assert.equal(projected.children.length, 0);
        // A subsequent provider can mount into the same R3F root on a garden switch.
        const unregisterNext = registerParticlePools(source, [pool]);
        effects.update();
        const replacement = projected.getObjectByName(pool.name);
        assert.ok(replacement instanceof InstancedMesh);
        assert.notEqual(replacement, draw);
        assert.equal(replacement.count, 1);
        effects.dispose();
        unregisterNext();
        assert.equal(projected.children.length, 0);
        pool.count = 0;
        pool.visible = false;
    }
    assert.deepEqual(disposed, ['node']);
});
