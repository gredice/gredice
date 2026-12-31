import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import {
    createRecordSaveQueue,
    type RecordSaveResult,
} from './recordSaveQueue';

const conflict: RecordSaveResult = { status: 'conflict' };
const unanswered = {
    automatic:
        'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu. Spremanje se ponavlja uz sljedeću izmjenu.',
    manual: 'Nema potvrde da je promjena spremljena. Provjeri internetsku vezu pa pokušaj ponovno.',
};

/** A server that keeps the version and answers when the test says so. */
function testServer() {
    let version = 0;
    let answered = 0;
    const requests: {
        name: string;
        version: string | null;
        answer: (result?: RecordSaveResult) => void;
        fail: (error: Error) => void;
    }[] = [];

    return {
        requests,
        /** Answers the next requests in the order they come. */
        async answer(...answers: (RecordSaveResult | 'saved' | 'lost')[]) {
            for (const answer of answers) {
                await settle();
                const request = requests[answered];
                answered += 1;
                assert.ok(request, 'Nothing was sent.');
                if (answer === 'lost') {
                    request.fail(new TypeError('Failed to fetch'));
                } else {
                    request.answer(answer === 'saved' ? undefined : answer);
                }
            }
            await settle();
        },
        sent: () => requests.map(({ name, version }) => [name, version]),
        send: (name: string) => (sentVersion: string | null) =>
            new Promise<RecordSaveResult>((resolve, reject) => {
                requests.push({
                    name,
                    version: sentVersion,
                    answer: (result) => {
                        if (result) {
                            resolve(result);
                            return;
                        }
                        version += 1;
                        resolve({ status: 'saved', updatedAt: `v${version}` });
                    },
                    fail: reject,
                });
            }),
    };
}

/** Lets every promise that can settle do so. */
function settle() {
    return new Promise((resolve) => setImmediate(resolve));
}

function openRecord() {
    const server = testServer();
    const queue = createRecordSaveQueue({ snapshot: 'A', version: 'v0' });
    return {
        queue,
        server,
        type: (snapshot: string) =>
            queue.save({
                isAutomatic: true,
                send: server.send(snapshot),
                snapshot,
            }),
    };
}

test('a change during a slow save waits and carries the version of that save', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    void type('C');
    await settle();
    assert.deepEqual(
        server.requests.map(({ name, version }) => [name, version]),
        [['B', 'v0']],
    );
    assert.equal(queue.getState().isSaving, true);

    server.requests[0]?.answer();
    await settle();
    assert.deepEqual(
        server.requests.map(({ name, version }) => [name, version]),
        [
            ['B', 'v0'],
            ['C', 'v1'],
        ],
    );
    assert.equal(queue.getState().savedSnapshot, 'B');
    assert.equal(queue.getState().isSaving, true);

    server.requests[1]?.answer();
    await settle();
    assert.deepEqual(queue.getState(), {
        version: 'v2',
        savedSnapshot: 'C',
        sendingSnapshot: null,
        failure: null,
        hasConflict: false,
        isSaving: false,
    });
});

test('text taken back while its save runs is sent after it', async () => {
    const { queue, server, type } = openRecord();
    const contents = () => {
        const { savedSnapshot, sendingSnapshot } = queue.getState();
        return { savedSnapshot, sendingSnapshot };
    };

    void type('B');
    await settle();
    void type('A');
    await settle();
    assert.deepEqual(contents(), { savedSnapshot: 'A', sendingSnapshot: 'B' });

    await server.answer('saved');
    assert.deepEqual(contents(), { savedSnapshot: 'B', sendingSnapshot: 'A' });
    await server.answer('saved');
    assert.deepEqual(contents(), { savedSnapshot: 'A', sendingSnapshot: null });

    // A status change carries no content.
    void queue.save({ send: server.send('publish') });
    await settle();
    assert.equal(queue.getState().isSaving, true);
    assert.deepEqual(contents(), { savedSnapshot: 'A', sendingSnapshot: null });
});

test('text taken back is already stored when its save is refused', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    const takenBack = type('A');
    await server.answer({ status: 'failed', errors: ['Adresa je zauzeta.'] });

    assert.deepEqual(server.sent(), [['B', 'v0']]);
    assert.equal(await takenBack, null);
    assert.equal(queue.getState().sendingSnapshot, null);
});

test('only the newest waiting automatic save is sent', async () => {
    const { server, type } = openRecord();

    void type('B');
    await settle();
    const skipped = type('C');
    void type('D');
    await server.answer('saved');

    assert.deepEqual(server.sent(), [
        ['B', 'v0'],
        ['D', 'v1'],
    ]);
    assert.equal(await skipped, null);
});

test('text taken back while its save waits is not sent', async () => {
    const { queue, server, type } = openRecord();
    const publish = queue.save({ send: server.send('publish') });
    const typed = type('B');
    queue.dropWaiting();
    await server.answer('saved');

    assert.deepEqual(server.sent(), [['publish', 'v0']]);
    assert.equal((await publish)?.status, 'saved');
    assert.equal(await typed, null);

    void type('C');
    await server.answer('saved');
    assert.deepEqual(server.sent().at(-1), ['C', 'v1']);
});

test('a refused save ends as failed until the content is saved', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    server.requests[0]?.answer({
        status: 'failed',
        errors: ['Naslov je obavezan.'],
    });
    await settle();
    assert.deepEqual(queue.getState(), {
        version: 'v0',
        savedSnapshot: 'A',
        sendingSnapshot: null,
        failure: { snapshot: 'B', errors: ['Naslov je obavezan.'] },
        hasConflict: false,
        isSaving: false,
    });

    void type('C');
    await settle();
    assert.equal(server.requests[1]?.version, 'v0');
    server.requests[1]?.answer();
    await settle();
    assert.equal(queue.getState().failure, null);
    assert.equal(queue.getState().savedSnapshot, 'C');
});

test('a save that throws ends as failed and does not block the next one', async () => {
    const { queue, server, type } = openRecord();
    const logged = mock.method(console, 'error', () => {});

    void type('B');
    await settle();
    void type('C');
    server.requests[0]?.fail(new TypeError('Failed to fetch'));
    await settle();
    logged.mock.restore();

    assert.equal(logged.mock.callCount(), 1);
    assert.equal(queue.getState().failure?.snapshot, 'B');
    assert.deepEqual(queue.getState().failure?.errors, [unanswered.automatic]);
    assert.deepEqual(
        [server.requests[1]?.name, server.requests[1]?.version],
        ['C', 'v0'],
    );

    server.requests[1]?.answer();
    await settle();
    assert.equal(queue.getState().isSaving, false);
    assert.equal(queue.getState().failure, null);
});

test('a save without an answer says how to go on', async () => {
    const { queue, server, type } = openRecord();
    const logged = mock.method(console, 'error', () => {});

    const automatic = type('B');
    const published = queue.save({ send: server.send('published') });
    for (const index of [0, 1]) {
        await settle();
        server.requests[index]?.fail(new TypeError('Failed to fetch'));
    }

    assert.deepEqual(await automatic, {
        status: 'failed',
        errors: [unanswered.automatic],
    });
    assert.deepEqual(await published, {
        status: 'failed',
        errors: [unanswered.manual],
    });
    logged.mock.restore();
});

test('nothing is sent after a conflict', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    const waiting = type('C');
    await server.answer(conflict);
    const later = [type('D'), queue.save({ send: server.send('published') })];
    await settle();

    assert.equal(server.requests.length, 1);
    assert.deepEqual(await Promise.all([waiting, ...later]), [
        conflict,
        conflict,
        conflict,
    ]);
    assert.deepEqual(queue.getState(), {
        version: 'v0',
        savedSnapshot: 'A',
        sendingSnapshot: null,
        failure: null,
        hasConflict: true,
        isSaving: false,
    });
});

test('a status change between two automatic saves keeps its place and its version', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    void queue.save({ send: server.send('disabled') });
    void type('C');
    for (const index of [0, 1, 2]) {
        server.requests[index]?.answer();
        await settle();
    }

    assert.deepEqual(
        server.requests.map(({ name, version }) => [name, version]),
        [
            ['B', 'v0'],
            ['disabled', 'v1'],
            ['C', 'v2'],
        ],
    );
    assert.equal(queue.getState().version, 'v3');
    assert.equal(queue.getState().savedSnapshot, 'C');
});

test('a status change leaves a failed content save failed', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    server.requests[0]?.answer({ status: 'failed', errors: ['Greška'] });
    void queue.save({ send: server.send('disabled') });
    await settle();
    server.requests[1]?.answer();
    await settle();

    assert.equal(queue.getState().version, 'v1');
    assert.equal(queue.getState().savedSnapshot, 'A');
    assert.equal(queue.getState().failure?.snapshot, 'B');
});

test('publishing the whole page makes a waiting automatic save unnecessary', async () => {
    const { queue, server, type } = openRecord();

    void queue.save({ send: server.send('published'), snapshot: 'B' });
    await settle();
    const automatic = type('B');
    await server.answer('saved');

    assert.equal(server.requests.length, 1);
    assert.equal(await automatic, null);
    assert.equal(queue.getState().savedSnapshot, 'B');
});

test('a refused publish leaves the automatic save to store the text', async () => {
    const { queue, server, type } = openRecord();

    const published = queue.save({
        send: server.send('published'),
        snapshot: 'B',
    });
    await settle();
    const refusal: RecordSaveResult = {
        status: 'failed',
        errors: ['Stranica nije spremna.'],
    };
    server.requests[0]?.answer(refusal);
    assert.deepEqual(await published, refusal);
    assert.equal(queue.getState().failure, null);

    void type('B');
    await settle();
    server.requests[1]?.answer();
    await settle();
    assert.equal(queue.getState().savedSnapshot, 'B');
});

test('a refreshed page is a conflict only with a version of somebody else', async () => {
    const { queue, server, type } = openRecord();

    queue.receive('v0');
    void type('B');
    await settle();
    server.requests[0]?.answer();
    await settle();
    queue.receive('v1');
    // An older answer can arrive after a newer one.
    queue.receive('v0');
    assert.equal(queue.getState().hasConflict, false);

    queue.receive('of-a-colleague');
    assert.equal(queue.getState().hasConflict, true);
});

test('a version that arrives during a save is judged when the save is done', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await settle();
    queue.receive('v1');
    assert.equal(queue.getState().hasConflict, false);
    server.requests[0]?.answer();
    await settle();
    assert.equal(queue.getState().hasConflict, false);

    void type('C');
    await settle();
    queue.receive('of-a-colleague');
    server.requests[1]?.answer();
    await settle();
    assert.equal(queue.getState().hasConflict, true);
});

test('subscribers hear every change until they leave', async () => {
    const { queue, server, type } = openRecord();
    const seen: boolean[] = [];
    const unsubscribe = queue.subscribe(() => {
        seen.push(queue.getState().isSaving);
    });

    void type('B');
    await settle();
    server.requests[0]?.answer();
    await settle();
    assert.equal(seen.at(0), true);
    assert.equal(seen.at(-1), false);

    unsubscribe();
    const heard = seen.length;
    void type('C');
    await settle();
    assert.equal(seen.length, heard);
});

test('text that is already saved is not sent', async () => {
    const { server, type } = openRecord();

    const unchanged = type('A');
    await settle();

    assert.equal(server.requests.length, 0);
    assert.equal(await unchanged, null);
});

test('a save whose answer got lost is found when the next one conflicts', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    assert.equal(queue.getState().savedSnapshot, null);

    const next = type('C');
    await server.answer(conflict, 'saved', 'saved');
    assert.deepEqual(server.sent(), [
        ['B', 'v0'],
        ['C', 'v0'],
        ['B', 'v0'],
        ['C', 'v1'],
    ]);
    assert.deepEqual(queue.getState(), {
        version: 'v2',
        savedSnapshot: 'C',
        sendingSnapshot: null,
        failure: null,
        hasConflict: false,
        isSaving: false,
    });
    assert.deepEqual(await next, { status: 'saved', updatedAt: 'v2' });
});

test('a save that was not stored is forgotten with the next one that is', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void type('C');
    await server.answer('saved');
    assert.equal(queue.getState().failure, null);

    void type('D');
    await server.answer(conflict);
    assert.equal(queue.getState().hasConflict, true);
    assert.deepEqual(server.sent(), [
        ['B', 'v0'],
        ['C', 'v0'],
        ['D', 'v1'],
    ]);
});

test('after a lost answer the earlier text has to be saved too', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void type('A');
    await server.answer(conflict, 'saved', 'saved');

    assert.deepEqual(server.sent().at(-1), ['A', 'v1']);
    assert.equal(queue.getState().savedSnapshot, 'A');
});

test('a change by somebody else after a lost answer is still a conflict', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    const next = type('C');
    await server.answer(conflict, conflict);
    assert.equal(queue.getState().hasConflict, true);
    const later = type('D');
    await settle();
    assert.deepEqual(server.sent(), [
        ['B', 'v0'],
        ['C', 'v0'],
        ['B', 'v0'],
    ]);
    assert.deepEqual(await Promise.all([next, later]), [conflict, conflict]);
});

test('a status change whose answer got lost is found too', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    const disabled = queue.save({ send: server.send('disabled') });
    await server.answer('lost');
    assert.deepEqual(await disabled, {
        status: 'failed',
        errors: [unanswered.manual],
    });
    assert.equal(queue.getState().savedSnapshot, 'A');

    void type('B');
    await server.answer(conflict, 'saved', 'saved');
    assert.deepEqual(server.sent(), [
        ['disabled', 'v0'],
        ['B', 'v0'],
        ['disabled', 'v0'],
        ['B', 'v1'],
    ]);
    assert.equal(queue.getState().version, 'v2');
    assert.equal(queue.getState().savedSnapshot, 'B');
});

test('a status change that was not stored is never repeated by itself', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void queue.save({ send: server.send('disabled') });
    await server.answer('lost');
    void type('B');
    await server.answer('saved');
    void type('C');
    await server.answer('saved');

    assert.deepEqual(server.sent(), [
        ['disabled', 'v0'],
        ['B', 'v0'],
        ['C', 'v1'],
    ]);
});

test('a publish whose answer got lost is found by the automatic save after it', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void queue.save({ send: server.send('published'), snapshot: 'B' });
    await server.answer('lost');
    const automatic = type('B');
    await server.answer(conflict, 'saved');

    assert.deepEqual(server.sent(), [
        ['published', 'v0'],
        ['B', 'v0'],
        ['published', 'v0'],
    ]);
    assert.equal(queue.getState().version, 'v1');
    assert.equal(queue.getState().savedSnapshot, 'B');
    assert.equal(await automatic, null);
});

for (const [stored, answers, questions] of [
    ['content', ['saved'], ['B']],
    ['status', [conflict, 'saved'], ['B', 'disabled']],
] as const) {
    test(`two lost answers: only the ${stored} was stored`, async (t) => {
        t.mock.method(console, 'error', () => {});
        const { queue, server, type } = openRecord();

        void type('B');
        await server.answer('lost');
        void queue.save({ send: server.send('disabled') });
        await server.answer('lost');
        void type('C');
        await server.answer(conflict, ...answers, 'saved');

        assert.deepEqual(server.sent(), [
            ['B', 'v0'],
            ['disabled', 'v0'],
            ['C', 'v0'],
            ...questions.map((name) => [name, 'v0']),
            ['C', 'v1'],
        ]);
        assert.equal(queue.getState().savedSnapshot, 'C');
        assert.equal(queue.getState().hasConflict, false);
    });
}

test('text after a stored one stays failed when only the status is saved next', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void type('C');
    await server.answer('lost');
    void queue.save({ send: server.send('publish') });
    await server.answer(conflict, 'saved', 'saved');

    assert.deepEqual(server.sent().slice(2), [
        ['publish', 'v0'],
        ['B', 'v0'],
        ['publish', 'v1'],
    ]);
    assert.equal(queue.getState().savedSnapshot, 'B');
    assert.equal(queue.getState().failure?.snapshot, 'C');

    void type('C');
    await server.answer('saved');
    assert.equal(queue.getState().savedSnapshot, 'C');
    assert.equal(queue.getState().failure, null);
});

test('a question without an answer is not a conflict yet', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void queue.save({ send: server.send('disabled') });
    await server.answer('lost');
    const next = type('C');
    await server.answer(conflict, 'lost');
    const failure = { errors: [unanswered.automatic] };
    assert.deepEqual(queue.getState().failure, { snapshot: 'C', ...failure });
    assert.equal(queue.getState().hasConflict, false);
    assert.deepEqual(await next, { status: 'failed', ...failure });

    void type('D');
    await server.answer(conflict, conflict, 'saved', 'saved');
    assert.deepEqual(server.sent().slice(3), [
        ['B', 'v0'],
        ['D', 'v0'],
        ['B', 'v0'],
        ['disabled', 'v0'],
        ['D', 'v1'],
    ]);
    assert.equal(queue.getState().failure, null);
});

test('a server that contradicts itself is not asked forever', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void type('C');
    await server.answer(
        conflict,
        { status: 'saved', updatedAt: 'v0' },
        conflict,
    );

    assert.equal(server.requests.length, 4);
    assert.equal(queue.getState().hasConflict, true);
});

test('an unknown version after a lost answer waits for the next save', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    queue.receive('v1');
    assert.equal(queue.getState().hasConflict, false);

    void type('C');
    await server.answer(conflict, 'saved', 'saved');
    assert.equal(queue.getState().hasConflict, false);
    queue.receive('of-a-colleague');
    assert.equal(queue.getState().hasConflict, true);
});

test('a save refused with a reason is not asked about', async () => {
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer({ status: 'failed', errors: ['Naslov je obavezan.'] });
    assert.equal(queue.getState().savedSnapshot, 'A');
    void type('C');
    await server.answer(conflict);

    assert.equal(queue.getState().hasConflict, true);
    assert.equal(server.requests.length, 2);
});

test('a save that changed nothing leaves a lost answer open', async (t) => {
    t.mock.method(console, 'error', () => {});
    const { queue, server, type } = openRecord();

    void type('B');
    await server.answer('lost');
    void type('A');
    await server.answer({ status: 'saved', updatedAt: 'v0' });
    // Only now does the server get to B.
    void type('C');
    await server.answer(conflict, 'saved', 'saved');

    assert.deepEqual(server.sent().slice(2), [
        ['C', 'v0'],
        ['B', 'v0'],
        ['C', 'v1'],
    ]);
    assert.equal(queue.getState().hasConflict, false);
});
