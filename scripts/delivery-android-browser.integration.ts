import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import authRoutes from '../apps/api/app/api/_handlers/authRoutes';
import mobileRoutes from '../apps/api/app/api/_handlers/deliveryMobileRoutes';
import { apiTestApp } from '../apps/api/lib/http/apiRouteTestUtils';
import {
    accounts,
    createUserPasswordLogin,
    deliveryNativePkceChallenge,
    getUserWithLogins,
    storage,
    updateLoginData,
} from '../packages/storage/src/index';
import { assertDisposableStorageTestDatabase } from '../packages/storage/tests/testDatabaseGuard';
import { seedReviewer } from './delivery-android-fixture';
import { checkReviewerSnapshot } from './delivery-play-reviewer.mjs';

const client = 'gredice-delivery-android';
const redirect = 'https://dostava.gredice.com/android/auth/callback';
const app = apiTestApp(mobileRoutes);
const requireDelivery = createRequire(
    new URL('../apps/delivery/package.json', import.meta.url),
);
const { chromium } = requireDelivery('@playwright/test');
test('local Next driver and browser consent', { timeout: 110000 }, async () => {
    assertDisposableStorageTestDatabase();
    assert.equal(process.env.TEST_ENV, '1');
    assert.ok(
        !process.env.NEXT_PUBLIC_POSTHOG_KEY && !process.env.POSTHOG_API_KEY,
    );
    const { userId, runId, ids, addRequest } = await seedReviewer(true);
    const otherAccountId = randomUUID();
    await storage().insert(accounts).values({ id: otherAccountId });
    await addRequest(otherAccountId, 3, 'SYNTHETIC_UNRELATED');
    const email = userId + '@example.test';
    const pass = randomBytes(36).toString('base64url');
    await createUserPasswordLogin(userId, email, pass);
    const login = (await getUserWithLogins(email))?.usersLogins[0];
    assert.ok(login);
    await updateLoginData(login.id, {
        ...JSON.parse(login.loginData),
        isVerified: true,
    });
    // No external requests. Serve just the real password handler over loopback.
    const loginApp = apiTestApp(authRoutes);
    const srv = createServer(async (req, res) => {
        try {
            if (req.url === '/api/auth/last-login')
                return res.end(JSON.stringify({ provider: null }));
            if (req.url !== '/api/auth/login' || req.method !== 'POST') {
                res.writeHead(404);
                res.end();
                return;
            }
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const reply = await loginApp.request('/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: Buffer.concat(chunks).toString(),
            });
            res.writeHead(reply.status, { 'Content-Type': 'application/json' });
            res.end(await reply.text());
        } catch {
            res.writeHead(500);
            res.end();
        }
    });
    srv.listen(0, '127.0.0.1');
    await once(srv, 'listening');
    const listener = srv.address();
    assert.ok(listener && typeof listener !== 'string');
    const child = spawn(
        process.execPath,
        [
            requireDelivery.resolve('next/dist/bin/next'),
            'start',
            '-H',
            '127.0.0.1',
            '-p',
            '0',
        ],
        {
            cwd: fileURLToPath(new URL('../apps/delivery/', import.meta.url)),
            env: {
                ...process.env,
                NODE_ENV: 'production',
                COOKIE_DOMAIN: '',
                NEXT_TELEMETRY_DISABLED: '1',
                GREDICE_SECURE_AUTH_COOKIES: 'false',
                GREDICE_API_HOST: 'http://127.0.0.1:' + listener.port,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
        },
    );
    let web = '';
    child.stdout.on('data', (chunk) => {
        const match = /http:\/\/127\.0\.0\.1:\d+/.exec(chunk.toString());
        if (match) web = match[0];
    });
    child.stderr.resume();
    let browser;
    let step = 'server';
    try {
        for (let i = 0; i < 100; i++) {
            if (child.exitCode !== null) throw new Error('server exited');
            if (web && (await fetch(web + '/robots.txt').catch(() => null))?.ok)
                break;
            await wait(250);
        }
        assert.ok(web);
        browser = await chromium.launch();
        const context = await browser.newContext({
            viewport: { width: 390, height: 844 },
            serviceWorkers: 'block',
        });
        let callback;
        await context.route('**/*', async (r) => {
            const url = new URL(r.request().url());
            if (url.origin === web) return r.continue();
            if (url.origin + url.pathname === redirect) {
                callback = url;
                return r.fulfill({
                    status: 200,
                    body: 'Authorization redirected',
                });
            }
            return r.abort();
        });
        const page = await context.newPage();
        page.setDefaultTimeout(9000);
        const verifier = randomBytes(64).toString('base64url');
        const state = randomBytes(32).toString('base64url');
        const query = new URLSearchParams({
            client_id: client,
            redirect_uri: redirect,
            code_challenge: deliveryNativePkceChallenge(verifier),
            code_challenge_method: 'S256',
            state,
        });
        step = 'sign in';
        await page.goto(web + '/prijava/android?' + query);
        await page.getByRole('button', { name: 'Email prijava' }).click();
        await page.getByLabel('Email').fill(email);
        await page.getByLabel('Zaporka').fill(pass);
        await page.getByRole('button', { name: 'Prijavi se' }).click();
        step = 'consent';
        await page.getByRole('button', { name: 'Poveži aplikaciju' }).click();
        step = 'callback';
        await page.getByText('Authorization redirected').waitFor();
        assert.ok(callback && callback.searchParams.get('state') === state);
        assert.ok(callback.searchParams.size === 2);
        step = 'exchange';
        const exchange = await app.request('/auth/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                client_id: client,
                code: callback.searchParams.get('code'),
                grant_type: 'authorization_code',
                redirect_uri: redirect,
                code_verifier: verifier,
            }),
        });
        assert.equal(exchange.status, 200);
        const native = await exchange.json();
        const response = await app.request('/active-route', {
            headers: { authorization: 'Bearer ' + native.access_token },
        });
        assert.equal(response.status, 200);
        const projection = await response.json();
        step = 'phone';
        await page.goto(web);
        await page.getByText('Park Maksimir').waitFor();
        assert.ok(!(await page.content()).includes('SYNTHETIC_UNRELATED'));
        assert.ok(!(await page.content()).includes('MUST_NEVER_PROJECT'));
        const phoneStops = await page
            .getByRole('listitem')
            .evaluateAll((items) =>
                items.map((item) => ({
                    sequence: Number(
                        item.innerText.match(/Dostava (\d+)/)?.[1],
                    ),
                    address: item.querySelector('h5')?.textContent,
                    minutes: Number(
                        item.innerText.match(/(\d+) min vožnje/)?.[1],
                    ),
                })),
            );
        assert.equal(await page.getByRole('button').count(), 1);
        step = 'operational checks';
        const routes = [
            ['GET', '/api/map/' + runId],
            ['POST', '/api/driver/runs'],
            ['POST', '/api/driver/runs/preflight'],
            ['POST', '/api/driver/runs/' + runId + '/location'],
            ['POST', '/api/driver/runs/' + runId + '/exceptions'],
            ['POST', '/api/driver/runs/' + runId + '/pickups/1/mutations'],
            ...['arrive', 'deliver', 'retry', 'handoff/mutations'].map((x) => [
                'POST',
                '/api/driver/runs/' + runId + '/stops/' + ids[0] + '/' + x,
            ]),
            [
                'GET',
                '/api/driver/runs/' +
                    runId +
                    '/stops/' +
                    ids[0] +
                    '/handoff/mutations',
            ],
        ];
        for (const [method, path] of routes) {
            const r = await context.request.fetch(web + path, {
                method,
                failOnStatusCode: false,
            });
            assert.equal(r.status(), 403);
        }
        const dashboard = await context.request.get(web + '/api/dashboard');
        assert.equal(
            checkReviewerSnapshot({
                dashboardStatus: dashboard.status(),
                phoneStops,
                projection,
            }),
            'SNAPSHOT_MATCH',
        );
        const cookie = (await context.cookies()).find(
            (c) => c.name === 'gredice_session',
        );
        assert.ok(cookie);
        const denied = await fetch(web + '/api/dashboard', {
            headers: { authorization: 'Bearer ' + cookie.value },
        });
        assert.equal(denied.status, 403);
        step = 'logout';
        await page.getByTitle('Odjavi se').click();
        await page.getByRole('button', { name: 'Email prijava' }).waitFor();
        assert.ok(
            !(await context.cookies()).some(
                (c) => c.name === 'gredice_session',
            ),
        );
        assert.equal(
            (await context.request.get(web + '/api/dashboard')).status(),
            401,
        );
    } catch {
        // Playwright errors can include the grant, page contents or a password.
        throw new Error('Restricted driver check failed at ' + step);
    } finally {
        if (browser) await browser.close();
        child.kill('SIGTERM');
        srv.closeAllConnections();
        srv.close();
    }
});
