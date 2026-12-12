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

test('operators see the detailed plan locally and CI only prints counts', () => {
    const run = (ci) => execFileSync('bash', ['-c', `
        az() { return 0; }
        terraform() {
            case "$2" in
                init|validate) return 0 ;;
                plan) echo "change retention from 30 to 60" ;;
                show) echo '{"resource_changes":[{"mode":"managed","type":"example","change":{"actions":["update"],"after":{"value":"private-json"}}}]}' ;;
                *) return 1 ;;
            esac
        }
        source infra/run.sh azure plan
    `], { encoding: 'utf8', env: { PATH: process.env.PATH, CI: ci } });
    const local = run('');
    const ci = run('true');
    assert.match(local, /change retention from 30 to 60/);
    assert.doesNotMatch(local, /private-json/);
    assert.equal(ci.trim(), 'example  1 tracked, 0 imports, 1 changes');
});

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
