import {
    createFeedback,
    getFeedbacksPage,
    updateFeedback,
} from '@gredice/storage';
import { z } from 'zod';
import { authSecurity } from '../../../lib/docs/security';
import {
    describeRoute,
    validator as zValidator,
} from '../../../lib/http/apiOpenApi';
import { defineApiRoute } from '../../../lib/http/apiRoute';
import {
    type AuthVariables,
    authValidator,
} from '../../../lib/http/authValidator';
import {
    paginationQuery,
    paginationResponse,
} from '../../../lib/http/pagination';
import { getPostHogClient } from '../../../lib/posthog-server';

const route = defineApiRoute<{ Variables: AuthVariables }>();

const feedbackUpdateSchema = z
    .object({
        score: z.string().nullable().optional(),
        comment: z.string().nullable().optional(),
    })
    .strict()
    .refine(
        (feedback) =>
            Object.hasOwn(feedback, 'score') ||
            Object.hasOwn(feedback, 'comment'),
        { message: 'At least one feedback field is required' },
    );

const app = {
    getRoot: route(
        '/',
        describeRoute({
            description: 'List feedback for administrators, newest first.',
            security: authSecurity,
            responses: paginationResponse({
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    topic: { type: 'string' },
                    createdAt: { type: 'string', format: 'date-time' },
                },
            }),
        }),
        authValidator(['admin']),
        zValidator('query', z.object(paginationQuery())),
        async (context) =>
            context.json(await getFeedbacksPage(context.req.valid('query'))),
    ),
    postRoot: route(
        '/',
        describeRoute({
            description: 'Create a new feedback',
        }),
        zValidator(
            'json',
            z.object({
                topic: z.string().nonempty(),
                data: z.unknown().nullable().optional(),
                score: z.string().nullable().optional(),
                comment: z.string().nullable().optional(),
            }),
        ),
        async (context) => {
            const feedback = context.req.valid('json');
            const id = await createFeedback(feedback);
            (await getPostHogClient()).capture({
                distinctId: 'anonymous',
                event: 'feedback_submitted',
                properties: {
                    topic: feedback.topic,
                    score: feedback.score ?? undefined,
                },
            });
            return context.json({ id });
        },
    ),
    patchByFeedbackId: route(
        '/:feedbackId',
        describeRoute({
            description: 'Update an existing feedback rating or comment',
        }),
        zValidator(
            'param',
            z.object({
                feedbackId: z.string().uuid(),
            }),
        ),
        zValidator('json', feedbackUpdateSchema),
        async (context) => {
            const { feedbackId } = context.req.valid('param');
            const feedback = context.req.valid('json');
            const updatedFeedback = await updateFeedback(feedbackId, feedback);

            if (!updatedFeedback) {
                return context.json({ error: 'Feedback not found' }, 404);
            }

            if (Object.hasOwn(feedback, 'score')) {
                (await getPostHogClient()).capture({
                    distinctId: 'anonymous',
                    event: 'feedback_updated',
                    properties: {
                        topic: updatedFeedback.topic,
                        score: updatedFeedback.score ?? undefined,
                    },
                });
            }

            return context.json({ id: updatedFeedback.id });
        },
    ),
};

export default app;
