import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { constants } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import {
    childProcessTreeOptions,
    shutdownSignals,
    signalExitCode,
    terminateChildProcessTree,
} from './process-tree.mjs';

function sharedDirectory() {
    if (
        [process.env.CI, process.env.VERCEL].some(
            (value) => value && !/^(false|0)$/i.test(value),
        )
    )
        return;
    const git = spawnSync(
        'git',
        ['rev-parse', '--path-format=absolute', '--git-common-dir'],
        { encoding: 'utf8' },
    );
    // Source archives have no linked worktrees to coordinate.
    if (git.status !== 0) return;
    const directory = git.stdout.trim();
    if (directory !== process.env.GREDICE_HEAVY_CHECK_DIR) return directory;
}

async function acquire(db) {
    // SQLite's writer reservation is released by the OS even on a crash.
    // Keep the file in place so every waiter locks the same inode.
    const start = Date.now();
    let waiting = false;
    for (;;) {
        try {
            db.exec('BEGIN IMMEDIATE');
            if (waiting) {
                console.error(
                    `Starting check after ${Math.round((Date.now() - start) / 1000)}s.`,
                );
            }
            return;
        } catch (error) {
            if (error.errcode !== 5) throw error; // SQLITE_BUSY
            if (!waiting) {
                console.error(
                    'Waiting for another Gredice heavy check to finish…',
                );
                waiting = true;
            }
            await delay(500);
        }
    }
}

async function run(directory, args) {
    // pnpm can be either a native executable or a JS entry point.
    const pnpm = process.env.npm_execpath || 'pnpm';
    const js = /\.[cm]?js$/.test(pnpm);
    const child = spawn(
        js ? process.execPath : pnpm,
        js ? [pnpm, ...args] : args,
        {
            stdio: 'inherit',
            ...(directory && childProcessTreeOptions()),
            env: directory
                ? { ...process.env, GREDICE_HEAVY_CHECK_DIR: directory }
                : process.env,
        },
    );
    let requested;
    let stopping;
    for (const signal of [...shutdownSignals, 'SIGHUP']) {
        process.on(signal, () => {
            if (requested) return;
            requested = signal;
            if (directory) {
                stopping = terminateChildProcessTree(child, { signal }).catch(
                    (error) => console.error(error.message),
                );
            } else {
                child.kill(signal);
            }
        });
    }
    const [code, signal] = await once(child, 'exit');
    await stopping;
    if (directory && signal && !requested) {
        await terminateChildProcessTree(child);
    }
    const reason = requested ?? signal;
    return reason ? signalExitCode(reason, constants.signals) : code;
}

const args = process.argv.slice(2);
if (!args.length) {
    console.error('Usage: pnpm run heavy <pnpm arguments...>');
    process.exitCode = 1;
} else {
    const directory = sharedDirectory();
    const db = directory
        ? new DatabaseSync(join(directory, 'gredice-heavy-check.sqlite'))
        : undefined;
    try {
        if (db) await acquire(db);
        process.exitCode = await run(directory, args);
    } finally {
        db?.close();
    }
}
