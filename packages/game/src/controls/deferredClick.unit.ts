import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdBlockInteractions } from './blockInteractionSuppression';
import { scheduleDeferredClick } from './deferredClick';

test('preparation runs outside the tap handler without changing selection time', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const calls: string[] = [];
    scheduleDeferredClick(
        () => calls.push('open'),
        340,
        () => calls.push('prepare'),
    );
    assert.deepEqual(calls, []);
    t.mock.timers.tick(339);
    assert.deepEqual(calls, ['prepare']);
    t.mock.timers.tick(1);
    assert.deepEqual(calls, ['prepare', 'open']);
});

test('a second tap or removal cancels the pending work for that target only', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const calls: string[] = [];
    const queue = (key: string) =>
        scheduleDeferredClick(
            () => calls.push(`open ${key}`),
            340,
            () => calls.push(`prepare ${key}`),
        );
    const cancelA = queue('A');
    const cancelB = queue('B');
    queue('C');
    cancelA();
    t.mock.timers.tick(100);
    cancelB();
    t.mock.timers.tick(300);
    assert.deepEqual(calls, ['prepare B', 'prepare C', 'open C']);
});

test('suppression during the delay prevents speculative work', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const cancel = scheduleDeferredClick(
        () => assert.fail(),
        340,
        () => assert.fail(),
    );
    const release = holdBlockInteractions();
    try {
        t.mock.timers.tick(100);
    } finally {
        release();
        cancel();
    }
});
