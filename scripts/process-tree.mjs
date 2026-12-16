import { spawnSync } from 'node:child_process';

export const shutdownSignals = ['SIGINT', 'SIGTERM', 'SIGQUIT'];

export const supportsProcessGroups = process.platform !== 'win32';

export function shouldDetachChildProcessTree() {
    if (!supportsProcessGroups) {
        return false;
    }

    const detachOverride = process.env.GREDICE_DETACH_CHILD_PROCESS?.trim();
    if (!detachOverride) {
        return true;
    }

    const normalizedOverride = detachOverride.toLowerCase();
    if (['0', 'false', 'no', 'off'].includes(normalizedOverride)) {
        return false;
    }

    if (['1', 'true', 'yes', 'on'].includes(normalizedOverride)) {
        return true;
    }

    throw new Error(
        `Invalid GREDICE_DETACH_CHILD_PROCESS value: ${detachOverride}`,
    );
}

export function childProcessTreeOptions() {
    return shouldDetachChildProcessTree() ? { detached: true } : {};
}

export function signalExitCode(signal, signalNumbers) {
    const signalNumber = signalNumbers?.[signal];
    if (typeof signalNumber === 'number') {
        return 128 + signalNumber;
    }

    return 1;
}

function delay(milliseconds) {
    return new Promise((resolve) => {
        setTimeout(resolve, milliseconds);
    });
}

function isMissingProcessError(error) {
    return error?.code === 'ESRCH';
}

export function processStatesIncludeLiveProcess(processStates) {
    const states = processStates
        .split('\n')
        .map((state) => state.trim())
        .filter(Boolean);

    return states.some((state) => !state.startsWith('Z'));
}

let hasWarnedAboutProcessGroupProbe = false;

function warnAboutProcessGroupProbeFailure(message) {
    if (hasWarnedAboutProcessGroupProbe) {
        return;
    }

    hasWarnedAboutProcessGroupProbe = true;
    console.warn(message);
}

export function signalChildProcessTree(child, signal) {
    if (!child?.pid) {
        return false;
    }

    try {
        if (shouldDetachChildProcessTree()) {
            process.kill(-child.pid, signal);
            return true;
        }

        return child.kill(signal);
    } catch (error) {
        if (isMissingProcessError(error)) {
            return false;
        }

        throw error;
    }
}

function forceKillChildProcessTree(child) {
    if (!child?.pid) {
        return false;
    }

    if (process.platform === 'win32') {
        const result = spawnSync(
            'taskkill',
            ['/pid', String(child.pid), '/t', '/f'],
            { stdio: 'ignore' },
        );
        return result.status === 0;
    }

    return signalChildProcessTree(child, 'SIGKILL');
}

function processGroupHasLiveProcesses(processGroupId) {
    if (!Number.isSafeInteger(processGroupId) || processGroupId <= 0) {
        return false;
    }

    const result = spawnSync(
        'ps',
        ['-o', 'state=', '-g', String(processGroupId)],
        {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
        },
    );

    if (result.error) {
        warnAboutProcessGroupProbeFailure(
            `Unable to inspect process group ${processGroupId}: ${result.error.message}`,
        );
        return true;
    }

    if (result.status !== 0) {
        const errorOutput = result.stderr.trim();
        if (!errorOutput) {
            return false;
        }

        warnAboutProcessGroupProbeFailure(
            `Unable to inspect process group ${processGroupId}: ps exited with status ${result.status}: ${errorOutput}`,
        );
        return true;
    }

    return processStatesIncludeLiveProcess(result.stdout);
}

function isChildProcessTreeRunning(child) {
    if (!child?.pid) {
        return false;
    }

    if (!shouldDetachChildProcessTree()) {
        return child.exitCode === null && child.signalCode === null;
    }

    try {
        process.kill(-child.pid, 0);
    } catch (error) {
        if (isMissingProcessError(error)) {
            return false;
        }

        // macOS can return EPERM for a group exiting after a signal.
        // Let ps distinguish live members from zombies in that case.
        if (error?.code !== 'EPERM') throw error;
    }

    return processGroupHasLiveProcesses(child.pid);
}

export async function waitForChildProcessTreeExit(
    child,
    { timeoutMs = 5000, intervalMs = 100 } = {},
) {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() <= deadline) {
        if (!isChildProcessTreeRunning(child)) {
            return true;
        }

        await delay(intervalMs);
    }

    return !isChildProcessTreeRunning(child);
}

export async function terminateChildProcessTree(
    child,
    {
        signal = 'SIGTERM',
        gracefulTimeoutMs = 8000,
        terminateTimeoutMs = 2000,
    } = {},
) {
    const signaled = signalChildProcessTree(child, signal);
    if (!signaled) {
        return true;
    }

    if (
        await waitForChildProcessTreeExit(child, {
            timeoutMs: gracefulTimeoutMs,
        })
    ) {
        return true;
    }

    if (signal !== 'SIGTERM') {
        signalChildProcessTree(child, 'SIGTERM');
        if (
            await waitForChildProcessTreeExit(child, {
                timeoutMs: terminateTimeoutMs,
            })
        ) {
            return true;
        }
    }

    forceKillChildProcessTree(child);
    return await waitForChildProcessTreeExit(child, { timeoutMs: 1000 });
}
