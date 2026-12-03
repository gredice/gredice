import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { authSecurity } from '../docs/security';
import {
    describeRoute,
    generateApiDocument,
    resolver,
    validator,
} from './apiOpenApi';
import { defineApiRoute } from './apiRoute';

test('describes native route parameters, JSON bodies, and authenticated responses', async () => {
    const route = defineApiRoute()(
        '/:accountId/history',
        describeRoute({
            security: authSecurity,
            responses: {
                200: {
                    description: 'History returned',
                    content: {
                        'application/json': {
                            schema: resolver(z.object({ at: z.date() })),
                        },
                    },
                },
            },
        }),
        validator(
            'query',
            z.object({
                format: z.enum(['json', 'csv']).describe('Output type'),
            }),
        ),
        validator('json', z.object({ from: z.coerce.date() })),
        (context) => context.json({ at: new Date() }),
    );
    const document = await generateApiDocument('Accounts API', 'accounts', [
        { method: 'POST', path: route.path, route },
    ]);

    assert.partialDeepStrictEqual(document, {
        openapi: '3.1.0',
        components: {
            securitySchemes: { cookieAuth: { name: 'gredice_session' } },
        },
        paths: {
            '/{accountId}/history': {
                post: {
                    operationId: 'postByAccountIdHistory',
                    security: authSecurity,
                    parameters: [
                        {
                            in: 'query',
                            name: 'format',
                            required: true,
                            description: 'Output type',
                            schema: { type: 'string', enum: ['json', 'csv'] },
                        },
                        {
                            in: 'path',
                            name: 'accountId',
                            required: true,
                            schema: { type: 'string' },
                        },
                    ],
                    requestBody: {
                        required: true,
                        content: {
                            'application/json': {
                                schema: {
                                    properties: {
                                        from: {
                                            type: 'string',
                                            format: 'date-time',
                                        },
                                    },
                                },
                            },
                        },
                    },
                    responses: {
                        200: {
                            content: {
                                'application/json': {
                                    schema: {
                                        properties: {
                                            at: {
                                                type: 'string',
                                                format: 'date-time',
                                            },
                                        },
                                    },
                                },
                            },
                        },
                        400: { description: 'Validation Error' },
                    },
                },
            },
        },
    });
});
