import { timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import { userIdToPublicId } from '@gredice/js/publicId';
import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import {
    grediceCached,
    grediceCacheKeys,
    reduceRaisedBedFieldWithEvents,
} from '@gredice/storage';
import { Pool } from 'pg';

type Field = Parameters<typeof reduceRaisedBedFieldWithEvents>[0];
type FieldEvent = Parameters<typeof reduceRaisedBedFieldWithEvents>[1][number];
type FieldInput = {
    garden_id: number;
    id: number;
    raised_bed_id: number;
    position_index: number;
    createdAt: Date;
    updatedAt: Date;
    eventId: FieldEvent['id'];
    eventType: FieldEvent['type'];
    eventVersion: FieldEvent['version'];
    eventCreatedAt: FieldEvent['createdAt'];
    eventData: FieldEvent['data'];
};
type Preview = {
    url: string;
    width: number;
    height: number;
    capturedAt: string;
};
type DirectoryInput = {
    id: number;
    name: string;
    is_sandbox: boolean;
    background_palette: string;
    home_camera: unknown;
    createdAt: string;
    updatedAt: string;
    day: Preview | null;
    night: Preview | null;
    likeCount: number;
    members: Array<{
        id: string;
        displayName: string | null;
        avatarUrl: string | null;
        achievementCount: number;
    }>;
};

export function useNarrowDirectoryBenchmark(headers: Headers) {
    return (
        process.env.TEST_ENV === '1' &&
        headers.get('x-gredice-garden-directory-mode') === 'typescript' &&
        hasDirectoryBenchmarkToken(headers)
    );
}

export function hasDirectoryBenchmarkToken(headers: Headers) {
    const secret = process.env.GREDICE_GARDEN_DIRECTORY_BENCHMARK_SECRET;
    const token = headers.get('x-gredice-garden-directory-token');
    if (!secret || secret.length < 32 || !token) return false;
    const expected = Buffer.from(secret);
    const candidate = Buffer.from(token);
    return (
        expected.length === candidate.length &&
        timingSafeEqual(expected, candidate)
    );
}

let fieldInputsQuery: Promise<string> | undefined;
let directoryQuery: Promise<string> | undefined;
let pool: Pool | undefined;
const achievementKeys = getAchievementDefinitions().map(({ key }) => key);

function db() {
    pool ??= new Pool({ connectionString: process.env.POSTGRES_URL });
    return pool;
}

async function loadActivePlantCounts() {
    fieldInputsQuery ??= readFile(
        join(process.cwd(), 'internal/gardenbeds/public_field_inputs.sql'),
        'utf8',
    );
    const { rows } = await db().query<FieldInput>(await fieldInputsQuery);
    const counts = new Map<number, number>();
    let field: Field | undefined;
    let gardenId = 0;
    let aggregateId = '';
    let fieldEvents: FieldEvent[] = [];

    function countPreviousField() {
        if (!field) return;
        const projected = reduceRaisedBedFieldWithEvents(field, fieldEvents);
        if (projected.active && typeof projected.plantSortId === 'number') {
            counts.set(gardenId, (counts.get(gardenId) ?? 0) + 1);
        }
    }

    for (const row of rows) {
        if (row.id !== field?.id) {
            countPreviousField();
            field = {
                id: row.id,
                raisedBedId: row.raised_bed_id,
                positionIndex: row.position_index,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
                isDeleted: false,
            };
            gardenId = row.garden_id;
            aggregateId = `${row.raised_bed_id}|${row.position_index}`;
            fieldEvents = [];
        }
        fieldEvents.push({
            id: row.eventId,
            aggregateId,
            type: row.eventType,
            version: row.eventVersion,
            createdAt: row.eventCreatedAt,
            data: row.eventData,
        });
    }
    countPreviousField();
    return Array.from(counts);
}

export async function readNarrowDirectoryBenchmark() {
    directoryQuery ??= readFile(
        join(process.cwd(), 'internal/publicgarden/directory.sql'),
        'utf8',
    );
    const { rows } = await db().query<DirectoryInput>(await directoryQuery, [
        achievementKeys,
    ]);
    let hit = true;
    const counts = new Map(
        rows.length > 0
            ? await grediceCached(
                  grediceCacheKeys.publicGardenActivePlantCounts,
                  () => {
                      hit = false;
                      return loadActivePlantCounts();
                  },
                  45 * 60,
              )
            : [],
    );
    const items = rows.map((row) => {
        const members = Array.from(
            new Map(
                row.members.map((member) => {
                    const publicId = userIdToPublicId(member.id);
                    return [
                        publicId,
                        {
                            publicId,
                            displayName: safeUserDisplayName(
                                member.displayName,
                                'Korisnik Gredica',
                            ),
                            avatarUrl: member.avatarUrl,
                            achievementCount: member.achievementCount,
                        },
                    ];
                }),
            ).values(),
        );
        return {
            id: row.id,
            name: row.name,
            isSandbox: row.is_sandbox,
            owner: members[0] ?? null,
            members,
            backgroundPalette: row.background_palette,
            homeCamera: row.home_camera,
            previewImage: row.day,
            previewImages: { day: row.day, night: row.night },
            activePlantCount: counts.get(row.id) ?? 0,
            likeCount: row.likeCount,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
        };
    });
    return { items, hit };
}
