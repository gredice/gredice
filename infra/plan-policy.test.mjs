import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

function allowed(operation, changes, extra = {}) {
    const plan = {
        complete: true,
        errored: false,
        resource_changes: changes.map((change) => ({ mode: 'managed', change })),
        ...extra,
    };
    return execFileSync(
        'jq',
        ['--arg', 'operation', operation, '-f', 'infra/plan-policy.jq'],
        { input: JSON.stringify(plan), encoding: 'utf8' },
    ).trim() === 'true';
}

const adoption = { importing: { id: 'existing' }, actions: ['no-op'] };
const tracked = { actions: ['no-op'] };

test('only an import can adopt resources and existing state can coexist', () => {
    assert.ok(allowed('import', [adoption, tracked]));
    assert.ok(!allowed('import', [tracked]));
    assert.ok(!allowed('apply', [adoption]));
    assert.ok(allowed('apply', [tracked, { actions: ['create'] }, { actions: ['update'] }]));
});

test('refuse changes during import, and deletes, replacement or removal in both paths', () => {
    for (const actions of [['create'], ['update'], ['delete'], ['forget'], ['delete', 'create'], ['create', 'delete']]) {
        assert.ok(!allowed('import', [adoption, { actions }]));
        if (actions.length > 1 || !['create', 'update'].includes(actions[0])) {
            assert.ok(!allowed('apply', [tracked, { actions }]));
        }
    }
});

test('refuse errors, incomplete plans, deferred changes and provider actions', () => {
    for (const extra of [{ errored: true }, { complete: false }, { deferred_changes: [{}] }, { action_invocations: [{}] }]) {
        assert.ok(!allowed('import', [adoption], extra));
        assert.ok(!allowed('apply', [tracked], extra));
    }
});
