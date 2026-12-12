import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const serverLog = '.next/kestenijada-route-server.log';
// The sample gets its catalogue through the browser. Keep any unexpected
// server-side requests isolated from real accounts and catalogue services.
const server = createServer((req, res) => {
    if (req.url?.startsWith('/api/directories/entities/block'))
        appendFileSync(
            serverLog,
            'Unexpected server-side block directory read\n',
        );
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end('{}');
});
const appOrigin = new URL(
    process.env.GREDICE_KESTENIJADA_TEST_ORIGIN ?? 'http://127.0.0.1:5486',
);
if (
    appOrigin.protocol !== 'http:' ||
    !['localhost', '127.0.0.1'].includes(appOrigin.hostname) ||
    appOrigin.pathname !== '/' ||
    appOrigin.search ||
    appOrigin.hash ||
    appOrigin.username ||
    appOrigin.password
)
    throw new Error('Fixture requires a local HTTP origin');
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const apiAddress = server.address();
if (!apiAddress || typeof apiAddress === 'string')
    throw new Error('Fixture API did not bind');
writeFileSync(serverLog, '');
// Simulate a deployment that still has the old event window configured.
const now = Date.now();
const child = spawn(
    process.execPath,
    [
        'node_modules/next/dist/bin/next',
        'start',
        '-H',
        appOrigin.hostname,
        '-p',
        appOrigin.port || '80',
    ],
    {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
            ...process.env,
            VERCEL_ENV: 'development',
            GREDICE_API_HOST: `http://127.0.0.1:${apiAddress.port}`,
            GREDICE_KESTENIJADA_EVENT_CONFIG: JSON.stringify({
                enabled: true,
                assetsVerified: true,
                startsAt: new Date(now - 3600000).toISOString(),
                endsAt: new Date(now + 3600000).toISOString(),
            }),
        },
    },
);
for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
        appendFileSync(serverLog, chunk);
        process.stderr.write(chunk);
    });
}
for (const signal of ['SIGTERM', 'SIGINT'])
    process.on(signal, () => {
        child.kill(signal);
        server.close();
    });
child.on('exit', (code) => {
    server.close();
    process.exitCode = code ?? 1;
});
