import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const apiRoot = fileURLToPath(new URL('../..', import.meta.url));
const route = '/api/internal/garden/operation-summaries';

export async function startBenchmarkServer() {
    await access(join(apiRoot, '.next', 'BUILD_ID')).catch(() => {
        throw new Error(
            'Build the API with its Go toolchain before using --http.',
        );
    });
    const socket = createServer().listen(0, '127.0.0.1');
    await once(socket, 'listening');
    const address = socket.address();
    assert(address && typeof address !== 'string');
    const { port } = address;
    await new Promise<void>((resolve, reject) => {
        socket.close((error) => (error ? reject(error) : resolve()));
    });

    const origin = `http://127.0.0.1:${port}`;
    const secret = randomBytes(32).toString('hex');
    const server = spawn(
        process.execPath,
        [
            'node_modules/next/dist/bin/next',
            'start',
            '--hostname',
            '127.0.0.1',
            '--port',
            String(port),
        ],
        {
            cwd: apiRoot,
            env: {
                ...process.env,
                GREDICE_GARDEN_OPERATIONS_GO_SECRET: secret,
                GREDICE_GARDEN_OPERATIONS_GO_ORIGIN: origin,
            },
            stdio: 'inherit',
        },
    );
    const closed = once(server, 'close');
    const stop = async () => {
        server.kill();
        await closed;
    };
    try {
        await once(server, 'spawn');
        const deadline = performance.now() + 15_000;
        let response: Response | undefined;
        while (performance.now() < deadline && server.exitCode === null) {
            response = await fetch(new URL(route, origin), {
                method: 'POST',
                signal: AbortSignal.timeout(2000),
            }).catch(() => undefined);
            if (response) break;
            await setTimeout(100);
        }
        assert(response, 'The local Next server did not start.');
        assert.equal(
            response.status,
            401,
            'The native worker must reject requests without its secret.',
        );
        await response.body?.cancel();
        return { origin, secret, stop };
    } catch (error) {
        await stop();
        throw error;
    }
}
