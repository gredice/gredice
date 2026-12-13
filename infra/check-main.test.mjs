import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';

test('plans and Redis checks can follow a moving main only with unchanged inputs', (t) => {
    const root = mkdtempSync(join(tmpdir(), 'infra-main-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const remote = join(root, 'remote');
    const checkout = join(root, 'checkout');
    mkdirSync(remote);
    const git = (...args) =>
        execFileSync('git', args, { cwd: remote, encoding: 'utf8' }).trim();
    git('init', '-q', '-b', 'main');
    git('config', 'uploadpack.allowFilter', 'true');
    function commit(path) {
        const file = join(remote, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, path);
        git('add', '-A');
        git('-c', 'user.name=Test', '-c', 'user.email=test@example.com',
            '-c', 'commit.gpgSign=false', 'commit', '-qm', path);
        return file;
    }

    const lockfile = commit('infra/posthog/.terraform.lock.hcl');
    const sha = git('rev-parse', 'HEAD');
    git('clone', '-q', '--depth=1', pathToFileURL(remote).href, checkout);
    function check(expected, stack = 'posthog', operation = 'plan', env = {}) {
        const result = spawnSync('bash', [resolve('infra/check-main.sh'), stack, operation], {
            cwd: checkout,
            encoding: 'utf8',
            env: { PATH: process.env.PATH, GITHUB_REF: 'refs/heads/main', GITHUB_SHA: sha, ...env },
        });
        assert.equal(result.status, expected, result.stderr);
    }

    check(0);
    check(0, 'vercel', 'apply');
    check(1, 'posthog', 'plan', { GITHUB_REF: 'refs/heads/other' });
    check(1, 'posthog', 'plan', { GITHUB_SHA: 'wrong-checkout' });
    commit('apps/garden/app.ts');
    commit('infra/README.md');
    commit('infra/azure/status-alert/main.tf');
    check(0);
    check(1, 'azure');
    check(1, 'vercel', 'apply');
    check(1, 'azure', 'drift');
    check(0, 'vercel', 'drift');
    commit('infra/redis-drift.mjs');
    check(1, 'vercel', 'drift');
    check(0);
    check(1, 'vercel');

    for (const path of [
        '.github/workflows/infra.yml',
        'infra/check-main.sh',
        'infra/run.sh',
        'infra/validate.sh',
        'infra/plan-policy.jq',
        'infra/posthog/main.tf',
    ]) {
        const file = commit(path);
        check(1);
        rmSync(file);
    }
    rmSync(lockfile);
    commit('apps/www/index.ts');
    check(1);
    assert.equal(git('-C', checkout, 'rev-parse', 'HEAD'), sha);
    rmSync(remote, { recursive: true });
    check(128);
});
