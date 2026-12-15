import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import {
    attributeDefinitions,
    attributeValues,
    entities,
    storage,
    updateEntity,
} from '../../src';
import {
    type DraftBlock,
    getDraftBlockSpecs,
} from './upsertDraftBlockEntities';

type BlockSpec = ReturnType<typeof getDraftBlockSpecs>[number];

const gardenUrl = 'https://vrt.gredice.com';
const websiteUrl = 'https://www.gredice.com';
const directoryUrl = 'https://api.gredice.com/api/directories/entities/block';

/** The model, the cover and the 2D view of a block, each at every rotation. */
function blockAssets(name: string) {
    const views = ['', '_1', '_2', '_3', '_4'];
    return [
        { origin: gardenUrl, app: 'garden', path: `models/${name}.glb` },
        ...views.flatMap((view) => [
            {
                origin: websiteUrl,
                app: 'www',
                path: `blocks/${name}${view}.webp`,
            },
            {
                origin: gardenUrl,
                app: 'garden',
                path: `blocks/top-down/${name}${view}.webp`,
            },
        ]),
    ];
}

function sha256(bytes: Uint8Array) {
    return createHash('sha256').update(bytes).digest('hex');
}

/** Lists every asset whose deployed bytes are not the ones in this checkout. */
async function findUndeployedAssets(names: string[], read: typeof fetch) {
    const queue = names.flatMap(blockAssets);
    const different: string[] = [];
    async function worker() {
        for (let asset = queue.pop(); asset; asset = queue.pop()) {
            const { origin, app, path } = asset;
            const local = sha256(
                await readFile(
                    new URL(
                        `../../../../apps/${app}/public/assets/${path}`,
                        import.meta.url,
                    ),
                ),
            );
            // The version makes the address the one the game asks for.
            const query = path.endsWith('.glb')
                ? `?v=${local.slice(0, 12)}`
                : '';
            const url = `${origin}/assets/${path}${query}`;
            const response = await read(url, {
                redirect: 'error',
                signal: AbortSignal.timeout(30_000),
            });
            if (
                !response.ok ||
                sha256(new Uint8Array(await response.arrayBuffer())) !== local
            ) {
                different.push(url);
            }
        }
    }
    await Promise.all(Array.from({ length: 8 }, worker));
    return different.sort();
}

const directoryPage = z.object({
    items: z.array(
        z.object({
            id: z.number(),
            slug: z.string().nullish(),
            information: z.record(z.string(), z.unknown()),
            attributes: z.record(z.string(), z.unknown()).nullish(),
            prices: z.record(z.string(), z.unknown()).nullish(),
            image: z
                .object({ cover: z.object({ url: z.string() }).nullish() })
                .nullish(),
        }),
    ),
    nextCursor: z.string().nullish(),
});

/** Compares the public directory with the source. Reads no database. */
async function verifyPublicDirectory(blocks: DraftBlock[], read: typeof fetch) {
    const rows: z.infer<typeof directoryPage>['items'] = [];
    let cursor: string | null | undefined;
    do {
        const url = new URL(directoryUrl);
        url.searchParams.set('limit', '100');
        if (cursor) url.searchParams.set('cursor', cursor);
        const response = await read(url, {
            signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok)
            throw new Error(`Block directory returned ${response.status}`);
        const page = directoryPage.parse(await response.json());
        rows.push(...page.items);
        cursor = page.nextCursor;
    } while (cursor);

    const results = blocks.map((block) => {
        const matches = rows.filter(
            (row) => row.information.name === block.name,
        );
        const [row] = matches;
        const different =
            matches.length === 1 && row
                ? [
                      ...Object.entries(block.information)
                          .filter(([key, value]) => {
                              return row.information[key] !== value;
                          })
                          .map(([key]) => `information.${key}`),
                      ...Object.entries(block.attributes)
                          .filter(([key, value]) => {
                              return row.attributes?.[key] !== value;
                          })
                          .map(([key]) => `attributes.${key}`),
                      ...(row.prices?.sunflowers === block.sunflowers
                          ? []
                          : ['prices.sunflowers']),
                      ...(row.image?.cover?.url ===
                      `${websiteUrl}/assets/blocks/${block.name}.webp`
                          ? []
                          : ['image.cover']),
                  ]
                : [`${matches.length} rows`];
        return {
            name: block.name,
            id: row?.id ?? null,
            slug: row?.slug ?? null,
            different,
        };
    });
    console.log(
        JSON.stringify(
            { mode: 'verify', directoryRows: rows.length, blocks: results },
            null,
            2,
        ),
    );
    if (results.some(({ different }) => different.length > 0))
        throw new Error('The public directory does not match the source.');
}

/**
 * Publishes reviewed block drafts. Without arguments it only checks them:
 * every draft must hold the exact values from the source, and every model and
 * image must already be deployed. `--publish` publishes once all of them
 * pass. A second run after an interruption finishes the rest. `--verify`
 * compares the public directory afterwards.
 */
export async function publishDraftBlocks(
    blocks: DraftBlock[],
    {
        args = process.argv.slice(2),
        read = fetch,
    }: { args?: string[]; read?: typeof fetch } = {},
) {
    const [mode] = args;
    if (
        args.length > 1 ||
        (mode && !['--publish', '--verify'].includes(mode))
    ) {
        throw new Error(
            'Use no arguments to check the drafts, --publish to publish them, or --verify to compare the public directory.',
        );
    }
    if (mode === '--verify') {
        await verifyPublicDirectory(blocks, read);
        return;
    }

    const specs = getDraftBlockSpecs(blocks);
    const problems = (
        await findUndeployedAssets(
            specs.map(({ name }) => name),
            read,
        )
    ).map((url) => `not deployed: ${url}`);

    // One read for the whole collection: every live value of the entities
    // that carry one of its names.
    const named = storage()
        .select({ id: attributeValues.entityId })
        .from(attributeValues)
        .innerJoin(
            attributeDefinitions,
            eq(attributeValues.attributeDefinitionId, attributeDefinitions.id),
        )
        .where(
            and(
                eq(attributeDefinitions.entityTypeName, 'block'),
                eq(attributeDefinitions.category, 'information'),
                eq(attributeDefinitions.name, 'name'),
                eq(attributeDefinitions.isDeleted, false),
                eq(attributeValues.isDeleted, false),
                inArray(
                    attributeValues.value,
                    specs.map(({ name }) => name),
                ),
            ),
        );
    const values = await storage()
        .select({
            id: entities.id,
            state: entities.state,
            category: attributeDefinitions.category,
            name: attributeDefinitions.name,
            value: attributeValues.value,
        })
        .from(entities)
        .innerJoin(attributeValues, eq(attributeValues.entityId, entities.id))
        .innerJoin(
            attributeDefinitions,
            eq(attributeValues.attributeDefinitionId, attributeDefinitions.id),
        )
        .where(
            and(
                inArray(entities.id, named),
                eq(entities.entityTypeName, 'block'),
                eq(entities.isDeleted, false),
                eq(attributeValues.isDeleted, false),
                eq(attributeDefinitions.isDeleted, false),
            ),
        );
    const stored = new Map<
        number,
        { state: string; attributes: Map<string, string | null> }
    >();
    for (const row of values) {
        const entity = stored.get(row.id) ?? {
            state: row.state,
            attributes: new Map<string, string | null>(),
        };
        entity.attributes.set(`${row.category}.${row.name}`, row.value);
        stored.set(row.id, entity);
    }

    const plans: { spec: BlockSpec; id: number; state: string }[] = [];
    for (const spec of specs) {
        const matches = [...stored].filter(
            ([, { attributes }]) =>
                attributes.get('information.name') === spec.name,
        );
        const [match] = matches;
        if (!match || matches.length > 1) {
            problems.push(`${spec.name}: ${matches.length} entries`);
            continue;
        }
        const [id, entity] = match;
        if (entity.state !== 'draft' && entity.state !== 'published')
            problems.push(`${spec.name}: state ${entity.state}`);
        for (const [path, value] of Object.entries(spec.attributes)) {
            if (entity.attributes.get(path) !== value)
                problems.push(`${spec.name}: ${path} differs`);
        }
        plans.push({ spec, id, state: entity.state });
    }
    if (problems.length > 0)
        throw new Error(`Nothing was published.\n${problems.join('\n')}`);

    const drafts = plans.filter(({ state }) => state === 'draft');
    if (mode === '--publish') {
        for (const { id } of drafts) {
            await updateEntity(
                { id, state: 'published' },
                { id: 'codex', name: 'Codex' },
            );
        }
    }
    console.log(
        JSON.stringify(
            {
                mode: mode ?? 'check',
                ready: drafts.length,
                published:
                    plans.length - (mode === '--publish' ? 0 : drafts.length),
                blocks: plans.map(({ spec, id, state }) => ({
                    name: spec.name,
                    id,
                    before: state,
                    sunflowers: Number(spec.attributes['prices.sunflowers']),
                })),
            },
            null,
            2,
        ),
    );
}
