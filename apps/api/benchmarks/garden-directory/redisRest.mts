import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createConnection } from 'node:net';

// Small Upstash REST adapter for a disposable loopback Redis instance. Each
// runtime exercises its real HTTP client, envelope codec, and expiration.
export async function startRedisRest(port: number) {
    const redis = createConnection(port, '127.0.0.1');
    await once(redis, 'connect');
    let response = Buffer.alloc(0);
    const pending: Array<(value: string | number | null) => void> = [];
    redis.on('data', (data) => {
        response = Buffer.concat([response, data]);
        for (
            let headerEnd = response.indexOf('\r\n');
            headerEnd >= 0;
            headerEnd = response.indexOf('\r\n')
        ) {
            const header = response.toString('utf8', 0, headerEnd);
            const start = headerEnd + 2;
            let end = start;
            let value: string | number | null;
            if (header[0] === '$') {
                const length = Number(header.slice(1));
                if (length === -1) value = null;
                else {
                    end += length + 2;
                    if (response.length < end) break;
                    value = response.toString('utf8', start, end - 2);
                }
            } else if (header[0] === '+') value = header.slice(1);
            else if (header[0] === ':') value = Number(header.slice(1));
            else throw new Error(`Unexpected Redis response ${header}`);
            const resolve = pending.shift();
            assert(resolve);
            resolve(value);
            response = response.subarray(end);
        }
    });

    function command(words: (string | number)[]) {
        return new Promise<string | number | null>((resolve) => {
            pending.push(resolve);
            redis.write(
                `*${words.length}\r\n${words
                    .map((word) => {
                        const value = String(word);
                        return `$${Buffer.byteLength(value)}\r\n${value}\r\n`;
                    })
                    .join('')}`,
            );
        });
    }

    const server = createServer(async (req, res) => {
        try {
            const body = await new Response(req).json();
            async function run(words: (string | number)[]) {
                assert(
                    ['GET', 'SET', 'DEL'].includes(
                        String(words[0]).toUpperCase(),
                    ),
                );
                const value = await command(words);
                return {
                    result:
                        typeof value === 'string' &&
                        req.headers['upstash-encoding'] === 'base64'
                            ? Buffer.from(value).toString('base64')
                            : value,
                };
            }
            const encoded = Array.isArray(body[0])
                ? await Promise.all(body.map(run))
                : await run(body);
            res.writeHead(200, { 'Content-Type': 'application/json' }).end(
                JSON.stringify(encoded),
            );
        } catch {
            res.writeHead(400).end(
                JSON.stringify({ error: 'Unexpected benchmark cache request' }),
            );
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    assert(address && typeof address !== 'string');
    return {
        url: `http://127.0.0.1:${address.port}`,
        command,
        close() {
            server.closeAllConnections();
            server.close();
            redis.end();
        },
    };
}
