import {
    type AnyPgColumn,
    boolean,
    index,
    integer,
    jsonb,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
    uuid,
} from 'drizzle-orm/pg-core';
import type {
    KnowledgeFields,
    KnowledgeInput,
    KnowledgeKind,
} from '../knowledge';
import { users } from './usersSchema';

// Null owner is reserved for the shared admin section. Imported sections are always private.
export const knowledgeSections = pgTable('knowledge_sections', {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    ownerId: text('owner_id').references(() => users.id, {
        onDelete: 'set null',
    }),
    restricted: boolean('restricted').notNull().default(true),
});

export const knowledgeMembers = pgTable(
    'knowledge_members',
    {
        sectionId: uuid('section_id')
            .notNull()
            .references(() => knowledgeSections.id),
        userId: text('user_id')
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        access: text('access').$type<'reader' | 'editor'>().notNull(),
    },
    (t) => [
        primaryKey({ columns: [t.sectionId, t.userId] }),
        index('knowledge_member_user_idx').on(t.userId),
    ],
);

export const knowledgeItems = pgTable(
    'knowledge_items',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        sectionId: uuid('section_id')
            .notNull()
            .references(() => knowledgeSections.id),
        kind: text('kind').$type<KnowledgeKind>().notNull(),
        parentId: uuid('parent_id').references(
            (): AnyPgColumn => knowledgeItems.id,
        ),
        position: integer('position').notNull().default(0),
        title: text('title').notNull(),
        body: text('body').notNull(),
        fields: jsonb('fields').$type<KnowledgeFields>().notNull(),
        tags: text('tags').array().notNull(),
        searchText: text('search_text').notNull(),
        sourceId: text('source_id'),
        sourceHash: text('source_hash'),
        version: integer('version').notNull().default(1),
        updatedBy: text('updated_by').notNull(),
        updatedAt: timestamp('updated_at').notNull().defaultNow(),
        trashedAt: timestamp('trashed_at'),
    },
    (t) => [
        index('knowledge_items_section_kind_idx').on(
            t.sectionId,
            t.kind,
            t.trashedAt,
        ),
        index('knowledge_item_parent_idx').on(t.parentId),
        uniqueIndex('knowledge_item_source_idx').on(t.sectionId, t.sourceId),
    ],
);

export const knowledgeRevisions = pgTable(
    'knowledge_revisions',
    {
        itemId: uuid('item_id')
            .notNull()
            .references(() => knowledgeItems.id),
        version: integer('version').notNull(),
        snapshot: jsonb('snapshot').$type<KnowledgeInput>().notNull(),
        actorId: text('actor_id').notNull(),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        action: text('action').notNull(),
    },
    (t) => [primaryKey({ columns: [t.itemId, t.version] })],
);

export const knowledgeFiles = pgTable(
    'knowledge_files',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        sectionId: uuid('section_id')
            .notNull()
            .references(() => knowledgeSections.id),
        name: text('name').notNull(),
        size: integer('size').notNull(),
        mime: text('mime').notNull(),
        hash: text('hash').notNull(),
    },
    (t) => [index('knowledge_files_section_idx').on(t.sectionId)],
);

// Discussions have their own lifecycle. Restoring a page revision must never
// discard a reply or reopen an already resolved conversation.
export const knowledgeComments = pgTable(
    'knowledge_comments',
    {
        id: uuid('id').primaryKey().defaultRandom(),
        itemId: uuid('item_id')
            .notNull()
            .references(() => knowledgeItems.id, { onDelete: 'cascade' }),
        parentId: uuid('parent_id').references(
            (): AnyPgColumn => knowledgeComments.id,
            { onDelete: 'cascade' },
        ),
        authorId: text('author_id').notNull(),
        body: text('body').notNull(),
        mentions: text('mentions').array().notNull(),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        resolvedAt: timestamp('resolved_at'),
        resolvedBy: text('resolved_by'),
        deletedAt: timestamp('deleted_at'),
    },
    (t) => [
        index('knowledge_comments_item_date_idx').on(t.itemId, t.createdAt),
        index('knowledge_comments_parent_idx').on(t.parentId),
    ],
);
