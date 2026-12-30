import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { bustRedisCacheByPrefixes, redisCachedInfo } from '../src/index';

// Redis looks at 10 keys per SCAN unless the command asks for more.
const DEFAULT_SCAN_COUNT = 10;

test('clearing cached reads scans a large cache in a few requests', async (t) => {
    const previousUrl = process.env.PLANTS_SILO_KV_REST_API_URL;
    const previousToken = process.env.PLANTS_SILO_KV_REST_API_TOKEN;
    const storedKeys = new Set([
        ...Array.from(
            { length: 2_400 },
            (_, index) => `entities:formatted:plant:${index}`,
        ),
        'schedule:admin:raisedBeds:v3',
        'schedule:admin:operations:v2',
        'dashboard:admin:overview',
        // Only a leading match counts.
        'entities:schedule:admin',
    ]);
    // A key deleted during a scan must not shift the pages that follow.
    const scanOrder = [...storedKeys];
    let scanRequests = 0;
    let serverError: unknown;

    function runCommand(command: unknown) {
        assert.ok(Array.isArray(command));
        const [name, ...args] = command.map(String);

        if (name?.toLowerCase() === 'scan') {
            scanRequests += 1;
            const countIndex = args.findIndex(
                (arg) => arg.toLowerCase() === 'count',
            );
            const pageSize =
                countIndex === -1
                    ? DEFAULT_SCAN_COUNT
                    : Number(args[countIndex + 1]);
            const start = Number(args[0]);
            const end = start + pageSize;
            return [
                end < scanOrder.length ? String(end) : '0',
                scanOrder
                    .slice(start, end)
                    .filter((key) => storedKeys.has(key)),
            ];
        }
        if (name?.toLowerCase() === 'del') {
            return args.filter((key) => storedKeys.delete(key)).length;
        }

        throw new Error(`Unexpected Redis command in test: ${name}`);
    }

    const server = createServer(async (request, response) => {
        try {
            let rawBody = '';
            for await (const chunk of request) {
                rawBody += chunk;
            }
            const body: unknown = JSON.parse(rawBody);
            assert.ok(Array.isArray(body));
            response.setHeader('content-type', 'application/json');
            response.end(
                JSON.stringify(
                    request.url === '/pipeline'
                        ? body.map((command) => ({
                              result: runCommand(command),
                          }))
                        : { result: runCommand(body) },
                ),
            );
        } catch (error) {
            serverError = error;
            response.statusCode = 500;
            response.end('{}');
        }
    });
    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    assert.ok(address && typeof address === 'object');

    process.env.PLANTS_SILO_KV_REST_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.PLANTS_SILO_KV_REST_API_TOKEN = 'test-token';
    t.after(async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        if (previousUrl === undefined) {
            delete process.env.PLANTS_SILO_KV_REST_API_URL;
        } else {
            process.env.PLANTS_SILO_KV_REST_API_URL = previousUrl;
        }
        if (previousToken === undefined) {
            delete process.env.PLANTS_SILO_KV_REST_API_TOKEN;
        } else {
            process.env.PLANTS_SILO_KV_REST_API_TOKEN = previousToken;
        }
    });

    const deletedKeys = await bustRedisCacheByPrefixes([
        'schedule:',
        'dashboard:admin:',
    ]);

    assert.equal(serverError, undefined);
    assert.deepEqual(deletedKeys.sort(), [
        'dashboard:admin:overview',
        'schedule:admin:operations:v2',
        'schedule:admin:raisedBeds:v3',
    ]);
    assert.equal(storedKeys.size, 2_401);
    assert.ok(storedKeys.has('entities:schedule:admin'));
    assert.equal(scanRequests, 3);

    scanRequests = 0;
    const info = await redisCachedInfo();
    assert.equal(serverError, undefined);
    assert.deepEqual(new Set(info?.keys), storedKeys);
    assert.equal(scanRequests, 3);
});
