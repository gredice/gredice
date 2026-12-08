import { createHash, randomUUID } from 'node:crypto';
import { getUser } from '@gredice/storage';
import { waitUntil } from '@vercel/functions';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
    mcpReadScope,
    verifyAccessJwt,
    verifyMcpReadJwt,
} from '../../../lib/auth/auth';
import { accountCookieName } from '../../../lib/auth/sessionConfig';
import { InvalidCursorError } from '../../../lib/http/pagination';
import { resolveMcpAccountId } from '../../../lib/mcp/accountSelection';
import {
    mcpProtectedResourcePath,
    mcpPublicDocumentationUrl,
} from '../../../lib/mcp/publicMetadata';
import { McpOperationNotApplicableError } from '../../../lib/mcp/toolErrors';
import {
    getMcpResources,
    getMcpResourceTemplates,
    getMcpToolCatalogEntry,
    getMcpTools,
    type McpExposure,
    type McpToolCatalogEntry,
} from './catalog';
import { executeCommerceTool } from './commerce/tools/call/execute';
import { executeDirectoryTool } from './directories/tools/call/execute';
import { executeGardenTool } from './gardens/tools/call/execute';
import { Logger } from './logger';
import { readMcpResource } from './resources';

const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'] as const;
type SupportedProtocolVersion = (typeof SUPPORTED_PROTOCOL_VERSIONS)[number];
const DEFAULT_PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];
const logger = new Logger('api.mcp.server');
const MAX_MCP_REQUEST_BODY_BYTES = 256 * 1024;
const MCP_TOOL_TIMEOUT_MS = 8_000;
const readResourceParams = z.object({ uri: z.url() });

const MCP_SCOPES = {
    read: mcpReadScope,
    write: 'mcp:write',
    admin: 'mcp:admin',
} as const;

const roleToScopes: Record<string, string[]> = {
    user: [MCP_SCOPES.read, MCP_SCOPES.write],
    admin: [MCP_SCOPES.read, MCP_SCOPES.write, MCP_SCOPES.admin],
};

type RateLimitBucket = { count: number; resetAt: number };
const rateLimitStore = new Map<string, RateLimitBucket>();

class ToolExecutionTimeoutError extends Error {
    constructor() {
        super('Tool execution timed out');
        this.name = 'ToolExecutionTimeoutError';
        Error.captureStackTrace?.(this, ToolExecutionTimeoutError);
    }
}

function checkRateLimit(key: string, limit: number, windowMs: number) {
    const now = Date.now();
    const bucket = rateLimitStore.get(key);
    if (!bucket || bucket.resetAt <= now) {
        rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, remaining: limit - 1, resetAt: now + windowMs };
    }

    if (bucket.count >= limit) {
        return { allowed: false, remaining: 0, resetAt: bucket.resetAt };
    }

    bucket.count += 1;
    return {
        allowed: true,
        remaining: limit - bucket.count,
        resetAt: bucket.resetAt,
    };
}

function executeWithTimeout<T>(
    operation: (signal: AbortSignal) => Promise<T>,
    ms: number,
) {
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    return new Promise<T>((resolve, reject) => {
        timeoutId = setTimeout(() => {
            const error = new ToolExecutionTimeoutError();
            controller.abort(error);
            reject(error);
        }, ms);

        operation(controller.signal).then(resolve, reject);
    }).finally(() => {
        if (timeoutId) {
            clearTimeout(timeoutId);
        }
    });
}

function safeIdentifier(value: string | null | undefined) {
    if (!value) {
        return null;
    }

    return createHash('sha256').update(value).digest('hex').slice(0, 16);
}

function headerListValue(value: string | null, index: 'first' | 'last') {
    const values = value?.split(',').map((item) => item.trim()) ?? [];
    return (index === 'first' ? values[0] : values.at(-1)) || null;
}

function clientAddressForRateLimit(request: NextRequest) {
    // Prefer Vercel's platform-managed client address. Fall back to the closest proxy hop
    // so client-controlled prepended x-forwarded-for values cannot rotate the rate-limit key.
    return (
        headerListValue(
            request.headers.get('x-vercel-forwarded-for'),
            'first',
        ) ??
        headerListValue(request.headers.get('x-forwarded-for'), 'last') ??
        'unknown'
    );
}

function isSupportedProtocolVersion(
    version: string | undefined,
): version is SupportedProtocolVersion {
    return SUPPORTED_PROTOCOL_VERSIONS.some(
        (supportedVersion) => supportedVersion === version,
    );
}

function baseUrlFromRequest(request: NextRequest) {
    return new URL(request.url).origin;
}

function buildChallenge(request: NextRequest, error = 'invalid_token') {
    const metadataUrl = `${baseUrlFromRequest(request)}${mcpProtectedResourcePath}`;
    return `Bearer realm="gredice-mcp", error="${error}", scope="${MCP_SCOPES.read}", resource_metadata="${metadataUrl}"`;
}

function forbiddenResponse(message: string) {
    return NextResponse.json(
        { jsonrpc: '2.0', id: null, error: { code: -32001, message } },
        { status: 403 },
    );
}

function unauthorizedResponse(request: NextRequest) {
    return NextResponse.json(
        {
            jsonrpc: '2.0',
            id: null,
            error: { code: -32000, message: 'Unauthorized' },
        },
        {
            status: 401,
            headers: { 'WWW-Authenticate': buildChallenge(request) },
        },
    );
}

function resolveAllowedOrigins() {
    const parsed = (process.env.MCP_ALLOWED_ORIGINS ?? '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
    return new Set(parsed);
}

function resolveAccountId(request: NextRequest, accountIds: string[]) {
    const selected =
        request.headers.get('x-gredice-account-id') ??
        request.cookies.get(accountCookieName)?.value;
    return resolveMcpAccountId(selected, accountIds);
}

function requiredScopeForExposure(exposure: McpExposure) {
    switch (exposure) {
        case 'public-read':
            return null;
        case 'auth-read':
            return MCP_SCOPES.read;
        case 'auth-mutation':
            return MCP_SCOPES.write;
        case 'admin-internal':
        case 'excluded':
            return MCP_SCOPES.admin;
    }
}

async function executeMcpTool({
    args,
    authContext,
    name,
    signal,
    tool,
}: {
    args: unknown;
    authContext: {
        accountId: string;
        role: string;
        userId: string;
    } | null;
    name: string;
    signal: AbortSignal;
    tool: McpToolCatalogEntry;
}) {
    switch (tool.domain) {
        case 'directories':
            return executeDirectoryTool(name, args, { signal });
        case 'gardens':
            if (!authContext) {
                throw new Error('Garden tools require authentication');
            }
            return executeGardenTool(name, args, authContext);
        case 'commerce':
            return executeCommerceTool(name, args, authContext);
    }
}

function buildMcpToolResult(result: unknown) {
    const structuredContent =
        result !== null && typeof result === 'object' && !Array.isArray(result)
            ? result
            : { value: result };

    return {
        ...structuredContent,
        content: [
            {
                type: 'text',
                text: JSON.stringify(result) ?? 'null',
            },
        ],
        structuredContent,
    };
}

async function authenticateMcpRequest(
    request: NextRequest,
    requiredScope: string,
    domain: McpToolCatalogEntry['domain'],
) {
    const authorizationHeader = request.headers.get('authorization');
    if (!authorizationHeader?.toLowerCase().startsWith('bearer ')) {
        return { ok: false as const, response: unauthorizedResponse(request) };
    }

    const token = authorizationHeader.slice(7).trim();
    if (!token) {
        return { ok: false as const, response: unauthorizedResponse(request) };
    }

    const webUserId = (await verifyAccessJwt(token)).result?.payload.sub;
    const external = webUserId ? null : await verifyMcpReadJwt(token);
    const userId = webUserId ?? external?.userId;
    if (typeof userId !== 'string' || !userId) {
        return { ok: false as const, response: unauthorizedResponse(request) };
    }

    const dbUser = await getUser(userId);
    if (!dbUser) {
        return { ok: false as const, response: unauthorizedResponse(request) };
    }

    const scopes = roleToScopes[dbUser.role] ?? [];
    if (
        !scopes.includes(requiredScope) ||
        (external &&
            (dbUser.isTemporary ||
                requiredScope !== MCP_SCOPES.read ||
                domain !== 'gardens'))
    ) {
        return {
            ok: false as const,
            response: forbiddenResponse('Insufficient scope'),
        };
    }

    const accountIds = dbUser.accounts.map((account) => account.accountId);
    const availableAccounts = external
        ? accountIds.filter((accountId) => accountId === external.accountId)
        : accountIds;
    const accountId = resolveAccountId(request, availableAccounts);
    if (!accountId) {
        return {
            ok: false as const,
            response: forbiddenResponse('No authorized account selected'),
        };
    }

    return {
        ok: true as const,
        userId: dbUser.id,
        role: dbUser.role,
        accountId,
    };
}

function validateOrigin(request: NextRequest) {
    const origin = request.headers.get('origin');
    if (!origin) {
        return null;
    }

    const allowed = resolveAllowedOrigins();
    if (allowed.size === 0 || allowed.has(origin)) {
        return null;
    }

    return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
}

export async function handleMcpRequest(request: NextRequest) {
    const requestStart = performance.now();
    const correlationId =
        request.headers.get('x-correlation-id') ?? randomUUID();
    const clientAddress = clientAddressForRateLimit(request);

    try {
        const originError = validateOrigin(request);
        if (originError) {
            return originError;
        }

        const contentLengthHeader = request.headers.get('content-length');
        if (
            contentLengthHeader &&
            Number(contentLengthHeader) > MAX_MCP_REQUEST_BODY_BYTES
        ) {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id: null,
                    error: {
                        code: -32600,
                        message: 'Request payload too large',
                    },
                },
                { status: 413, headers: { 'x-correlation-id': correlationId } },
            );
        }

        const body = await request.json();
        const bodySize = new TextEncoder().encode(JSON.stringify(body)).length;
        if (bodySize > MAX_MCP_REQUEST_BODY_BYTES) {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id: body?.id ?? null,
                    error: {
                        code: -32600,
                        message: 'Request payload too large',
                    },
                },
                { status: 413, headers: { 'x-correlation-id': correlationId } },
            );
        }

        const method = body?.method as string | undefined;
        const id = body?.id ?? null;
        const toolName = body?.params?.name as string | undefined;

        const rateClass = method === 'tools/call' ? 'tool-call' : 'metadata';
        const rateName = rateClass === 'tool-call' ? toolName : method;
        const rateKey = `${clientAddress}:${rateClass}:${rateName ?? 'unknown'}`;
        const rate = checkRateLimit(
            rateKey,
            method === 'tools/call' ? 60 : 120,
            60_000,
        );
        if (!rate.allowed) {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    error: { code: -32029, message: 'Rate limit exceeded' },
                },
                {
                    status: 429,
                    headers: {
                        'Retry-After': Math.ceil(
                            (rate.resetAt - Date.now()) / 1000,
                        ).toString(),
                        'x-correlation-id': correlationId,
                    },
                },
            );
        }

        if (method === 'initialize') {
            const clientVersion = body?.params?.protocolVersion as
                | string
                | undefined;
            const protocolVersion = isSupportedProtocolVersion(clientVersion)
                ? clientVersion
                : DEFAULT_PROTOCOL_VERSION;

            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        protocolVersion,
                        capabilities: {
                            tools: { listChanged: false },
                            resources: {},
                            prompts: {},
                        },
                        serverInfo: { name: 'gredice-mcp', version: '1.0.0' },
                    },
                },
                {
                    headers: {
                        'MCP-Protocol-Version': protocolVersion,
                        'x-correlation-id': correlationId,
                    },
                },
            );
        }

        if (method === 'notifications/initialized') {
            return new NextResponse(null, {
                status: 202,
                headers: { 'x-correlation-id': correlationId },
            });
        }

        if (method === 'tools/list') {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        tools: getMcpTools(),
                    },
                },
                { headers: { 'x-correlation-id': correlationId } },
            );
        }

        if (method === 'resources/list') {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        resources: await getMcpResources(),
                    },
                },
                { headers: { 'x-correlation-id': correlationId } },
            );
        }

        if (method === 'resources/templates/list') {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    result: {
                        resourceTemplates: getMcpResourceTemplates(),
                    },
                },
                { headers: { 'x-correlation-id': correlationId } },
            );
        }

        if (method === 'resources/read') {
            const params = readResourceParams.safeParse(body?.params);
            const headers = { 'x-correlation-id': correlationId };
            if (!params.success) {
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        error: {
                            code: -32602,
                            message: 'A valid resource URI is required',
                        },
                    },
                    { headers },
                );
            }

            const { uri } = params.data;
            try {
                const result = await readMcpResource(uri);
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        ...(result
                            ? { result }
                            : {
                                  error: {
                                      code: -32002,
                                      message: 'Resource not found',
                                      data: { uri },
                                  },
                              }),
                    },
                    { headers },
                );
            } catch (error) {
                logger.error('mcp.resource.read.error', {
                    correlationId,
                    errorType: error instanceof Error ? error.name : 'unknown',
                });
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        error: {
                            code: -32603,
                            message: 'Could not read the resource',
                        },
                    },
                    { headers },
                );
            }
        }

        if (method === 'prompts/list') {
            return NextResponse.json(
                {
                    jsonrpc: '2.0',
                    id,
                    result: { prompts: [] },
                },
                { headers: { 'x-correlation-id': correlationId } },
            );
        }

        if (method === 'tools/call') {
            const name = body?.params?.name;
            if (typeof name !== 'string') {
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        error: {
                            code: -32602,
                            message: 'Tool name is required',
                        },
                    },
                    {
                        status: 400,
                        headers: { 'x-correlation-id': correlationId },
                    },
                );
            }

            const tool = getMcpToolCatalogEntry(name);
            if (!tool) {
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        error: {
                            code: -32601,
                            message: `Method not found: ${name}`,
                        },
                    },
                    {
                        status: 404,
                        headers: { 'x-correlation-id': correlationId },
                    },
                );
            }

            const requiredScope = requiredScopeForExposure(tool.exposure);
            let authContext: {
                accountId: string;
                role: string;
                userId: string;
            } | null = null;
            if (requiredScope) {
                const auth = await authenticateMcpRequest(
                    request,
                    requiredScope,
                    tool.domain,
                );
                if (!auth.ok) {
                    return auth.response;
                }
                authContext = auth;
            }

            try {
                const result = await executeWithTimeout(
                    (signal) =>
                        executeMcpTool({
                            name,
                            args: body?.params?.arguments ?? {},
                            authContext,
                            signal,
                            tool,
                        }),
                    MCP_TOOL_TIMEOUT_MS,
                );
                logger.info('mcp.request.success', {
                    correlationId,
                    method,
                    toolName: name,
                    latencyMs: Math.round(performance.now() - requestStart),
                    status: 'success',
                    accountIdHash: safeIdentifier(authContext?.accountId),
                    userIdHash: safeIdentifier(authContext?.userId),
                    role: authContext?.role,
                });
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        result: buildMcpToolResult(result),
                    },
                    { headers: { 'x-correlation-id': correlationId } },
                );
            } catch (error) {
                if (error instanceof McpOperationNotApplicableError) {
                    logger.warn('mcp.request.rejected', {
                        correlationId,
                        method,
                        toolName: name,
                        latencyMs: Math.round(performance.now() - requestStart),
                        status: 'rejected',
                        errorType: 'operation_not_applicable',
                    });
                    return NextResponse.json(
                        {
                            jsonrpc: '2.0',
                            id,
                            result: {
                                isError: true,
                                content: [
                                    { type: 'text', text: error.message },
                                ],
                            },
                        },
                        { headers: { 'x-correlation-id': correlationId } },
                    );
                }
                const isInvalidParams =
                    error instanceof z.ZodError ||
                    error instanceof InvalidCursorError;
                const isTimeout = error instanceof ToolExecutionTimeoutError;
                const errorType = isInvalidParams
                    ? 'invalid_params'
                    : isTimeout
                      ? 'timeout'
                      : 'tool_failure';
                logger.error('mcp.request.error', {
                    correlationId,
                    method,
                    toolName: name,
                    latencyMs: Math.round(performance.now() - requestStart),
                    status: 'error',
                    errorType,
                    error:
                        error instanceof Error
                            ? {
                                  name: error.name,
                                  message: error.message.slice(0, 1_000),
                                  stack: error.stack?.slice(0, 4_000),
                              }
                            : String(error),
                });
                return NextResponse.json(
                    {
                        jsonrpc: '2.0',
                        id,
                        error: {
                            code: isInvalidParams ? -32602 : -32603,
                            message:
                                error instanceof InvalidCursorError
                                    ? error.message
                                    : isInvalidParams
                                      ? 'Invalid params'
                                      : isTimeout
                                        ? 'Tool execution timed out'
                                        : error instanceof Error
                                          ? error.message
                                          : 'Tool execution failed',
                            data:
                                error instanceof z.ZodError
                                    ? error.issues
                                    : { category: errorType },
                        },
                    },
                    {
                        status: isInvalidParams ? 400 : isTimeout ? 504 : 500,
                        headers: { 'x-correlation-id': correlationId },
                    },
                );
            }
        }

        return NextResponse.json(
            {
                jsonrpc: '2.0',
                id,
                error: { code: -32601, message: `Method not found: ${method}` },
            },
            { status: 400, headers: { 'x-correlation-id': correlationId } },
        );
    } finally {
        logger.info('mcp.request.complete', {
            correlationId,
            latencyMs: Math.round(performance.now() - requestStart),
            path: '/api/mcp',
            clientIpHash: safeIdentifier(clientAddress),
        });
        // Keep the function alive until logs emitted by the tool have been exported.
        waitUntil(logger.flush());
    }
}

export function getProtectedResourceMetadata(request: NextRequest) {
    const resource = `${baseUrlFromRequest(request)}/api/mcp`;

    return NextResponse.json({
        resource,
        bearer_methods_supported: ['header'],
        resource_documentation: mcpPublicDocumentationUrl,
        scopes_supported: [MCP_SCOPES.read, MCP_SCOPES.write, MCP_SCOPES.admin],
    });
}
