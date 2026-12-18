import {
    getGardenBlocks,
    getPublicGardenCard,
    getPublicGardenRaisedBeds,
    getPublicGardenSceneSource,
    type PublicGardenRaisedBed,
} from '@gredice/storage';
import { z } from 'zod';
import { publicSecurity } from '../docs/security';
import { describeRoute, validator as zValidator } from '../http/apiOpenApi';
import { defineApiRoute } from '../http/apiRoute';
import { readCachedPublicResponse } from '../http/publicResponseCache';
import { readPublicGardenOperationSummaries } from './gardenOperationSummaries';
import {
    type GardenSceneDetail,
    serializeGardenDetails,
} from './gardenSceneDetails';
import {
    serializePublicRaisedBedField,
    serializePublicWeedState,
} from './publicGardenSerialization';

export const publicGardenId = z
    .string()
    .regex(/^[1-9]\d{0,9}$/)
    .pipe(z.coerce.number<string>().int().positive().max(2_147_483_647));

// Only the public scene projection is stored here. Member profiles, previews
// and likes are read from the independently fenced public card on every visit.
// The queued task status uses assignment events, never the assigned profiles.
const sceneTables = [
    'gardens',
    'accounts',
    'farms',
    'garden_stacks',
    'garden_blocks',
    'raised_beds',
    'raised_bed_fields',
    'events:garden',
    'operations',
];

export function publicGardenSceneRoute<Task>(
    getQueuedTasks: (
        garden: Pick<
            GardenSceneDetail<PublicGardenRaisedBed>,
            'accountId' | 'id' | 'raisedBeds'
        >,
    ) => Promise<Task[]>,
) {
    return defineApiRoute()(
        '/:gardenId/public',
        describeRoute({
            description:
                'Get public garden information and the public profiles of its account members.',
            security: publicSecurity,
        }),
        zValidator('param', z.object({ gardenId: publicGardenId })),
        async (context) => {
            const { gardenId } = context.req.valid('param');
            context.header('Cache-Control', 'no-store');
            const card = await getPublicGardenCard(gardenId);
            if (!card) return context.json({ error: 'Garden not found' }, 404);

            const scene = await readCachedPublicResponse(
                context,
                `garden:public-scene:v3:${gardenId}`,
                async () => {
                    // Recheck publication inside the scene fill. A write between
                    // the two probes must never fill a new revision with old data.
                    const garden = await getPublicGardenSceneSource(gardenId);
                    if (!garden) return null;
                    const [beds, blocks, operations] = await Promise.all([
                        getPublicGardenRaisedBeds(gardenId),
                        getGardenBlocks(gardenId),
                        readPublicGardenOperationSummaries(
                            garden.accountId,
                            gardenId,
                        ),
                    ]);
                    context.header('Server-Timing', operations.serverTiming, {
                        append: true,
                    });
                    const source = { ...garden, raisedBeds: beds };
                    const [details, queuedTasks] = await Promise.all([
                        serializeGardenDetails(
                            {
                                ...source,
                                previewImage: null,
                                previewImages: { day: null, night: null },
                            },
                            blocks,
                            operations.items,
                            (bed) => ({
                                fields: bed.fields.map(
                                    serializePublicRaisedBedField,
                                ),
                            }),
                        ),
                        getQueuedTasks(source),
                    ]);
                    return {
                        farmId: details.farmId,
                        latitude: details.latitude,
                        longitude: details.longitude,
                        isPublic: details.isPublic,
                        stacks: details.stacks,
                        raisedBeds: details.raisedBeds.map((bed) => ({
                            ...bed,
                            weedState: serializePublicWeedState(bed.weedState),
                        })),
                        queuedTasks,
                    };
                },
                sceneTables,
            );
            if (!scene) return context.json({ error: 'Garden not found' }, 404);
            const { owner: _owner, ...metadata } = card;
            return context.json({ ...metadata, ...scene });
        },
    );
}
