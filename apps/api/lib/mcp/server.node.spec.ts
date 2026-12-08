import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import * as storage from '@gredice/storage';
import { NextRequest } from 'next/server';

const accountId = 'fixture-account';
const secondAccountId = 'second-fixture-account';
const userId = 'fixture-user';
const rejectionMessage =
    'Operation is not applicable to the plant in this field';
let role = 'user';
let temporary = false;
let accountIds: string[];
let gardenAccounts: string[];
let raisedBedAccountId = accountId;
let appliesToAllTargets = false;
let linkedOperationNames: string[] = [];
let storageFailure: Error | undefined;
let cartCalls = 0;
let mutations = 0;
let flushes = 0;
const backgroundWork: Promise<unknown>[] = [];
const logRecords: Array<{
    level: string;
    message: string;
    attributes?: Record<string, unknown>;
}> = [];

mock.module('@gredice/storage', {
    exports: {
        ...storage,
        getUser: async () => ({
            id: userId,
            role,
            isTemporary: temporary,
            accounts: accountIds.map((id) => ({ accountId: id })),
        }),
        touchTemporaryUserActivity: async () => undefined,
        getAccountGardensMetadataPage: async (id: string) => {
            gardenAccounts.push(id);
            return [];
        },
        getEntitiesFormatted: async (type: string) =>
            type === 'plant'
                ? [
                      { id: 11, information: { name: 'Rajčica' } },
                      { id: 4, information: { name: 'Brokula' } },
                      { id: 7, information: { name: 'Brokula' } },
                  ]
                : [],
        getEntityRaw: async () => {
            if (storageFailure) throw storageFailure;
            return { state: 'published', entityType: { name: 'operation' } };
        },
        getEntityFormatted: async (id: number) =>
            id === 12
                ? {
                      id,
                      information: { name: 'Fixture operation' },
                      attributes: { application: 'plant', appliesToAllTargets },
                  }
                : {
                      id,
                      information: {
                          plant: {
                              information: {
                                  operations: linkedOperationNames.map(
                                      (name) => ({
                                          information: { name },
                                      }),
                                  ),
                              },
                          },
                      },
                  },
        getGarden: async () => ({ accountId: raisedBedAccountId }),
        getRaisedBed: async () => ({
            id: 34,
            accountId: raisedBedAccountId,
            gardenId: 56,
            status: 'active',
            fields: [{ positionIndex: 0, plantSortId: 78 }],
        }),
        getOrCreateShoppingCart: async () => {
            cartCalls += 1;
            return { id: 90, status: 'active', items: [] };
        },
    },
});

mock.module('../checkout/defaultCartItemCurrency.ts', {
    exports: {
        upsertCartItemWithDefaultCurrency: async () => {
            mutations += 1;
            return { cartItemId: 123 };
        },
    },
});

mock.module('../../app/api/mcp/logger.ts', {
    exports: {
        Logger: class {
            info(message: string, attributes?: Record<string, unknown>) {
                logRecords.push({ level: 'info', message, attributes });
            }
            warn(message: string, attributes?: Record<string, unknown>) {
                logRecords.push({ level: 'warn', message, attributes });
            }
            error(message: string, attributes?: Record<string, unknown>) {
                logRecords.push({ level: 'error', message, attributes });
            }
            async flush() {
                assert.equal(
                    logRecords.at(-1)?.message,
                    'mcp.request.complete',
                );
                flushes += 1;
            }
        },
    },
});

mock.module('@vercel/functions', {
    exports: {
        waitUntil: (promise: Promise<unknown>) => backgroundWork.push(promise),
    },
});

// Use the real JWT verifier and real tool dispatch against isolated storage fixtures.
process.env.GREDICE_JWT_SIGN_SECRET = Buffer.from(
    'mcp-regression-test-secret-only',
).toString('base64');
const {
    createJwt,
    createMcpAccessJwt,
    createMcpReadJwt,
    verifyAccessJwt,
    verifyMcpReadJwt,
} = await import('../auth/auth');
const { GET: readMcpDiscovery } = await import('../../app/api/mcp/route');
const { GET: readProtectedResourceMetadata } = await import(
    '../../app/.well-known/oauth-protected-resource/api/mcp/route'
);
const { handleMcpRequest } = await import('../../app/api/mcp/server');
const { postMcpToken } = await import('../../app/api/_handlers/mcpTokenRoutes');
const token = await createMcpAccessJwt(userId);
const webSession = await createJwt(userId, '15m');

beforeEach(() => {
    role = 'user';
    temporary = false;
    accountIds = [accountId, secondAccountId];
    gardenAccounts = [];
    raisedBedAccountId = accountId;
    appliesToAllTargets = false;
    linkedOperationNames = [];
    storageFailure = undefined;
    cartCalls = 0;
    mutations = 0;
    flushes = 0;
    backgroundWork.length = 0;
    logRecords.length = 0;
});

function requestExternalToken(headers?: HeadersInit, body = '{}') {
    const requestHeaders = new Headers({
        'Content-Type': 'application/json',
        Origin: 'https://www.gredice.com',
        Cookie: `gredice_session=${webSession}; gredice_account=${secondAccountId}`,
    });
    for (const [name, value] of new Headers(headers)) {
        requestHeaders.set(name, value);
    }
    return postMcpToken.request('/tokens', {
        method: 'POST',
        headers: requestHeaders,
        body,
    });
}

function requestExternalTool(
    credential: string,
    name: string,
    headers?: HeadersInit,
) {
    const requestHeaders = new Headers({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${credential}`,
    });
    for (const [name, value] of new Headers(headers)) {
        requestHeaders.set(name, value);
    }
    return handleMcpRequest(
        new NextRequest('https://api.gredice.test/api/mcp', {
            method: 'POST',
            headers: requestHeaders,
            body: JSON.stringify({
                jsonrpc: '2.0',
                id: 'external-call',
                method: 'tools/call',
                params: { name, arguments: {} },
            }),
        }),
    );
}

test('pages directory results in stable order and rejects cursors from other filters', async () => {
    function listPlants(args: Record<string, unknown>) {
        return handleMcpRequest(
            new NextRequest('https://api.gredice.test/api/mcp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    jsonrpc: '2.0',
                    id: 'list-plants',
                    method: 'tools/call',
                    params: { name: 'directories/get-plants', arguments: args },
                }),
            }),
        );
    }

    const first = await listPlants({ limit: 1 });
    assert.equal(first.status, 200);
    const firstPage = (await first.json()).result.structuredContent;
    assert.deepEqual(
        firstPage.items.map((item: { id: string }) => item.id),
        ['4'],
    );
    assert.equal(firstPage.total, 3);
    assert.equal(typeof firstPage.nextCursor, 'string');

    const second = await listPlants({ limit: 2, cursor: firstPage.nextCursor });
    assert.equal(second.status, 200);
    const secondPage = (await second.json()).result.structuredContent;
    assert.deepEqual(
        secondPage.items.map((item: { id: string }) => item.id),
        ['7', '11'],
    );
    assert.equal(secondPage.nextCursor, null);

    const invalid = await listPlants({
        cursor: firstPage.nextCursor,
        category: 'A',
    });
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, -32602);
});

test('issues a non-cacheable MCP-only credential for the signed-in selected account', async () => {
    const response = await requestExternalToken();
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const credential = await response.json();
    assert.equal(credential.scope, 'mcp:read');
    const lifetime = Date.parse(credential.expiresAt) - Date.now();
    assert.ok(lifetime > 14 * 60 * 1000 && lifetime <= 15 * 60 * 1000);
    assert.deepEqual(await verifyMcpReadJwt(credential.token), {
        userId,
        accountId: secondAccountId,
    });
    assert.ok((await verifyAccessJwt(credential.token)).error);
    assert.equal(await verifyMcpReadJwt(token), null);

    const gardens = await requestExternalTool(
        credential.token,
        'gardens/list-gardens',
    );
    assert.equal(gardens.status, 200);
    assert.deepEqual(gardenAccounts, [secondAccountId]);
});

test('requires a valid web session and trusted origin to issue an external credential', async () => {
    assert.equal((await requestExternalToken({ Cookie: '' })).status, 401);
    assert.equal(
        (
            await requestExternalToken({
                Cookie: '',
                Authorization: `Bearer ${webSession}`,
            })
        ).status,
        401,
    );
    assert.equal((await requestExternalToken({ Origin: '' })).status, 403);
    for (const impersonationCookie of [
        'gredice_impersonating=1',
        'gredice_impersonation_refresh=backup',
    ]) {
        assert.equal(
            (
                await requestExternalToken({
                    Cookie: `gredice_session=${webSession}; ${impersonationCookie}`,
                })
            ).status,
            403,
        );
    }
    assert.equal(
        (await requestExternalToken({ Origin: 'https://third-party.example' }))
            .status,
        403,
    );
    assert.equal(
        (await requestExternalToken({ 'Content-Type': 'text/plain' })).status,
        415,
    );
    assert.equal(
        (await requestExternalToken(undefined, '{"scope":"mcp:write"}')).status,
        400,
    );
    assert.equal(
        (
            await requestExternalToken({
                Cookie: `gredice_session=${webSession}; gredice_account=unowned-account`,
            })
        ).status,
        403,
    );
    temporary = true;
    assert.equal((await requestExternalToken()).status, 403);
});

test('external tokens cannot switch accounts, authorize cart tools, or outlive membership', async () => {
    role = 'admin';
    const credential = await createMcpReadJwt(
        userId,
        secondAccountId,
        new Date(Date.now() + 60_000),
    );
    for (const headers of [
        new Headers({ 'x-gredice-account-id': accountId }),
        new Headers({ Cookie: `gredice_account=${accountId}` }),
    ]) {
        const response = await requestExternalTool(
            credential,
            'gardens/list-gardens',
            headers,
        );
        assert.equal(response.status, 403);
    }
    assert.equal(
        (await requestExternalTool(credential, 'commerce/get-cart')).status,
        403,
    );
    assert.equal(
        (
            await requestExternalTool(
                credential,
                'commerce/add-operation-to-cart',
            )
        ).status,
        403,
    );
    accountIds = [accountId];
    assert.equal(
        (await requestExternalTool(credential, 'gardens/list-gardens')).status,
        403,
    );
    assert.deepEqual(gardenAccounts, []);
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
});

test('expired external tokens cannot access a garden', async () => {
    const credential = await createMcpReadJwt(
        userId,
        accountId,
        new Date(Date.now() - 60_000),
    );
    const response = await requestExternalTool(
        credential,
        'gardens/list-gardens',
    );
    assert.equal(response.status, 401);
    assert.match(
        response.headers.get('WWW-Authenticate') ?? '',
        /invalid_token/,
    );
    assert.deepEqual(gardenAccounts, []);
});

function operationRequest({
    authorization = `Bearer ${token}`,
    selectedAccount = accountId,
    args = { operationId: 12, raisedBedId: 34, positionIndex: 0 },
}: {
    authorization?: string;
    selectedAccount?: string;
    args?: Record<string, unknown>;
} = {}) {
    return new NextRequest('https://api.gredice.test/api/mcp', {
        method: 'POST',
        headers: {
            authorization,
            'content-type': 'application/json',
            'x-gredice-account-id': selectedAccount,
            'x-correlation-id': 'fixture-correlation',
        },
        body: JSON.stringify({
            jsonrpc: '2.0',
            id: 'operation-call',
            method: 'tools/call',
            params: {
                name: 'commerce/add-operation-to-cart',
                arguments: args,
            },
        }),
    });
}

test('returns a model-visible tool rejection for an inapplicable plant operation without creating a cart', async () => {
    const response = await handleMcpRequest(operationRequest());
    assert.equal(response.status, 200);
    assert.equal(
        response.headers.get('x-correlation-id'),
        'fixture-correlation',
    );
    assert.deepEqual(await response.json(), {
        jsonrpc: '2.0',
        id: 'operation-call',
        result: {
            isError: true,
            content: [{ type: 'text', text: rejectionMessage }],
        },
    });
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
    assert.equal(
        logRecords.some((record) => record.level === 'error'),
        false,
    );
    const rejection = logRecords.find((record) => record.level === 'warn');
    assert.equal(rejection?.message, 'mcp.request.rejected');
    // A strict allowlist prevents cart arguments, credentials and personal data
    // from entering the new rejection diagnostic.
    assert.deepEqual(rejection?.attributes, {
        correlationId: 'fixture-correlation',
        method: 'tools/call',
        toolName: 'commerce/add-operation-to-cart',
        latencyMs: rejection?.attributes?.latencyMs,
        status: 'rejected',
        errorType: 'operation_not_applicable',
    });
    assert.equal(typeof rejection?.attributes?.latencyMs, 'number');
    assert.equal(flushes, 1);
    assert.equal(backgroundWork.length, 1);
    await Promise.all(backgroundWork);
});

for (const applicability of ['linked', 'universal']) {
    test(`adds an applicable ${applicability} operation to the cart`, async () => {
        if (applicability === 'linked') {
            linkedOperationNames = ['Fixture operation'];
        } else {
            appliesToAllTargets = true;
        }
        const response = await handleMcpRequest(operationRequest());
        const body = await response.json();
        assert.equal(response.status, 200);
        assert.equal(body.result.isError, undefined);
        assert.equal(body.result.structuredContent.cartItemId, 123);
        assert.equal(cartCalls, 2);
        assert.equal(mutations, 1);
        assert.equal(
            logRecords.some((record) => record.level !== 'info'),
            false,
        );
        assert.equal(backgroundWork.length, 1);
    });
}

test('links MCP discovery to real bearer scopes without advertising an OAuth issuer', async () => {
    const origin = 'https://api.gredice.com';
    const discovery = await readMcpDiscovery();
    const { protectedResourceMetadata } = await discovery.json();
    assert.equal(
        protectedResourceMetadata,
        '/.well-known/oauth-protected-resource/api/mcp',
    );
    assert.equal(
        discovery.headers.get('link'),
        `<${protectedResourceMetadata}>; rel="describedby"; type="application/json"`,
    );
    const response = await readProtectedResourceMetadata(
        new NextRequest(new URL(protectedResourceMetadata, origin)),
    );
    assert.equal(response.status, 200);
    const metadata = await response.json();
    assert.equal(metadata.resource, `${origin}/api/mcp`);
    assert.deepEqual(metadata.bearer_methods_supported, ['header']);
    assert.deepEqual(metadata.scopes_supported, [
        'mcp:read',
        'mcp:write',
        'mcp:admin',
    ]);
    assert.equal('authorization_servers' in metadata, false);
});

for (const authorization of ['', 'Bearer invalid-fixture-token']) {
    test(`requires a valid bearer token (${authorization ? 'invalid' : 'missing'})`, async () => {
        const response = await handleMcpRequest(
            operationRequest({ authorization }),
        );
        assert.equal(response.status, 401);
        assert.match(
            response.headers.get('www-authenticate') ?? '',
            /Bearer.*resource_metadata=/,
        );
        assert.equal(cartCalls, 0);
        assert.equal(mutations, 0);
        assert.equal(backgroundWork.length, 1);
    });
}

test('rejects selecting an account outside the authenticated membership', async () => {
    const response = await handleMcpRequest(
        operationRequest({ selectedAccount: 'other-account' }),
    );
    assert.equal(response.status, 403);
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
});

test('requires the mutation scope', async () => {
    role = 'viewer';
    const response = await handleMcpRequest(operationRequest());
    assert.equal(response.status, 403);
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
});

test('keeps ownership validation ahead of operation applicability and cart mutation', async () => {
    raisedBedAccountId = 'other-account';
    const response = await handleMcpRequest(operationRequest());
    assert.equal(response.status, 500);
    assert.equal(
        (await response.json()).error.message,
        'Raised bed not found for authenticated account',
    );
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
    assert.equal(
        logRecords.some((record) => record.message === 'mcp.request.rejected'),
        false,
    );
});

test('keeps schema errors as invalid-params protocol errors', async () => {
    const response = await handleMcpRequest(
        operationRequest({ args: { operationId: -1 } }),
    );
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, -32602);
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
});

test('does not classify an unexpected failure by its message', async () => {
    storageFailure = new Error(rejectionMessage);
    const response = await handleMcpRequest(operationRequest());
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error.data.category, 'tool_failure');
    assert.equal(cartCalls, 0);
    assert.equal(mutations, 0);
    assert.ok(
        logRecords.some((record) => record.message === 'mcp.request.error'),
    );
    assert.equal(backgroundWork.length, 1);
});
