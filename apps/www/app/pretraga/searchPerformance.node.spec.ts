import assert from 'node:assert/strict';
import test from 'node:test';
import {
    createSearchPerformanceTracker,
    finishSearchPerformance,
    startSearchPerformance,
} from './searchPerformance.ts';

const pearSearch = { query: 'pear', category: 'plants', page: 1 } as const;
const carrotSearch = { ...pearSearch, query: 'carrot' };

test('only the latest accepted search can finish, once', () => {
    const tracker = createSearchPerformanceTracker();
    tracker.start('query_change', pearSearch, 100);
    tracker.start('query_change', carrotSearch, 200);

    assert.equal(tracker.finish(pearSearch, 250), undefined);
    assert.deepEqual(tracker.finish(carrotSearch, 275), {
        action: 'query_change',
        target: carrotSearch,
        startedAt: 200,
    });
    assert.equal(tracker.finish(carrotSearch, 300), undefined);
});

test('invalid input clears an outstanding search and elapsed attempts expire', () => {
    const tracker = createSearchPerformanceTracker();
    tracker.start('filter', pearSearch, 100);
    tracker.start('query_change', { ...pearSearch, query: 'p' }, 150);
    assert.equal(tracker.finish(pearSearch, 200), undefined);

    tracker.start('filter', pearSearch, 100);
    assert.equal(tracker.finish(pearSearch, 60_101), undefined);
});

test('reports distinct results, empty and error outcomes without the search query', () => {
    const examples = [
        { count: 2, hasError: false, outcome: 'results' },
        { count: 0, hasError: false, outcome: 'empty' },
        { count: 0, hasError: true, outcome: 'error' },
    ];

    for (const { count, hasError, outcome } of examples) {
        startSearchPerformance('filter', pearSearch);
        const event = finishSearchPerformance(pearSearch, hasError, count);
        assert.ok(event);
        const { duration_ms: durationMs, ...properties } = event;
        assert.ok(durationMs >= 0);
        assert.deepEqual(properties, {
            action: 'filter',
            category: 'plants',
            outcome,
            paged: false,
            result_count: count,
        });
    }
});

test('a same-tab pagination stores no query and finishes once in the new document', (t) => {
    const pagedSearch = { ...pearSearch, page: 2 };
    let timeOrigin = 1_000;
    let elapsed = 100;
    t.mock.getter(performance, 'timeOrigin', () => timeOrigin);
    t.mock.method(performance, 'now', () => elapsed);
    startSearchPerformance('pagination', pagedSearch);
    const stored = sessionStorage.getItem('gredice.public-search-navigation');
    assert.ok(stored);
    assert.equal(stored.includes(pearSearch.query), false);
    assert.equal(finishSearchPerformance(pagedSearch, false, 3), undefined);

    timeOrigin = 1_107;
    elapsed = 150;
    assert.deepEqual(finishSearchPerformance(pagedSearch, false, 3), {
        action: 'pagination',
        category: 'plants',
        duration_ms: 157,
        outcome: 'results',
        paged: true,
        result_count: 3,
    });
    assert.equal(finishSearchPerformance(pagedSearch, false, 3), undefined);
});
