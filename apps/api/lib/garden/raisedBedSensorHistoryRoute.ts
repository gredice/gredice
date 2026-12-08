import { createHash } from 'node:crypto';
import { getRaisedBedScope, getRaisedBedSensors } from '@gredice/storage';
import { z } from 'zod';
import { authSecurity } from '../docs/security';
import { describeRoute, validator as zValidator } from '../http/apiOpenApi';
import { defineApiRoute, type MiddlewareHandler } from '../http/apiRoute';
import { type AuthVariables, authValidator } from '../http/authValidator';
import {
    cursorCodec,
    cursorPage,
    paginationQuery,
    paginationResponse,
} from '../http/pagination';
import { readRaisedBedSensorHistory } from './readRaisedBedSensorHistory';

const sensorHistoryKeySchema = z.object({
    time: z.number().int().nullable(),
    fraction: z.string().regex(/^\d*$/),
    digest: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    occurrence: z.number().int().nonnegative(),
});

type SensorHistoryKey = z.infer<typeof sensorHistoryKeySchema>;

function compareSensorHistoryKeys(a: SensorHistoryKey, b: SensorHistoryKey) {
    return (
        (a.time ?? Number.MAX_SAFE_INTEGER) -
            (b.time ?? Number.MAX_SAFE_INTEGER) ||
        compareText(a.fraction, b.fraction) ||
        compareText(a.digest, b.digest) ||
        a.occurrence - b.occurrence
    );
}

function compareText(a: string, b: string) {
    return a === b ? 0 : a < b ? -1 : 1;
}

export function raisedBedSensorHistoryRoute(
    dependencies: {
        auth: (
            roles: string[],
        ) => MiddlewareHandler<{ Variables: AuthVariables }>;
        getRaisedBed: (
            id: number,
        ) => Promise<Pick<
            NonNullable<Awaited<ReturnType<typeof getRaisedBedScope>>>,
            'gardenId' | 'accountId'
        > | null>;
        getRaisedBedSensors: (
            id: number,
        ) => Promise<
            Pick<
                Awaited<ReturnType<typeof getRaisedBedSensors>>[number],
                'id' | 'sensorSignalcoId'
            >[]
        >;
    } = {
        auth: authValidator,
        getRaisedBed: async (id) => (await getRaisedBedScope(id)) ?? null,
        getRaisedBedSensors,
    },
) {
    return defineApiRoute<{ Variables: AuthVariables }>()(
        '/:gardenId/raised-beds/:raisedBedId/sensors/:sensorId/:type',
        describeRoute({
            description:
                'List the reading history for a sensor on an owned raised bed, oldest first. Readings without timestamps are last. The provider updates the requested rolling duration on each request.',
            security: authSecurity,
            responses: {
                ...paginationResponse(
                    {
                        type: 'object',
                        properties: {
                            timeStamp: { type: 'string', format: 'date-time' },
                            valueSerialized: { type: ['string', 'null'] },
                        },
                    },
                    { id: { type: 'integer' }, type: { type: 'string' } },
                ),
                401: { description: 'Authentication required.' },
                404: { description: 'Raised bed or sensor not found.' },
                502: {
                    description:
                        'The sensor provider returned an error or invalid response.',
                },
                503: {
                    description:
                        'The sensor provider is temporarily unavailable.',
                },
            },
        }),
        zValidator(
            'param',
            z.object({
                gardenId: z.string(),
                raisedBedId: z.string(),
                sensorId: z.string(),
                type: z.string(),
            }),
        ),
        zValidator(
            'query',
            z.object({
                ...paginationQuery(50, 1000),
                duration: z.string().optional().default('5'),
            }),
        ),
        dependencies.auth(['user', 'admin']),
        async (context) => {
            const { gardenId, raisedBedId, sensorId, type } =
                context.req.valid('param');
            const { cursor, duration, limit } = context.req.valid('query');
            const gardenIdNumber = parseInt(gardenId, 10);
            if (Number.isNaN(gardenIdNumber)) {
                return context.json({ error: 'Invalid garden ID' }, 400);
            }
            const raisedBedIdNumber = parseInt(raisedBedId, 10);
            if (Number.isNaN(raisedBedIdNumber)) {
                return context.json({ error: 'Invalid raised bed ID' }, 400);
            }

            const { accountId } = context.get('authContext');
            const raisedBed =
                await dependencies.getRaisedBed(raisedBedIdNumber);
            if (
                !raisedBed ||
                raisedBed.gardenId !== gardenIdNumber ||
                raisedBed.accountId !== accountId
            ) {
                return context.json({ error: 'Raised bed not found' }, 404);
            }

            const sensors =
                await dependencies.getRaisedBedSensors(raisedBedIdNumber);
            const sensorIdNumber = parseInt(sensorId, 10);
            const sensor = sensors.find((s) => s.id === sensorIdNumber);
            if (!sensor?.sensorSignalcoId) {
                return context.json({ error: 'Sensor not found' }, 404);
            }

            context.header('Cache-Control', 'private, no-store');
            const codec = cursorCodec(
                JSON.stringify([
                    'raised-bed-sensor-history',
                    accountId,
                    gardenIdNumber,
                    raisedBedIdNumber,
                    sensor.id,
                    sensor.sensorSignalcoId,
                    type,
                    duration,
                ]),
                sensorHistoryKeySchema,
            );
            const after = cursor ? codec.decode(cursor) : null;
            const history = await readRaisedBedSensorHistory(
                sensor.sensorSignalcoId,
                type,
                duration,
                context.req.raw.signal,
            );
            if (history.status) {
                return context.json(
                    { error: 'Sensor history unavailable' },
                    history.status,
                );
            }

            const occurrences = new Map<string, number>();
            const candidates = history.values
                .map((reading) => {
                    const time = reading.timeStamp
                        ? Date.parse(reading.timeStamp)
                        : null;
                    const fraction =
                        reading.timeStamp
                            ?.match(/\.(\d+)/)?.[1]
                            ?.slice(3)
                            .replace(/0+$/, '') ?? '';
                    const providerId =
                        'id' in reading &&
                        (typeof reading.id === 'number' ||
                            typeof reading.id === 'string')
                            ? reading.id
                            : null;
                    const digest = createHash('sha256')
                        .update(
                            JSON.stringify({
                                providerId,
                                timeStamp: reading.timeStamp,
                                value: reading.valueSerialized,
                            }),
                        )
                        .digest('base64url');
                    const occurrence = occurrences.get(digest) ?? 0;
                    occurrences.set(digest, occurrence + 1);
                    return {
                        reading,
                        key: { time, fraction, digest, occurrence },
                    };
                })
                .filter(
                    ({ key }) =>
                        !after || compareSensorHistoryKeys(key, after) > 0,
                )
                .sort((a, b) => compareSensorHistoryKeys(a.key, b.key));
            const page = cursorPage(candidates, limit, ({ key }) =>
                codec.encode(key),
            );
            return context.json({
                id: sensor.id,
                type,
                items: page.items.map(({ reading }) => reading),
                nextCursor: page.nextCursor,
            });
        },
    );
}
