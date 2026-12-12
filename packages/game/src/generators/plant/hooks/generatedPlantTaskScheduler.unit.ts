import assert from 'node:assert/strict';
import test from 'node:test';
import { GeneratedPlantTaskScheduler } from './generatedPlantTaskScheduler';

interface Deferred<Value> {
    promise: Promise<Value>;
    reject: (reason?: unknown) => void;
    resolve: (value: Value | PromiseLike<Value>) => void;
}

function createDeferred<Value>(): Deferred<Value> {
    let reject: Deferred<Value>['reject'] = () => {};
    let resolve: Deferred<Value>['resolve'] = () => {};
    const promise = new Promise<Value>((promiseResolve, promiseReject) => {
        reject = promiseReject;
        resolve = promiseResolve;
    });

    return { promise, reject, resolve };
}

async function flushSchedulerMicrotasks() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

test('runs one atomic task at a time by priority and FIFO order', async () => {
    const executionOrder: string[] = [];
    const deferredByTask = new Map(
        ['background', 'normal', 'focused'].map((task) => [
            task,
            createDeferred<string>(),
        ]),
    );
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => {
        executionOrder.push(task);
        const deferred = deferredByTask.get(task);
        assert.ok(deferred);
        return deferred.promise;
    });

    const background = scheduler.schedule({
        key: 'background',
        priority: 'background',
        task: 'background',
    });
    const normal = scheduler.schedule({
        key: 'normal',
        task: 'normal',
    });
    const focused = scheduler.schedule({
        key: 'focused',
        priority: 'focused',
        task: 'focused',
    });

    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['focused']);
    assert.deepEqual(scheduler.snapshot(), {
        activeSubscriberCount: 3,
        cancelledSubscriberCount: 0,
        completedTaskCount: 0,
        deduplicatedSubscriberCount: 0,
        deliveredSubscriberCount: 0,
        enqueuedTaskCount: 3,
        failedTaskCount: 0,
        focusedPromotionCount: 0,
        focusedQueuedTaskCount: 0,
        inFlightTaskCount: 1,
        inFlightTaskKey: 'focused',
        peakQueuedTaskCount: 3,
        priorityPromotionCount: 0,
        queuedTaskCount: 2,
        queuedTaskRemovalCount: 0,
        staleResultCount: 0,
        startedTaskCount: 1,
        submittedSubscriberCount: 3,
    });

    deferredByTask.get('focused')?.resolve('focused-result');
    assert.equal(await focused, 'focused-result');
    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['focused', 'normal']);

    deferredByTask.get('normal')?.resolve('normal-result');
    assert.equal(await normal, 'normal-result');
    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['focused', 'normal', 'background']);

    deferredByTask.get('background')?.resolve('background-result');
    assert.equal(await background, 'background-result');
    await flushSchedulerMicrotasks();

    const completed = scheduler.snapshot();
    assert.equal(completed.inFlightTaskKey, null);
    assert.equal(completed.queuedTaskCount, 0);
    assert.equal(completed.startedTaskCount, 3);
    assert.equal(completed.completedTaskCount, 3);
    assert.equal(completed.deliveredSubscriberCount, 3);
});

test('deduplicates keyed work and lets one subscriber abort independently', async () => {
    const deferred = createDeferred<string>();
    const abortController = new AbortController();
    const executionPriorities: string[] = [];
    let executionCount = 0;
    const scheduler = new GeneratedPlantTaskScheduler(
        (_task: string, context: { priority: string }): Promise<string> => {
            executionCount += 1;
            executionPriorities.push(context.priority);
            return deferred.promise;
        },
    );

    const cancelled = scheduler.schedule({
        key: 'shared',
        priority: 'normal',
        signal: abortController.signal,
        task: 'first-payload-wins',
    });
    const retained = scheduler.schedule({
        key: 'shared',
        priority: 'focused',
        task: 'deduplicated-payload',
    });

    await flushSchedulerMicrotasks();
    assert.equal(executionCount, 1);
    assert.deepEqual(executionPriorities, ['focused']);

    const cancellation = assert.rejects(cancelled, { name: 'AbortError' });
    abortController.abort();
    await cancellation;

    deferred.resolve('shared-result');
    assert.equal(await retained, 'shared-result');
    await flushSchedulerMicrotasks();

    const snapshot = scheduler.snapshot();
    assert.equal(snapshot.submittedSubscriberCount, 2);
    assert.equal(snapshot.enqueuedTaskCount, 1);
    assert.equal(snapshot.deduplicatedSubscriberCount, 1);
    assert.equal(snapshot.priorityPromotionCount, 1);
    assert.equal(snapshot.focusedPromotionCount, 1);
    assert.equal(snapshot.cancelledSubscriberCount, 1);
    assert.equal(snapshot.deliveredSubscriberCount, 1);
    assert.equal(snapshot.staleResultCount, 0);
});

test('promotes queued focused work ahead of normal work', async () => {
    const executionOrder: string[] = [];
    const deferredByTask = new Map(
        ['blocker', 'normal', 'promoted'].map((task) => [
            task,
            createDeferred<string>(),
        ]),
    );
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => {
        executionOrder.push(task);
        const deferred = deferredByTask.get(task);
        assert.ok(deferred);
        return deferred.promise;
    });

    const blocker = scheduler.schedule({
        key: 'blocker',
        priority: 'focused',
        task: 'blocker',
    });
    await flushSchedulerMicrotasks();

    const normal = scheduler.schedule({
        key: 'normal',
        task: 'normal',
    });
    const promoted = scheduler.schedule({
        key: 'promoted',
        priority: 'background',
        task: 'promoted',
    });
    assert.equal(scheduler.promote('promoted'), true);
    assert.equal(scheduler.promote('promoted'), false);

    deferredByTask.get('blocker')?.resolve('blocker-result');
    assert.equal(await blocker, 'blocker-result');
    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['blocker', 'promoted']);

    deferredByTask.get('promoted')?.resolve('promoted-result');
    assert.equal(await promoted, 'promoted-result');
    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['blocker', 'promoted', 'normal']);

    deferredByTask.get('normal')?.resolve('normal-result');
    assert.equal(await normal, 'normal-result');

    const snapshot = scheduler.snapshot();
    assert.equal(snapshot.priorityPromotionCount, 1);
    assert.equal(snapshot.focusedPromotionCount, 1);
});

test('removes queued tasks after their last subscriber aborts', async () => {
    const blockerDeferred = createDeferred<string>();
    const abortController = new AbortController();
    const executionOrder: string[] = [];
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => {
        executionOrder.push(task);
        if (task === 'blocker') {
            return blockerDeferred.promise;
        }
        return `${task}-result`;
    });

    const blocker = scheduler.schedule({
        key: 'blocker',
        task: 'blocker',
    });
    await flushSchedulerMicrotasks();
    const cancelled = scheduler.schedule({
        key: 'cancelled',
        signal: abortController.signal,
        task: 'cancelled',
    });
    const cancellation = assert.rejects(cancelled, { name: 'AbortError' });
    abortController.abort();
    await cancellation;

    assert.equal(scheduler.snapshot().queuedTaskCount, 0);
    assert.equal(scheduler.snapshot().queuedTaskRemovalCount, 1);

    blockerDeferred.resolve('blocker-result');
    assert.equal(await blocker, 'blocker-result');
    await flushSchedulerMicrotasks();

    assert.deepEqual(executionOrder, ['blocker']);
    assert.equal(scheduler.snapshot().startedTaskCount, 1);
});

test('suppresses stale in-flight results and continues with fresh work', async () => {
    const staleDeferred = createDeferred<string>();
    const freshDeferred = createDeferred<string>();
    const abortController = new AbortController();
    const executionOrder: string[] = [];
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => {
        executionOrder.push(task);
        return task === 'stale' ? staleDeferred.promise : freshDeferred.promise;
    });

    const stale = scheduler.schedule({
        key: 'stale',
        signal: abortController.signal,
        task: 'stale',
    });
    await flushSchedulerMicrotasks();
    const cancellation = assert.rejects(stale, { name: 'AbortError' });
    abortController.abort();
    await cancellation;

    const fresh = scheduler.schedule({
        key: 'fresh',
        priority: 'focused',
        task: 'fresh',
    });
    staleDeferred.resolve('must-not-deliver');
    await flushSchedulerMicrotasks();
    assert.deepEqual(executionOrder, ['stale', 'fresh']);

    freshDeferred.resolve('fresh-result');
    assert.equal(await fresh, 'fresh-result');
    await flushSchedulerMicrotasks();

    const snapshot = scheduler.snapshot();
    assert.equal(snapshot.cancelledSubscriberCount, 1);
    assert.equal(snapshot.staleResultCount, 1);
    assert.equal(snapshot.completedTaskCount, 2);
    assert.equal(snapshot.deliveredSubscriberCount, 1);
    assert.equal(snapshot.inFlightTaskKey, null);
});

test('aborts in-flight execution after its final subscriber cancels', async () => {
    const subscriptionController = new AbortController();
    const executionSignals: AbortSignal[] = [];
    const scheduler = new GeneratedPlantTaskScheduler(
        (_task: string, context) =>
            new Promise<string>((_resolve, reject) => {
                executionSignals.push(context.signal);
                context.signal.addEventListener(
                    'abort',
                    () => reject(context.signal.reason),
                    { once: true },
                );
            }),
    );

    const cancelled = scheduler.schedule({
        key: 'cancel-in-flight',
        signal: subscriptionController.signal,
        task: 'cancel-in-flight',
    });
    await flushSchedulerMicrotasks();
    const [executionSignal] = executionSignals;
    assert.ok(executionSignal);

    const cancellation = assert.rejects(cancelled, { name: 'AbortError' });
    subscriptionController.abort();
    await cancellation;
    await flushSchedulerMicrotasks();

    assert.equal(executionSignal.aborted, true);
    const snapshot = scheduler.snapshot();
    assert.equal(snapshot.inFlightTaskKey, null);
    assert.equal(snapshot.failedTaskCount, 0);
    assert.equal(snapshot.staleResultCount, 1);
});

test('queues a fresh same-key request while an abandoned execution aborts', async () => {
    const subscriptionController = new AbortController();
    let executionCount = 0;
    const scheduler = new GeneratedPlantTaskScheduler(
        (_task: string, context) => {
            executionCount += 1;
            if (executionCount > 1) {
                return Promise.resolve('fresh-result');
            }
            return new Promise<string>((_resolve, reject) => {
                context.signal.addEventListener(
                    'abort',
                    () => reject(context.signal.reason),
                    { once: true },
                );
            });
        },
    );

    const abandoned = scheduler.schedule({
        key: 'shared-key',
        signal: subscriptionController.signal,
        task: 'abandoned',
    });
    await flushSchedulerMicrotasks();
    const cancellation = assert.rejects(abandoned, { name: 'AbortError' });
    subscriptionController.abort();
    const fresh = scheduler.schedule({
        key: 'shared-key',
        task: 'fresh',
    });

    assert.equal(scheduler.snapshot().queuedTaskCount, 1);
    await cancellation;
    await flushSchedulerMicrotasks();
    assert.equal(await fresh, 'fresh-result');
    assert.equal(executionCount, 2);
    assert.equal(scheduler.snapshot().failedTaskCount, 0);
});

test('camera changes can reclaim dispatched work by key without retaining the queue', async () => {
    const first = createDeferred<string>();
    const controller = new AbortController();
    const dispatches: string[] = [];
    const scheduler = new GeneratedPlantTaskScheduler(
        (task: string, { signal }) => {
            dispatches.push(task);
            signal.addEventListener('abort', () => first.reject(signal.reason));
            return task === 'original' ? first.promise : task;
        },
        { keepInFlight: () => true },
    );
    const old = ['original', 'queued'].map((task) =>
        assert.rejects(
            scheduler.schedule({ key: task, task, signal: controller.signal }),
            { name: 'AbortError' },
        ),
    );
    await flushSchedulerMicrotasks();
    controller.abort();
    await Promise.all(old);
    const reclaimed = scheduler.schedule({
        key: 'original',
        task: 'duplicate',
    });
    const normal = scheduler.schedule({ key: 'normal', task: 'normal' });
    const focus = scheduler.schedule({
        key: 'focus',
        task: 'focus',
        priority: 'focused',
    });
    assert.deepEqual(dispatches, ['original']);
    first.resolve('warm');
    assert.equal(await reclaimed, 'warm');
    await Promise.all([normal, focus]);
    assert.deepEqual(dispatches, ['original', 'focus', 'normal']);
    assert.equal(scheduler.snapshot().queuedTaskRemovalCount, 1);
    assert.equal(scheduler.snapshot().deduplicatedSubscriberCount, 1);
    assert.equal(scheduler.snapshot().activeSubscriberCount, 0);
});

test('sends first focus result solo, then bounded groups within a session', async () => {
    const dispatches: string[][] = [];
    const scheduler = new GeneratedPlantTaskScheduler(
        (task: string) => {
            dispatches.push([task]);
            return task;
        },
        {
            batch: {
                sameGroup: (a, b) => a[0] === b[0],
                execute: async (items) => {
                    dispatches.push(items);
                    return items;
                },
            },
        },
    );
    const keys = ['a0', 'a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b0', 'b1', 'b2'];
    const normal = scheduler.schedule({ key: 'b3', task: 'b3' });
    const results = keys.map((key) =>
        scheduler.schedule({ key, priority: 'focused', task: key }),
    );
    assert.deepEqual(await Promise.all(results), keys);
    assert.equal(await normal, 'b3');
    assert.deepEqual(dispatches, [
        ['a0'],
        ['a1', 'a2', 'a3', 'a4'],
        ['a5', 'a6'],
        ['b0'],
        ['b1', 'b2'],
        ['b3'],
    ]);
    assert.equal(scheduler.snapshot().completedTaskCount, 11);
    assert.equal(scheduler.snapshot().startedTaskCount, 11);
});

test('zoom promotions share a bounded message without delaying queued focus or grouping background work', async () => {
    const dispatches: string[][] = [];
    const scheduler = new GeneratedPlantTaskScheduler(
        (task: string) => {
            dispatches.push([task]);
            return task;
        },
        {
            batch: {
                sameGroup: () => true,
                execute: async (items) => {
                    dispatches.push(items);
                    return items;
                },
            },
        },
    );
    const zoom = ['a', 'b', 'c', 'd', 'e'].map((task) =>
        scheduler.schedule({ key: task, task }),
    );
    const focus = scheduler.schedule({
        key: 'focus',
        task: 'focus',
        priority: 'focused',
    });
    const background = ['f', 'g'].map((task) =>
        scheduler.schedule({ key: task, task, priority: 'background' }),
    );
    await Promise.all([...zoom, focus, ...background]);
    assert.deepEqual(dispatches, [
        ['focus'],
        ['a', 'b', 'c', 'd'],
        ['e'],
        ['f'],
        ['g'],
    ]);
});

test('a late focused response discards cancelled members, preserves indices and reports stale work', async () => {
    const response = createDeferred<string[]>();
    const controller = new AbortController();
    let stale = 0;
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => task, {
        keepInFlight: () => true,
        onSettled: () => {
            stale = scheduler.snapshot().staleResultCount;
        },
        batch: {
            sameGroup: () => true,
            execute: () => response.promise,
        },
    });
    const focus = (key: string, signal?: AbortSignal) =>
        scheduler.schedule({ key, task: key, priority: 'focused', signal });
    const initial = focus('initial');
    const cancelled = assert.rejects(focus('leaving', controller.signal), {
        name: 'AbortError',
    });
    const retained = focus('staying');
    await initial;
    await flushSchedulerMicrotasks();
    assert.equal(scheduler.snapshot().inFlightTaskCount, 2);
    controller.abort();
    await cancelled;
    response.resolve(['old', 'current']);
    assert.equal(await retained, 'current');
    assert.equal(stale, 1);
    assert.equal(scheduler.snapshot().inFlightTaskKey, null);
    assert.equal(scheduler.snapshot().failedTaskCount, 0);
});

test('hiding the scene aborts one grouped dispatch when the last subscriber leaves', async () => {
    const controller = new AbortController();
    let visible = true;
    let stops = 0;
    const scheduler = new GeneratedPlantTaskScheduler((task: string) => task, {
        keepInFlight: () => visible,
        batch: {
            sameGroup: () => true,
            execute: (_tasks, signal) =>
                new Promise<string[]>((_resolve, reject) => {
                    signal.addEventListener('abort', () => {
                        stops++;
                        reject(signal.reason);
                    });
                }),
        },
    });
    const initial = scheduler.schedule({
        key: 'first',
        task: 'first',
        priority: 'focused',
    });
    const pending = ['one', 'two'].map((task) =>
        assert.rejects(
            scheduler.schedule({
                key: task,
                task,
                priority: 'focused',
                signal: controller.signal,
            }),
            { name: 'AbortError' },
        ),
    );
    await initial;
    await flushSchedulerMicrotasks();
    visible = false;
    controller.abort();
    await Promise.all(pending);
    assert.equal(stops, 1);
    assert.equal(scheduler.snapshot().staleResultCount, 2);
    assert.equal(scheduler.snapshot().failedTaskCount, 0);
});

test('failed focus group retries each surviving task once and isolates the bad template', async () => {
    const retries: string[] = [];
    const scheduler = new GeneratedPlantTaskScheduler(
        (task: string, { retryAlone }) => {
            if (retryAlone) retries.push(task);
            if (task === 'bad') throw new Error('invalid template');
            return task;
        },
        {
            batch: {
                sameGroup: () => true,
                execute: async () => {
                    throw new Error('worker failed');
                },
            },
        },
    );
    const focus = (key: string) =>
        scheduler.schedule({ key, task: key, priority: 'focused' });
    const first = focus('first');
    const bad = assert.rejects(focus('bad'), /invalid template/);
    const good = focus('good');
    assert.equal(await first, 'first');
    await bad;
    assert.equal(await good, 'good');
    assert.deepEqual(retries, ['bad', 'good']);
    assert.equal(scheduler.snapshot().failedTaskCount, 1);
    assert.equal(scheduler.snapshot().startedTaskCount, 3);
    assert.equal(scheduler.snapshot().completedTaskCount, 2);
});
