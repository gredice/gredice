'use server';

import { lexinsert } from '@gredice/js/lexorder';
import {
    getAttributeDefinitionCategories,
    getAttributeDefinitions,
    type InsertAttributeDefinition,
    type InsertAttributeDefinitionCategory,
    createAttributeDefinition as storageCreateAttributeDefinition,
    createAttributeDefinitionCategory as storageCreateAttributeDefinitionCategory,
    deleteAttributeDefinition as storageDeleteAttributeDefinition,
    getAttributeDefinition as storageGetAttributeDefinition,
    updateAttributeDefinition as storageUpdateAttributeDefinition,
    updateAttributeDefinitionCategory as storageUpdateAttributeDefinitionCategory,
    type UpdateAttributeDefinition,
    type UpdateAttributeDefinitionCategory,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../lib/auth/auth';
import { revalidatePublicDirectoryPagesForEntityType } from '../../lib/revalidation/publicDirectoryPages';
import { formText } from '../../lib/utils/formValues';
import { KnownPages } from '../../src/KnownPages';

async function revalidateAttributeDefinitionPages(
    entityTypeName: string,
    reason: string,
) {
    revalidatePath(
        KnownPages.DirectoryEntityTypeAttributeDefinitions(entityTypeName),
    );
    await revalidatePublicDirectoryPagesForEntityType(entityTypeName, reason);
}

/**
 * Records, attributes and public pages are tied to these keys. A page opened
 * before they became read-only can still send a new one.
 */
function assertKeysUnchanged(
    update: { entityTypeName?: string; name?: string },
    stored: { entityTypeName: string; name: string },
) {
    if (
        (update.name !== undefined && update.name !== stored.name) ||
        (update.entityTypeName !== undefined &&
            update.entityTypeName !== stored.entityTypeName)
    ) {
        throw new Error('Oznaka se ne može mijenjati jer je zapisi koriste.');
    }
}

async function findCategory(entityTypeName: string, name: string) {
    const categories = await getAttributeDefinitionCategories(entityTypeName);
    return categories.find(
        (category) => !category.isDeleted && category.name === name,
    );
}

/** Gives a `message` when the attribute cannot move to the chosen category. */
export async function upsertAttributeDefinition(
    definition: InsertAttributeDefinition | UpdateAttributeDefinition,
): Promise<{ id: number; message?: string }> {
    await auth(['admin']);

    const id = definition.id;
    let resultId: number;
    let entityTypeName = definition.entityTypeName;
    if (id) {
        const storedDefinition = await storageGetAttributeDefinition(id);
        if (!storedDefinition) {
            throw new Error('Definition not found');
        }
        assertKeysUnchanged(definition, storedDefinition);
        entityTypeName = storedDefinition.entityTypeName;
        if (
            definition.category !== undefined &&
            definition.category !== storedDefinition.category
        ) {
            const category = await findCategory(
                entityTypeName,
                definition.category,
            );
            if (!category) {
                throw new Error('Odabrana kategorija ne postoji.');
            }

            // Public records hold one value per category and key.
            const { name } = storedDefinition;
            const definitions = await getAttributeDefinitions(entityTypeName);
            if (
                definitions.some(
                    (other) =>
                        other.category === category.name && other.name === name,
                )
            ) {
                return {
                    id,
                    message: `Kategorija „${category.label}” već ima atribut s oznakom „${name}”.`,
                };
            }
        }

        await storageUpdateAttributeDefinition({
            ...definition,
            id,
        });
        resultId = id;
    } else {
        // Validate required fields
        const name = definition.name;
        const label = definition.label;
        const category = definition.category;
        const dataType = definition.dataType;
        if (!name || !label || !entityTypeName || !category || !dataType) {
            console.error('Missing required fields', {
                name,
                label,
                entityTypeName,
                category,
                dataType,
            });
            throw new Error('Missing required fields.');
        }

        resultId = await storageCreateAttributeDefinition({
            ...definition,
            name,
            label,
            entityTypeName,
            category,
            dataType,
        });
    }

    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition.upsert',
    );

    return { id: resultId };
}

export async function deleteAttributeDefinition(
    entityTypeName: string,
    definitionId: number,
) {
    await auth(['admin']);

    await storageDeleteAttributeDefinition(definitionId);
    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition.delete',
    );
    redirect(
        KnownPages.DirectoryEntityTypeAttributeDefinitions(entityTypeName),
    );
}

export async function upsertAttributeDefinitionCategory(
    category:
        | InsertAttributeDefinitionCategory
        | UpdateAttributeDefinitionCategory,
) {
    await auth(['admin']);

    const id = category.id;
    let entityTypeName = category.entityTypeName;
    if (id) {
        const storedCategory = (await getAttributeDefinitionCategories()).find(
            (stored) => stored.id === id,
        );
        if (!storedCategory) {
            throw new Error('Category not found');
        }
        assertKeysUnchanged(category, storedCategory);
        entityTypeName = storedCategory.entityTypeName;

        await storageUpdateAttributeDefinitionCategory({
            ...category,
            id,
        });
    } else {
        const name = category.name;
        const label = category.label;
        if (!name || !label || !entityTypeName) {
            throw new Error('Missing required fields');
        }

        await storageCreateAttributeDefinitionCategory({
            ...category,
            name,
            label,
            entityTypeName,
        });
    }
    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition-category.upsert',
    );
}

export async function reorderAttributeDefinitionCategory(
    entityTypeName: string,
    categoryId: number,
    prevOrder?: string | null,
    nextOrder?: string | null,
) {
    await auth(['admin']);
    const order = lexinsert(prevOrder ?? undefined, nextOrder ?? undefined);
    await storageUpdateAttributeDefinitionCategory({ id: categoryId, order });
    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition-category.reorder',
    );
}

export async function reorderAttributeDefinition(
    entityTypeName: string,
    definitionId: number,
    prevOrder?: string | null,
    nextOrder?: string | null,
) {
    await auth(['admin']);
    const order = lexinsert(prevOrder ?? undefined, nextOrder ?? undefined);
    await storageUpdateAttributeDefinition({ id: definitionId, order });
    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition.reorder',
    );
}

export async function createAttributeDefinitionCategoryFromForm(
    entityTypeName: string,
    formData: FormData,
) {
    await auth(['admin']);

    const name = formText(formData, 'name').trim();
    const label = formText(formData, 'label').trim();
    if (!name || !label) {
        return { success: false, message: 'Upiši naziv i labelu.' } as const;
    }

    const existing = await findCategory(entityTypeName, name);
    if (existing) {
        return {
            success: false,
            message: `Naziv „${name}” već ima kategorija „${existing.label}”.`,
        } as const;
    }

    await storageCreateAttributeDefinitionCategory({
        name,
        label,
        entityTypeName,
    });
    await revalidateAttributeDefinitionPages(
        entityTypeName,
        'attribute-definition-category.create',
    );

    return { success: true, message: null } as const;
}
