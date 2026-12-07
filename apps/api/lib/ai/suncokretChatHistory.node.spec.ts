import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import * as ai from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { MiddlewareHandler } from '../http/apiRoute';
import { apiTestApp } from '../http/apiRouteTestUtils';
import type { AuthVariables } from '../http/authValidator';
import * as models from './suncokretModels';

const genericError =
    'Suncokret trenutačno ne može dovršiti radnju. Pokušaj ponovno.';
const timeoutError = 'Provjera podataka trajala je predugo. Pokušaj ponovno.';
const privateError = 'Private upstream diagnostic for test';
const now = new Date('2026-12-04T08:09:44Z');

type StreamChunk =
    Awaited<
        ReturnType<MockLanguageModelV4['doStream']>
    >['stream'] extends ReadableStream<infer Chunk>
        ? Chunk
        : never;

function toolCall(toolCallId: string, toolName: string, input = '{}') {
    return { type: 'tool-call' as const, toolCallId, toolName, input };
}

function reasoning(text: string): StreamChunk[] {
    return [
        { type: 'reasoning-start', id: 'thinking' },
        { type: 'reasoning-delta', id: 'thinking', delta: text },
        { type: 'reasoning-end', id: 'thinking' },
    ];
}

function reply(text: string): StreamChunk[] {
    return [
        { type: 'text-start', id: 'answer' },
        { type: 'text-delta', id: 'answer', delta: text },
        { type: 'text-end', id: 'answer' },
    ];
}

function question(id: string): ai.UIMessage {
    return {
        id,
        role: 'user',
        parts: [{ type: 'text', text: 'Što mogu učiniti?' }],
    };
}

test('Suncokret continues and reopens multi-step chats with redacted tool errors', async (t) => {
    const script: StreamChunk[][] = [];
    const model = new MockLanguageModelV4({
        doStream: async () => {
            const chunks = script.shift();
            assert.ok(chunks, 'Unexpected model step');
            return {
                stream: ai.simulateReadableStream({
                    chunks: [
                        { type: 'stream-start', warnings: [] },
                        ...chunks,
                        {
                            type: 'finish',
                            finishReason: {
                                unified: chunks.some(
                                    (chunk) => chunk.type === 'tool-call',
                                )
                                    ? 'tool-calls'
                                    : 'stop',
                                raw: undefined,
                            },
                            usage: {
                                inputTokens: {
                                    total: 10,
                                    noCache: 10,
                                    cacheRead: 0,
                                    cacheWrite: 0,
                                },
                                outputTokens: {
                                    total: 5,
                                    text: 4,
                                    reasoning: 1,
                                },
                            },
                        },
                    ],
                    initialDelayInMs: null,
                    chunkDelayInMs: null,
                }),
            };
        },
    });
    t.mock.module('ai', { exports: { ...ai, gateway: () => model } });
    t.mock.module(new URL('./suncokretModels.ts', import.meta.url), {
        exports: {
            ...models,
            getSuncokretPricedModel: async () => models.getSuncokretModel(),
        },
    });
    t.mock.module(new URL('./suncokretUsageSettlement.ts', import.meta.url), {
        exports: { scheduleSuncokretUsageSettlement: () => undefined },
    });
    t.mock.module(new URL('../auth/auth.ts', import.meta.url), {
        exports: { createMcpAccessJwt: async () => 'test-mcp-token' },
    });
    const authorize: MiddlewareHandler<{ Variables: AuthVariables }> = async (
        context,
        next,
    ) => {
        context.set('authContext', {
            accountId: 'account',
            userId: 'user',
            user: {
                id: 'user',
                accountIds: ['account'],
                isTemporary: false,
                role: 'user',
            },
        });
        await next();
    };
    t.mock.module(new URL('../http/authValidator.ts', import.meta.url), {
        exports: { authValidator: () => authorize },
    });

    const saved = new Map<
        string,
        ReturnType<typeof storage.normalizeAiChatMessagesForStorage>
    >();
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            ensureAiChatConversation: async () => ({ title: 'Vrt' }),
            getAiChatAccountLimitState: async () => ({
                spendableMicroEur: 10_000,
                tier: 'test',
            }),
            reserveAiChatUsage: async () => ({ ok: true, ledgerId: 'ledger' }),
            releaseAiChatUsageReservation: async () => {},
            replaceAiChatMessages: async ({
                conversationId,
                messages,
            }: Parameters<typeof storage.replaceAiChatMessages>[0]) => {
                saved.set(
                    conversationId,
                    JSON.parse(
                        JSON.stringify(
                            storage.normalizeAiChatMessagesForStorage(messages),
                        ),
                    ),
                );
            },
            getAiChatConversationForUser: async ({
                conversationId,
            }: Parameters<typeof storage.getAiChatConversationForUser>[0]) => ({
                id: conversationId,
                title: 'Vrt',
                createdAt: now,
                messages:
                    saved
                        .get(conversationId)
                        ?.map((message) => ({ ...message, createdAt: now })) ??
                    [],
            }),
        },
    });
    t.mock.method(globalThis, 'fetch', async (url: string) => {
        switch (new URL(url).pathname) {
            case '/api/data/weather/now':
                throw new Error(privateError);
            case '/api/data/weather':
                return Response.json({
                    items: [{ forecast: 'sunny' }],
                    nextCursor: null,
                });
            case '/api/mcp':
                return Response.json(
                    {
                        error: {
                            message: privateError,
                            data: { category: 'timeout' },
                        },
                    },
                    {
                        status: 504,
                        headers: { 'x-correlation-id': 'test-correlation' },
                    },
                );
            default:
                return assert.fail('Unexpected upstream request');
        }
    });

    const warning = t.mock.method(process, 'emitWarning', () => {});
    const { default: routes } = await import(
        '../../app/api/_handlers/aiSuncokretRoutes'
    );
    const api = apiTestApp(routes);
    const transport = new ai.DefaultChatTransport({
        api: 'http://localhost/chat',
        fetch: (input, init) => api.request(new Request(input, init)),
    });

    async function send(chatId: string, messages: ai.UIMessage[]) {
        const stream = await transport.sendMessages({
            chatId,
            messages,
            trigger: 'submit-message',
            messageId: undefined,
            abortSignal: undefined,
        });
        const previous = messages.at(-1);
        let assistant: ai.UIMessage | undefined;
        for await (const snapshot of ai.readUIMessageStream({
            stream,
            message: previous?.role === 'assistant' ? previous : undefined,
            terminateOnError: true,
        })) {
            assistant = snapshot;
        }
        assert.ok(assistant);
        assert.doesNotMatch(
            JSON.stringify(assistant),
            new RegExp(privateError),
        );
        assert.equal(script.length, 0);
        return assistant;
    }

    async function reopen(conversationId: string) {
        const response = await api.request(`/conversations/${conversationId}`);
        assert.equal(response.status, 200);
        const body = await response.text();
        assert.doesNotMatch(body, new RegExp(privateError));
        return ai.validateUIMessages({
            messages: JSON.parse(body).conversation.messages,
        });
    }

    function assertModelError(step: number, callId: string, value: string) {
        const prompt = model.doStreamCalls[step]?.prompt;
        assert.ok(prompt);
        assert.doesNotMatch(JSON.stringify(prompt), new RegExp(privateError));
        const result = prompt
            .flatMap((message) =>
                message.role === 'tool' ? message.content : [],
            )
            .find(
                (part) =>
                    part.type === 'tool-result' && part.toolCallId === callId,
            );
        assert.ok(result?.type === 'tool-result');
        assert.deepEqual(result.output, { type: 'error-text', value });
    }

    const first = question('first-question');
    script.push(
        [
            ...reasoning('Thinking before the tool call'),
            toolCall('broken-weather', 'getCurrentWeather'),
            toolCall('invalid-input', 'getWeatherForecast', '{"days":'),
        ],
        [
            ...reasoning('Try the forecast instead'),
            toolCall('valid-forecast', 'getWeatherForecast'),
        ],
        [
            ...reasoning('The forecast worked'),
            ...reply('Prognoza je dostupna.'),
        ],
    );
    const assistant = await send('weather', [first]);
    assert.deepEqual(
        assistant.parts
            .filter(ai.isToolOutputErrorUIPart)
            .map((part) => part.errorText),
        [genericError, genericError],
    );
    assert.equal(
        assistant.parts.filter((part) => part.type === 'step-start').length,
        3,
    );
    assertModelError(1, 'broken-weather', genericError);
    assertModelError(1, 'invalid-input', genericError);
    assert.deepEqual(
        assistant.parts
            .filter(ai.isToolOutputErrorUIPart)
            .find((part) => part.toolCallId === 'invalid-input')?.input,
        {},
    );

    const second = question('second-question');
    script.push(reply('Možemo nastaviti.'));
    await send('weather', [first, assistant, second]);
    const reopened = await reopen('weather');
    assert.deepEqual(
        reopened[1]?.parts,
        JSON.parse(JSON.stringify(assistant.parts)),
    );
    assert.equal(reopened.length, 4);
    script.push(reply('Nastavljamo iz spremljenog razgovora.'));
    await send('weather', [...reopened, question('third-question')]);
    for (const step of [3, 4]) {
        assertModelError(step, 'broken-weather', genericError);
        assertModelError(step, 'invalid-input', genericError);
        const prompt = JSON.stringify(model.doStreamCalls[step]?.prompt);
        assert.match(prompt, /The forecast worked/);
        assert.match(prompt, /Prognoza je dostupna/);
    }

    script.push([
        toolCall('approval', 'addProductToCart', '{"productId":"123"}'),
    ]);
    const pending = await send('cart', [first]);
    const approved: ai.UIMessage = {
        ...pending,
        parts: pending.parts.map((part) =>
            ai.isToolUIPart(part) && part.state === 'approval-requested'
                ? {
                      ...part,
                      state: 'approval-responded',
                      approval: { ...part.approval, approved: true },
                  }
                : part,
        ),
    };
    script.push([
        ...reasoning('The cart operation timed out'),
        ...reply('Pokušaj ponovno.'),
    ]);
    const cart = await send('cart', [first, approved]);
    assert.equal(
        cart.parts.find(ai.isToolOutputErrorUIPart)?.errorText,
        timeoutError,
    );
    assertModelError(6, 'approval', timeoutError);
    const reopenedCart = await reopen('cart');
    script.push(reply('Možeš pokušati ponovno.'));
    await send('cart', [...reopenedCart, second]);
    assertModelError(7, 'approval', timeoutError);

    const legacy: ai.UIMessage = {
        ...assistant,
        parts: assistant.parts.map((part) => {
            if (ai.isToolOutputErrorUIPart(part)) {
                return { ...part, toolMetadata: {} };
            }
            if (
                part.type === 'reasoning' &&
                part.text === 'The forecast worked'
            ) {
                return { ...part, text: privateError };
            }
            return part;
        }),
    };
    saved.set(
        'legacy',
        storage.normalizeAiChatMessagesForStorage([first, legacy]),
    );
    const reopenedLegacy = await reopen('legacy');
    assert.doesNotMatch(
        JSON.stringify(reopenedLegacy),
        /Try the forecast instead/,
    );
    script.push([
        ...reasoning('Fresh reasoning after repair'),
        ...reply('Stari razgovor se nastavlja.'),
    ]);
    // A client that was already open can still submit the old transcript.
    await send('legacy', [first, legacy, second]);
    assertModelError(8, 'broken-weather', genericError);
    assert.doesNotMatch(
        JSON.stringify(model.doStreamCalls[8]?.prompt),
        /Try the forecast instead/,
    );
    assert.match(
        JSON.stringify(model.doStreamCalls[8]?.prompt),
        /Thinking before the tool call/,
    );
    const repaired = await reopen('legacy');
    assert.ok(
        repaired[1]?.parts.some(
            (part) =>
                part.type === 'text' && part.text === 'Prognoza je dostupna.',
        ),
    );
    script.push(reply('Razgovor je dostupan nakon ponovnog otvaranja.'));
    await send('legacy', [...repaired, question('legacy-third-question')]);
    const repairedPrompt = JSON.stringify(model.doStreamCalls[9]?.prompt);
    assert.match(repairedPrompt, /Fresh reasoning after repair/);
    assert.doesNotMatch(repairedPrompt, /Try the forecast instead/);

    assert.doesNotMatch(
        JSON.stringify(warning.mock.calls.map((call) => call.arguments)),
        /differs from the error text the model received/,
    );
});
