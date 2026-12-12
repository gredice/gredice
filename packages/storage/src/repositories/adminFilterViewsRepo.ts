import 'server-only';
import { and, eq } from 'drizzle-orm';
import { storage } from '..';
import { adminFilterViews as views } from '../schema';

const columns = { id: views.id, name: views.name, values: views.values };
function scope(userId: string, path: string) {
    return and(eq(views.userId, userId), eq(views.path, path));
}

export function getAdminFilterViews(userId: string, path: string) {
    return storage()
        .select(columns)
        .from(views)
        .where(scope(userId, path))
        .orderBy(views.name);
}

export async function createAdminFilterView(
    userId: string,
    path: string,
    name: string,
    values: Record<string, string>,
) {
    const [created] = await storage()
        .insert(views)
        .values({ userId, path, name, values })
        .onConflictDoNothing()
        .returning(columns);
    return created;
}

export async function deleteAdminFilterView(
    userId: string,
    path: string,
    id: string,
) {
    const deleted = await storage()
        .delete(views)
        .where(and(scope(userId, path), eq(views.id, id)))
        .returning({ id: views.id });
    return deleted.length > 0;
}
