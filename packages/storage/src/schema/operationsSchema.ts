import { relations, sql } from 'drizzle-orm';
import {
    boolean,
    check,
    index,
    integer,
    pgTable,
    serial,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';
import { entities, entityTypes } from './cmsSchema';
import { farms } from './farmsSchema';
import {
    gardens,
    raisedBedFields,
    raisedBedPlantings,
    raisedBeds,
} from './gardenSchema';
import { accounts } from './usersSchema';

export const operations = pgTable(
    'operations',
    {
        id: serial('id').primaryKey(),
        entityId: integer('entity_id').notNull(),
        entityTypeName: text('entity_type_name').notNull(),
        accountId: text('account_id'),
        farmId: integer('farm_id'),
        gardenId: integer('garden_id'),
        raisedBedId: integer('raised_bed_id'),
        raisedBedFieldId: integer('raised_bed_field_id'),
        plantingId: integer('planting_id').references(
            () => raisedBedPlantings.id,
        ),
        timestamp: timestamp('timestamp').notNull().defaultNow(),
        createdAt: timestamp('created_at').notNull().defaultNow(),
        isAccepted: boolean('is_accepted').notNull().default(false),
        isDeleted: boolean('is_deleted').notNull().default(false),
    },
    (table) => [
        index('operations_planting_id_idx').on(table.plantingId),
        check(
            'operations_exclusive_crop_target',
            sql`${table.plantingId} IS NULL OR (${table.raisedBedFieldId} IS NULL AND ${table.raisedBedId} IS NOT NULL)`,
        ),
        index('operations_entity_id_idx').on(table.entityId),
        index('operations_entity_type_name_idx').on(table.entityTypeName),
        index('operations_account_id_idx').on(table.accountId),
        index('operations_farm_id_idx').on(table.farmId),
        index('operations_garden_id_idx').on(table.gardenId),
        index('operations_raised_bed_id_idx').on(table.raisedBedId),
        index('operations_raised_bed_field_id_idx').on(table.raisedBedFieldId),
        index('operations_timestamp_idx').on(table.timestamp),
        index('operations_garden_account_timestamp_id_idx')
            .on(table.gardenId, table.accountId, table.timestamp, table.id)
            .where(sql`${table.isDeleted} = false`),
        index('operations_is_deleted_idx').on(table.isDeleted),
        index('operations_is_accepted_idx').on(table.isAccepted),
    ],
);

export const operationsRelations = relations(operations, ({ one }) => ({
    account: one(accounts, {
        fields: [operations.accountId],
        references: [accounts.id],
        relationName: 'accountOperations',
    }),
    farm: one(farms, {
        fields: [operations.farmId],
        references: [farms.id],
        relationName: 'farmOperations',
    }),
    garden: one(gardens, {
        fields: [operations.gardenId],
        references: [gardens.id],
        relationName: 'gardenOperations',
    }),
    raisedBed: one(raisedBeds, {
        fields: [operations.raisedBedId],
        references: [raisedBeds.id],
        relationName: 'raisedBedOperations',
    }),
    planting: one(raisedBedPlantings, {
        fields: [operations.plantingId],
        references: [raisedBedPlantings.id],
    }),
    raisedBedField: one(raisedBedFields, {
        fields: [operations.raisedBedFieldId],
        references: [raisedBedFields.id],
        relationName: 'raisedBedFieldOperations',
    }),
    entity: one(entities, {
        fields: [operations.entityId],
        references: [entities.id],
        relationName: 'entityOperations',
    }),
    entityType: one(entityTypes, {
        fields: [operations.entityTypeName],
        references: [entityTypes.name],
        relationName: 'entityTypeOperations',
    }),
}));

export type InsertOperation = Omit<
    typeof operations.$inferInsert,
    'id' | 'createdAt'
>;
export type SelectOperation = Omit<
    typeof operations.$inferSelect,
    'plantingId'
> & { plantingId?: number | null };
