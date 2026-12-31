import { autumnGrasses } from '@gredice/js/autumnGrasses';
import { autumnLeafPiles } from '@gredice/js/autumnLeafPiles';
import { fireworkBoxCollection } from '@gredice/js/fireworkBoxes';
import { winterCollection } from '@gredice/js/winterCollection';
import { and, eq, inArray } from 'drizzle-orm';
import {
    attributeDefinitions,
    attributeValues,
    closeStorage,
    entities,
    getAttributeDefinitions,
    storage,
    upsertAttributeValue,
} from '../src';
import { getBlockSizeSpecs } from './lib/blockSizes';
import { getDraftBlockSpecs } from './lib/upsertDraftBlockEntities';

/**
 * Brings published blocks in line with their source after a model changes:
 * descriptions and attributes such as height. Prices, images and functions
 * are never written here, because the shop may have changed them on purpose.
 * The `sizes` source holds the hitboxes and visual heights kept in
 * lib/blockSizes.ts, for blocks outside the seasonal collections.
 *
 * pnpm exec tsx --conditions=react-server --env-file=<env> \
 *   ./scripts/syncPublishedBlockValues.ts <source...> [--only=Name,Name] [--apply]
 *
 * Without --apply it only lists the differences.
 */
const sources = {
    autumnGrasses: () => getDraftBlockSpecs(autumnGrasses),
    autumnLeafPiles: () => getDraftBlockSpecs(autumnLeafPiles),
    winterCollection: () => getDraftBlockSpecs(winterCollection),
    fireworkBoxes: () => getDraftBlockSpecs(fireworkBoxCollection),
    sizes: getBlockSizeSpecs,
};

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const only = args
    .find((arg) => arg.startsWith('--only='))
    ?.slice('--only='.length)
    .split(',');
const names = args.filter((arg) => !arg.startsWith('--'));
const sourceNames = Object.keys(sources);
if (names.length === 0 || names.some((name) => !sourceNames.includes(name))) {
    throw new Error(`Name one or more sources: ${sourceNames.join(', ')}.`);
}

const synced = (path: string) =>
    path !== 'information.name' &&
    (path.startsWith('information.') || path.startsWith('attributes.'));

const specs = Object.entries(sources)
    .filter(([name]) => names.includes(name))
    .flatMap(([, getSpecs]) => getSpecs())
    .filter(({ name }) => !only || only.includes(name));
const actor = { id: 'claude', name: 'Claude' };

try {
    const definitions = new Map(
        (await getAttributeDefinitions('block')).map((definition) => [
            `${definition.category}.${definition.name}`,
            definition,
        ]),
    );
    const nameDefinition = definitions.get('information.name');
    if (!nameDefinition) throw new Error('Missing information.name');

    const named = await storage()
        .select({
            id: entities.id,
            state: entities.state,
            name: attributeValues.value,
        })
        .from(entities)
        .innerJoin(attributeValues, eq(attributeValues.entityId, entities.id))
        .where(
            and(
                eq(entities.entityTypeName, 'block'),
                eq(entities.isDeleted, false),
                eq(attributeValues.isDeleted, false),
                eq(attributeValues.attributeDefinitionId, nameDefinition.id),
                inArray(
                    attributeValues.value,
                    specs.map(({ name }) => name),
                ),
            ),
        );

    const stored = named.length
        ? await storage()
              .select({
                  id: attributeValues.id,
                  entityId: attributeValues.entityId,
                  category: attributeDefinitions.category,
                  name: attributeDefinitions.name,
                  value: attributeValues.value,
              })
              .from(attributeValues)
              .innerJoin(
                  attributeDefinitions,
                  eq(
                      attributeValues.attributeDefinitionId,
                      attributeDefinitions.id,
                  ),
              )
              .where(
                  and(
                      inArray(
                          attributeValues.entityId,
                          named.map(({ id }) => id),
                      ),
                      eq(attributeValues.isDeleted, false),
                      eq(attributeDefinitions.isDeleted, false),
                  ),
              )
        : [];

    const report = [];
    for (const spec of specs) {
        const matches = named.filter(({ name }) => name === spec.name);
        if (matches.length !== 1) {
            report.push({ name: spec.name, skipped: `${matches.length} rows` });
            continue;
        }
        const [entity] = matches;
        if (!entity) continue;
        if (entity.state !== 'published') {
            report.push({ name: spec.name, skipped: entity.state });
            continue;
        }
        const changes = [];
        for (const [path, value] of Object.entries(spec.attributes)) {
            if (!synced(path)) continue;
            const definition = definitions.get(path);
            if (!definition) throw new Error(`Missing definition: ${path}`);
            const existing = stored.find(
                (row) =>
                    row.entityId === entity.id &&
                    `${row.category}.${row.name}` === path,
            );
            if (existing?.value === value) continue;
            changes.push({ path, from: existing?.value ?? null, to: value });
            if (apply) {
                await upsertAttributeValue(
                    {
                        id: existing?.id,
                        entityId: entity.id,
                        entityTypeName: 'block',
                        attributeDefinitionId: definition.id,
                        order: definition.order,
                        value,
                    },
                    actor,
                );
            }
        }
        report.push({ name: spec.name, id: entity.id, changes });
    }
    console.log(
        JSON.stringify(
            { mode: apply ? 'apply' : 'dry-run', blocks: report },
            null,
            2,
        ),
    );
} finally {
    await closeStorage();
}
