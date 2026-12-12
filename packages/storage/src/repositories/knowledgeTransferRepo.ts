// CLI only. Never expose these functions through the app or the storage barrel.
import 'server-only';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { KnowledgeAttachment, KnowledgeInput } from '../knowledge';
import {
    knowledgeFiles as files,
    knowledgeItems as items,
    knowledgeMembers as members,
    knowledgeRevisions as revisions,
    knowledgeSections as sections,
    users,
} from '../schema';
import { storage } from '../storage';
import {
    knowledgeHash,
    readKnowledgeObject,
    writeKnowledgeObject,
} from './knowledgeObjects';
import {
    defaultKnowledgeSection,
    knowledgeSearchText,
    requireKnowledge,
    validateDocument,
} from './knowledgeValidation';

type SourceDocument = KnowledgeInput & {
    id: string;
    sourceId: string;
    sourceHash: string;
};
type Transfer = {
    section: { id: string; name: string; ownerId: string };
    items: SourceDocument[];
    files: (KnowledgeAttachment & { read: () => Promise<Buffer> })[];
};

function orderedItems(input: Transfer) {
    const records = new Map(input.items.map((item) => [item.id, item]));
    const ordered = new Set<SourceDocument>();
    const media = new Set(input.files.map((file) => file.id));
    requireKnowledge(
        records.size === input.items.length &&
            media.size === input.files.length,
        'Duplicate input IDs',
    );
    for (const doc of input.items) {
        requireKnowledge(
            doc.sectionId === input.section.id &&
                z.uuid().safeParse(doc.id).success &&
                doc.sourceId &&
                /^[a-f0-9]{64}$/.test(doc.sourceHash),
            'Invalid imported record',
        );
        validateDocument(doc);
        requireKnowledge(
            doc.fields.media?.every((id) => media.has(id)) ?? true,
            'Unknown media',
        );
        const chain = new Set<SourceDocument>();
        let node = doc;
        while (!ordered.has(node)) {
            requireKnowledge(!chain.has(node), 'Circular page reference');
            chain.add(node);
            if (!node.parentId) break;
            const parent = records.get(node.parentId);
            requireKnowledge(
                parent &&
                    (node.kind !== 'project' || parent.kind === 'project'),
                'Invalid parent',
            );
            node = parent;
        }
        for (const row of Array.from(chain).reverse()) ordered.add(row);
    }
    return Array.from(ordered);
}

type DB = ReturnType<typeof storage>;

function checkDestination(
    target: typeof sections.$inferSelect | undefined,
    section: Transfer['section'],
) {
    requireKnowledge(
        target?.restricted &&
            target.ownerId === section.ownerId &&
            target.name === section.name,
        'Section mismatch',
    );
}

async function requireUnshared(db: DB, sectionId: string) {
    const [grant] = await db
        .select({ id: members.userId })
        .from(members)
        .where(eq(members.sectionId, sectionId))
        .limit(1);
    requireKnowledge(
        !grant,
        'Section is shared. Import into a new private section.',
    );
}

async function newFiles(db: DB, input: Transfer) {
    if (!input.files.length) return [];
    const current = await db
        .select()
        .from(files)
        .where(eq(files.sectionId, input.section.id));
    const byId = new Map(current.map((file) => [file.id, file]));
    return input.files.filter((file) => {
        const previous = byId.get(file.id);
        if (!previous) return true;
        requireKnowledge(
            previous.hash === file.hash &&
                previous.name === file.name &&
                previous.mime === file.mime &&
                previous.size === file.size,
            'Changed file. Import into a new section.',
        );
        return false;
    });
}

export async function importKnowledgeBatch(input: Transfer) {
    const { section } = input;
    requireKnowledge(
        z.uuid().safeParse(section.id).success &&
            section.id !== defaultKnowledgeSection &&
            section.name.trim() &&
            section.name.length <= 150,
        'Invalid section',
    );
    const ordered = orderedItems(input);
    const db = storage();
    const [admin] = await db
        .select({ id: users.id })
        .from(users)
        .where(
            and(
                eq(users.id, section.ownerId),
                eq(users.role, 'admin'),
                eq(users.isTemporary, false),
            ),
        );
    requireKnowledge(admin, 'Owner must be an existing administrator');
    for (const file of input.files) {
        requireKnowledge(
            file.sectionId === section.id &&
                z.uuid().safeParse(file.id).success &&
                file.size <= 100 * 1024 * 1024 &&
                file.name.length <= 512 &&
                file.mime.length <= 150,
            'Invalid file',
        );
    }
    // Keep slow object writes outside the lock. A replay only uploads missing
    // files. Check current access first, then check again under the membership
    // mutation lock before any content or file metadata becomes visible.
    const uploaded = new Set<string>();
    if (input.files.length) {
        const [target] = await db
            .select()
            .from(sections)
            .where(eq(sections.id, section.id));
        if (target) checkDestination(target, section);
        const additions = await newFiles(db, input);
        if (additions.length) await requireUnshared(db, section.id);
        // Bound memory use for large media. Multiple Notion rows can reference
        // identical bytes under different filenames in the same section.
        const writes = new Map<string, Promise<void>>();
        for (let i = 0; i < additions.length; i += 4) {
            await Promise.all(
                additions.slice(i, i + 4).map(async (file) => {
                    const bytes = await file.read();
                    let write = writes.get(file.hash);
                    if (!write) {
                        write = writeKnowledgeObject(file, bytes);
                        writes.set(file.hash, write);
                    } else {
                        requireKnowledge(
                            file.size === bytes.length &&
                                knowledgeHash(bytes) === file.hash,
                            'Invalid duplicate file',
                        );
                    }
                    await write;
                    uploaded.add(file.id);
                }),
            );
        }
    }
    return db.transaction(async (tx) => {
        await tx
            .insert(sections)
            .values({ ...section, restricted: true })
            .onConflictDoNothing();
        const [target] = await tx
            .select()
            .from(sections)
            .where(eq(sections.id, section.id))
            .for('update');
        checkDestination(target, section);
        const existing = await tx
            .select({
                id: items.id,
                sourceId: items.sourceId,
                hash: items.sourceHash,
                version: items.version,
            })
            .from(items)
            .where(eq(items.sectionId, section.id));
        const byId = new Map(existing.map((row) => [row.id, row]));
        const pending = ordered.filter((doc) => {
            const previous = byId.get(doc.id);
            if (!previous) return true;
            requireKnowledge(
                previous.sourceId === doc.sourceId &&
                    previous.hash === doc.sourceHash &&
                    previous.version === 1,
                'Changed source or local edits. Import into a new section.',
            );
            return false;
        });
        const additions = await newFiles(tx, input);
        if (pending.length || additions.length)
            await requireUnshared(tx, section.id);
        if (additions.length) {
            requireKnowledge(
                additions.every((file) => uploaded.has(file.id)),
                'Files changed during transfer. Retry import.',
            );
            await tx
                .insert(files)
                .values(additions.map(({ read: _, ...file }) => file));
        }
        for (let i = 0; i < pending.length; i += 100) {
            const batch = pending
                .slice(i, i + 100)
                .map((row) => ({ row, data: validateDocument(row) }));
            await tx.insert(items).values(
                batch.map(({ row, data }) => ({
                    ...data,
                    id: row.id,
                    sourceId: row.sourceId,
                    sourceHash: row.sourceHash,
                    updatedBy: section.ownerId,
                    searchText: knowledgeSearchText(data),
                })),
            );
            await tx.insert(revisions).values(
                batch.map(({ row, data }) => ({
                    itemId: row.id,
                    snapshot: data,
                    actorId: section.ownerId,
                    version: 1,
                    action: 'import',
                })),
            );
        }
        return {
            created: pending.length,
            unchanged: ordered.length - pending.length,
        };
    });
}

export async function exportKnowledgeSection(sectionId: string) {
    return storage().transaction(async (tx) => {
        const [section] = await tx
            .select({ id: sections.id, name: sections.name })
            .from(sections)
            .where(eq(sections.id, sectionId))
            .for('share');
        requireKnowledge(section, 'Unknown section');
        const rows = await tx
            .select()
            .from(items)
            .where(eq(items.sectionId, sectionId))
            .orderBy(items.id);
        const attachments = await tx
            .select()
            .from(files)
            .where(eq(files.sectionId, sectionId))
            .orderBy(files.id);
        return {
            section,
            items: rows.map(({ searchText: _, ...row }) => row),
            files: attachments.map((file) => ({
                ...file,
                read: () => readKnowledgeObject(file),
            })),
        };
    });
}
