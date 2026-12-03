import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { gardenPatchMoves } from './garden-patch-operations.mjs';

const database = new URL(process.env.POSTGRES_URL);
const authFile = process.env.BENCH_AUTH_FILE;
const url = new URL(process.env.BENCH_PATCH_URL ?? 'http://127.0.0.1:38971');
for (const endpoint of [database, url]) {
    assert(['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname));
}
assert.equal(database.pathname, '/gredice_stack_bench');
assert(authFile, 'Set BENCH_AUTH_FILE to the isolated benchmark credentials');
const gardens = JSON.parse(await readFile(authFile, 'utf8'));
const pool = new pg.Pool({ connectionString: database.href });

async function readCartPositions() {
    const { rows } = await pool.query(`
        SELECT garden_id, position_x, position_y, blocks
        FROM garden_stacks
        WHERE NOT is_deleted AND blocks @> array['cart-' || garden_id]
        ORDER BY garden_id
    `);
    assert.equal(
        rows.length,
        gardens.length,
        'Every garden must have exactly one cart',
    );
    for (const row of rows) {
        assert.equal(row.position_x, 1);
        assert([1, 3].includes(row.position_y));
        assert.deepEqual(row.blocks, [
            `floor-${row.garden_id}-1-${row.position_y}`,
            `cart-${row.garden_id}`,
        ]);
    }
    return Object.fromEntries(
        rows.map((row) => [row.garden_id, row.position_y]),
    );
}

function patch(url, gardenId, operations, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return fetch(new URL(`/api/gardens/${gardenId}/stacks`, url), {
        method: 'PATCH',
        headers,
        body: JSON.stringify(operations),
        signal: AbortSignal.timeout(10_000),
    });
}

async function assertPatch(response, status) {
    const body = await response.text();
    assert.equal(response.status, status, body.slice(0, 500));
    return body;
}

try {
    const { id, token } = gardens[4];
    const initial = (await readCartPositions())[id];
    const target = initial === 1 ? 3 : 1;
    const operations = gardenPatchMoves(id, initial, target, 48);
    await assertPatch(await patch(url, id, operations), 401);
    await assertPatch(await patch(url, id, operations, gardens[0].token), 404);
    assert.equal(
        await assertPatch(await patch(url, id, operations, token), 200),
        'null',
    );
    assert.equal((await readCartPositions())[id], target);

    const invalidOperations = [
        { op: 'move', from: `/1/${target}/1`, path: '/1/2/-' },
        { op: 'move', from: '/1/2/1', path: '/8/8/-' },
        { op: 'test', path: '/8/8/2', value: 'later-test-failure' },
    ];
    const response = await assertPatch(
        await patch(url, id, invalidOperations, token),
        409,
    );
    assert.equal(
        JSON.parse(response).error,
        'Invalid block placement: all spanned cells must be on the same level',
    );
    assert.equal(
        (await readCartPositions())[id],
        target,
        'Rejected patch must leave the cart at the committed position',
    );

    console.error(
        'Passed authenticated sequential writes, ownership and atomic rejection checks.',
    );
    if (!process.argv.includes('--smoke-only')) {
        const script = fileURLToPath(
            new URL('./load-garden-patch.js', import.meta.url),
        );
        for (const moves of [2, 48]) {
            for (const vus of [1, 4]) {
                const starts = await readCartPositions();
                const stdout = await new Promise((resolve, reject) => {
                    const child = spawn('k6', ['run', '--quiet', script], {
                        env: {
                            ...process.env,
                            BENCH_BASE_URL: url.origin,
                            BENCH_PATCH_MOVES: String(moves),
                            BENCH_PATCH_STARTS: JSON.stringify(starts),
                            BENCH_VUS: String(vus),
                        },
                        stdio: ['ignore', 'pipe', 'inherit'],
                    });
                    let output = '';
                    child.stdout.setEncoding('utf8').on('data', (chunk) => {
                        output += chunk;
                    });
                    child.once('error', reject);
                    child.once('close', (code) => {
                        if (code === 0) resolve(output);
                        else
                            reject(
                                new Error(
                                    `k6 failed for ${moves} moves, ${vus} VUs`,
                                ),
                            );
                    });
                });
                const result = JSON.parse(stdout);
                const ends = await readCartPositions();
                const active = [1, 2, 3, 4].slice(0, vus);
                for (const { id } of gardens) {
                    if (!active.includes(id))
                        assert.equal(ends[id], starts[id]);
                }
                const cartsMoved = active.filter(
                    (id) => ends[id] !== starts[id],
                ).length;
                assert.equal(
                    cartsMoved % 2,
                    result.requests % 2,
                    'Read-back matches parity of committed writes',
                );
                console.log(
                    JSON.stringify({
                        validator: 'typescript',
                        moves,
                        vus,
                        ...result,
                    }),
                );
            }
        }
    }
} finally {
    await pool.end();
}
