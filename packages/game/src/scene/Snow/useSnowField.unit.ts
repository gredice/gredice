import assert from 'node:assert/strict';
import test from 'node:test';
import { createRoot } from '@react-three/fiber/legacy';
import { act, createElement, useLayoutEffect } from 'react';
import { type SnowFieldUniforms, useSnowFieldUniforms } from './useSnowField';

type Settings = Parameters<typeof useSnowFieldUniforms>[1];

function Field({
    clock,
    settings,
    fields,
}: {
    clock: { value: number };
    settings: Settings;
    fields: SnowFieldUniforms[];
}) {
    const uniforms = useSnowFieldUniforms(clock, settings);
    useLayoutEffect(() => {
        fields.push(uniforms);
    });
    return null;
}

test('snow uniforms survive zoom and wind changes until the scene clock is replaced', async (t) => {
    const root = createRoot(new EventTarget() as OffscreenCanvas);
    const gl = {
        render: () => undefined,
        setPixelRatio: () => undefined,
        setSize: () => undefined,
    };
    await root.configure({
        gl,
        size: { width: 1, height: 1, top: 0, left: 0 },
        dpr: 1,
        frameloop: 'never',
    });
    const previous = Reflect.get(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);
    t.after(async () => {
        await act(async () => root.unmount());
        if (previous === undefined)
            Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT');
        else Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', previous);
    });

    const fields: SnowFieldUniforms[] = [];
    const render = async (clock: { value: number }, settings: Settings) => {
        await act(async () =>
            root.render(createElement(Field, { clock, settings, fields })),
        );
        const field = fields.pop();
        assert.ok(field);
        return field;
    };

    let now = 10;
    let reads = 0;
    const clock = {
        get value() {
            reads++;
            return now;
        },
    };
    const wind = { rate: 1, velocityX: 0.25, velocityZ: 0 };
    const field = await render(clock, wind);
    const drift = field.uDriftBase.value;
    // Only the layout effect samples the clock. Reading its value in the
    // uniform initializer would also make it a dependency in compiled builds.
    assert.equal(reads, 1);
    assert.equal(field.uMotionEpoch.value, 10);
    // A zoom accumulates a correction that must survive the next frame.
    field.uFallShift.value = 2;
    now = 12;
    assert.equal(await render(clock, { ...wind }), field);
    assert.equal(reads, 1);
    assert.equal(field.uTime.value, 12);
    assert.equal(field.uMotionEpoch.value, 10);
    assert.equal(field.uFallShift.value, 2);

    now = 14;
    const reduced = { rate: 0.25, velocityX: 0, velocityZ: -1 };
    assert.equal(await render(clock, reduced), field);
    assert.equal(field.uDriftBase.value, drift);
    assert.deepEqual(drift.toArray(), [1, 0]);
    assert.equal(field.uMotionBase.value, 4);
    now = 18;
    assert.equal(await render(clock, wind), field);
    assert.equal(field.uMotionBase.value, 5);
    assert.deepEqual(drift.toArray(), [1, -1]);

    const replacement = await render({ value: 1 }, wind);
    assert.notEqual(replacement, field);
    assert.equal(replacement.uMotionEpoch.value, 1);
    assert.equal(replacement.uMotionBase.value, 0);
    assert.equal(replacement.uFallShift.value, 0);
    assert.deepEqual(replacement.uDriftBase.value.toArray(), [0, 0]);
});
