import 'server-only';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
    type KnowledgeView,
    knowledgePlanner,
    knowledgeViewSchema,
} from '../knowledge';
import {
    knowledgeItems as items,
    adminFilterViews as preferences,
} from '../schema';
import { storage } from '../storage';
import { type Actor, access, type DB, forbidden } from './knowledgeAccess';
import {
    requireKnowledge,
    validFilters,
    validPlannerView,
} from './knowledgeValidation';

const locationSchema = z.strictObject({
    sectionId: z.uuid(),
    databaseId: z.uuid(),
    hostId: z.uuid(),
    // -1 is the page's main database. Repeated inline blocks are numbered from zero.
    slot: z.int().min(-1).max(1000),
});
export type PersonalViewLocation = z.infer<typeof locationSchema>;
function uniqueColumns(fields?: { key: string }[]) {
    return (
        !fields ||
        new Set(fields.map((field) => field.key)).size === fields.length
    );
}
// Imported tables can infer keys from their rows, even before a shared
// schema exists. Validate the structure without requiring a stored column.
const viewSchema = knowledgeViewSchema.refine(
    (view) =>
        validFilters(view, () => true) &&
        uniqueColumns(view.sorts) &&
        uniqueColumns(view.layout),
);
const changeSchema = z.union([
    z.strictObject({ save: viewSchema }),
    z.strictObject({ remove: knowledgeViewSchema.shape.id }),
]);
export type PersonalViewChange = z.infer<typeof changeSchema>;

async function owner(db: DB, actor: Actor, location: PersonalViewLocation) {
    const parsed = locationSchema.safeParse(location);
    requireKnowledge(parsed.success);
    const { sectionId, databaseId, hostId, slot } = parsed.data;
    const [section] = await access(db, actor, sectionId);
    requireKnowledge(section, forbidden);
    const sources = await db
        .select()
        .from(items)
        .where(
            and(
                inArray(items.id, [databaseId, hostId]),
                eq(items.sectionId, sectionId),
                isNull(items.trashedAt),
            ),
        );
    const database = sources.find((item) => item.id === databaseId);
    const planner = database && knowledgePlanner(database);
    requireKnowledge(
        database?.kind === 'archive' &&
            !database.fields.properties &&
            (!planner ||
                (actor.admin && slot === -1 && hostId === databaseId)) &&
            sources.some((item) => item.id === hostId),
        forbidden,
    );
    // The admin filter API only accepts /admin/... paths. No private setting
    // can be modified by it or enter the document, revisions, or search text.
    return {
        planner,
        userId: actor.userId,
        path: `knowledge:${sectionId}:${hostId}`,
        name: `${databaseId}:${slot}`,
    };
}

type Owner = Awaited<ReturnType<typeof owner>>;
function current(db: DB, { userId, path, name }: Owner) {
    return db
        .select({ id: preferences.id, values: preferences.values })
        .from(preferences)
        .where(
            and(
                eq(preferences.userId, userId),
                eq(preferences.path, path),
                eq(preferences.name, name),
            ),
        );
}

function decode(raw?: string): KnowledgeView[] {
    if (!raw) return [];
    // A preference from another schema version must not prevent opening
    // the database or the remaining valid tabs.
    const stored: unknown = JSON.parse(raw);
    if (!Array.isArray(stored) || stored.length > 40) return [];
    return stored.flatMap((entry) => {
        const view = viewSchema.safeParse(entry);
        return view.success ? [view.data] : [];
    });
}

export async function readKnowledgePersonalViews(
    actor: Actor,
    location: PersonalViewLocation,
) {
    const db = storage();
    const [row] = await current(db, await owner(db, actor, location));
    return decode(row?.values.views);
}

export async function changeKnowledgePersonalView(
    actor: Actor,
    location: PersonalViewLocation,
    change: PersonalViewChange,
) {
    const parsed = changeSchema.safeParse(change);
    requireKnowledge(parsed.success, 'Provjerite naziv i pravila prikaza.');
    const command = parsed.data;
    return storage().transaction(async (tx) => {
        const scope = await owner(tx, actor, location);
        if (scope.planner && 'save' in command)
            requireKnowledge(
                validPlannerView(command.save, scope.planner),
                'Neispravne postavke prikaza planera.',
            );
        // Merge a single tab with the latest saved data under a row lock.
        // Another browser may have saved different views since the page loaded.
        await tx
            .insert(preferences)
            .values({
                userId: scope.userId,
                path: scope.path,
                name: scope.name,
                values: {},
            })
            .onConflictDoNothing();
        const [row] = await current(tx, scope).for('update');
        requireKnowledge(row);
        const id = 'save' in command ? command.save.id : command.remove;
        const views = decode(row.values.views).filter((v) => v.id !== id);
        if ('save' in command) views.push(command.save);
        const data = JSON.stringify(views);
        requireKnowledge(
            views.length <= 40 && data.length <= 250000,
            'Dosegnuto je ograničenje osobnih prikaza. Uklonite neki od spremljenih prikaza.',
        );
        if (views.length)
            await tx
                .update(preferences)
                .set({ values: { views: data } })
                .where(eq(preferences.id, row.id));
        else await tx.delete(preferences).where(eq(preferences.id, row.id));
        return views;
    });
}
