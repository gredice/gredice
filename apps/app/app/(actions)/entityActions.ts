'use server';

import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { lexinsert } from '@gredice/js/lexorder';
import {
    deleteAttributeValue,
    deleteEntity,
    getAttributeDefinition,
    getEntityIncomingLinks,
    getEntityRaw,
    getEntityTypes,
    type IncomingEntityLinkGroup,
    isPlantRelationshipAttributeDefinition,
    parsePlantRelationshipTargetId,
    type SelectAttributeDefinition,
    type SelectAttributeValue,
    createEntity as storageCreateEntity,
    duplicateEntity as storageDuplicateEntity,
    updateEntity as storageUpdateEntity,
    sunflowerPackageEntityTypeName,
    type UpdateEntity,
    upsertAttributeValue,
    upsertEntityType,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../lib/auth/auth';
import {
    revalidatePublicDirectoryPagesForEntityType,
    revalidatePublicDirectoryPagesForEntityTypes,
} from '../../lib/revalidation/publicDirectoryPages';
import { formText } from '../../lib/utils/formValues';
import { entityImageUploadMetadata } from '../../src/entities/entityImageUpload';
import { normalizeSunflowerPackageAttributeValue } from '../../src/entities/sunflowerPackageAdmin';
import { KnownPages } from '../../src/KnownPages';
import {
    referenceTargetProblem,
    sunflowerPackageValueProblem,
} from './attributeValueChecks';

export async function createEntityType(
    entityTypeName: string,
    label: string,
    categoryId?: number,
    isRoot = true,
    icon?: string,
    inventorySourceAttributeDefinitionId?: number | null,
) {
    await auth(['admin']);

    await upsertEntityType({
        name: entityTypeName,
        label: label,
        icon: icon || null,
        categoryId,
        isRoot,
        inventorySourceAttributeDefinitionId:
            inventorySourceAttributeDefinitionId ?? null,
    });
    await revalidatePublicDirectoryPagesForEntityType(
        entityTypeName,
        'entity-type.create',
    );
    revalidatePath(KnownPages.Directories);
    redirect(
        KnownPages.DirectoryEntityTypeAttributeDefinitions(entityTypeName),
    );
}

export async function updateEntityType(
    id: number,
    entityTypeName: string,
    label: string,
    categoryId?: number | null,
    isRoot = true,
    icon?: string,
    inventorySourceAttributeDefinitionId?: number | null,
) {
    await auth(['admin']);

    // Records are stored under this key. A page opened before the key became
    // read-only can still send a new one.
    const storedEntityType = (await getEntityTypes()).find(
        (entityType) => entityType.id === id,
    );
    if (storedEntityType?.name !== entityTypeName) {
        throw new Error(
            'Naziv tipa zapisa ne može se mijenjati jer ga zapisi koriste.',
        );
    }

    await upsertEntityType({
        id,
        label,
        icon: icon || null,
        categoryId,
        isRoot,
        inventorySourceAttributeDefinitionId:
            inventorySourceAttributeDefinitionId ?? null,
    });
    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityType(entityTypeName));
    await revalidatePublicDirectoryPagesForEntityTypes(
        ['catalog', entityTypeName],
        'entity-type.update',
    );
}

async function assertInventorySourceAttributeDefinition(
    attributeDefinitionId: number | null,
    entityTypeName: string,
) {
    if (attributeDefinitionId === null) {
        return;
    }

    const attributeDefinition = await getAttributeDefinition(
        attributeDefinitionId,
    );
    if (
        !attributeDefinition ||
        attributeDefinition.dataType !== `ref:${entityTypeName}` ||
        attributeDefinition.entityTypeName === entityTypeName
    ) {
        throw new Error('Odabrani izvor zalihe nije valjan.');
    }
}

export async function deleteEntityType(id: number) {
    await auth(['admin']);

    const { deleteEntityType: storageDeleteEntityType } = await import(
        '@gredice/storage'
    );
    await storageDeleteEntityType(id);
    await revalidatePublicDirectoryPagesForEntityType(
        'catalog',
        'entity-type.delete',
    );
    revalidatePath(KnownPages.Directories);
    redirect(KnownPages.Directories);
}

/** `null` for "Bez kategorije": an update skips `undefined` and keeps the old one. */
function entityTypeCategoryId(value: string) {
    if (value === 'none') {
        return null;
    }
    return value ? parseInt(value, 10) : undefined;
}

export async function updateEntityTypeFromEditPage(formData: FormData) {
    await auth(['admin']);

    const id = parseInt(formData.get('id') as string, 10);
    const name = formData.get('name') as string;
    const label = formData.get('label') as string;
    const icon = (formData.get('icon') as string) || undefined;
    const resolvedIcon = icon === 'none' ? undefined : icon;
    const categoryId = entityTypeCategoryId(formText(formData, 'categoryId'));
    const isRoot = (formData.get('isRoot') as string) !== 'false';
    const inventorySourceAttributeDefinitionIdRaw = formData.get(
        'inventorySourceAttributeDefinitionId',
    ) as string | null;
    const inventorySourceAttributeDefinitionId =
        inventorySourceAttributeDefinitionIdRaw &&
        inventorySourceAttributeDefinitionIdRaw !== 'none'
            ? Number.parseInt(inventorySourceAttributeDefinitionIdRaw, 10)
            : null;
    if (
        inventorySourceAttributeDefinitionId !== null &&
        !Number.isFinite(inventorySourceAttributeDefinitionId)
    ) {
        throw new Error('Odabrani izvor zalihe nije valjan.');
    }
    await assertInventorySourceAttributeDefinition(
        inventorySourceAttributeDefinitionId,
        name,
    );

    await updateEntityType(
        id,
        name,
        label,
        categoryId,
        isRoot,
        resolvedIcon,
        inventorySourceAttributeDefinitionId,
    );

    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityType(name));
    redirect(KnownPages.DirectoryEntityType(name));
}

export async function deleteEntityTypeFromEditPage(formData: FormData) {
    await auth(['admin']);

    const id = parseInt(formData.get('id') as string, 10);
    await deleteEntityType(id);
}

export async function createEntity(entityTypeName: string) {
    await auth(['admin']);

    const authData = await auth(['admin']);

    const entityId = await storageCreateEntity(entityTypeName, {
        id: authData.userId,
        name: authData.user.userName,
    });
    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityType(entityTypeName));
    revalidatePath(KnownPages.DirectoryEntity(entityTypeName, entityId));
    await revalidatePublicDirectoryPagesForEntityType(
        entityTypeName,
        'entity.create',
    );
    redirect(KnownPages.DirectoryEntity(entityTypeName, entityId));
}

async function revalidatePublicDirectoryPagesForEntity(
    entity: UpdateEntity,
    reason: string,
) {
    const entityTypeName =
        entity.entityTypeName ??
        (await getEntityRaw(entity.id))?.entityTypeName;
    await revalidatePublicDirectoryPagesForEntityType(entityTypeName, reason);
}

export async function updateEntity(entity: UpdateEntity) {
    await auth(['admin']);

    const authData = await auth(['admin']);

    await storageUpdateEntity(entity, {
        id: authData.userId,
        name: authData.user.userName,
    });
    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityTypePath, 'page');
    revalidatePath(KnownPages.DirectoryEntityTypePath, 'layout');
    revalidatePath(KnownPages.DirectoryEntityPath, 'page');
    revalidatePath(KnownPages.DirectoryEntityPath, 'layout');
    await revalidatePublicDirectoryPagesForEntity(entity, 'entity.update');
}

function entityActionErrorMessage(error: unknown) {
    if (error instanceof Error) {
        return error.message;
    }
    return 'Promjena statusa nije uspjela.';
}

/** Why two plants cannot be linked this way, or `null` when they can. */
async function plantRelationshipProblem({
    attributeDefinition,
    attributeValueId,
    entityId,
    newValue,
}: {
    attributeDefinition: SelectAttributeDefinition;
    attributeValueId?: number;
    entityId: number;
    newValue: string | null;
}) {
    if (!isPlantRelationshipAttributeDefinition(attributeDefinition)) {
        return null;
    }

    const targetId = parsePlantRelationshipTargetId(newValue);
    if (!targetId) {
        return null;
    }
    if (targetId === entityId) {
        return 'Biljka ne može biti povezana sama sa sobom.';
    }

    const [entity, target] = await Promise.all([
        getEntityRaw(entityId),
        getEntityRaw(targetId),
    ]);
    if (target?.entityTypeName !== 'plant') {
        return 'Odabrana povezana biljka nije pronađena.';
    }

    const duplicateValue = entity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === attributeDefinition.id &&
            attribute.id !== attributeValueId &&
            attribute.value === String(targetId),
    );
    return duplicateValue ? 'Ova povezana biljka već je dodana.' : null;
}

/** Why a reference cannot be saved in this field, or `null` when it can. */
async function referenceProblem({
    attributeDefinition,
    attributeValueId,
    entityId,
    newValue,
}: {
    attributeDefinition: SelectAttributeDefinition;
    attributeValueId?: number;
    entityId: number;
    newValue: string | null;
}) {
    const targetProblem = await referenceTargetProblem(
        attributeDefinition,
        entityId,
        newValue,
    );
    if (
        targetProblem ||
        !attributeDefinition.multiple ||
        !attributeDefinition.dataType.startsWith('ref:') ||
        !newValue
    ) {
        return targetProblem;
    }

    const entity = await getEntityRaw(entityId);
    const duplicateValue = entity?.attributes.find(
        (attribute) =>
            attribute.attributeDefinitionId === attributeDefinition.id &&
            attribute.id !== attributeValueId &&
            attribute.value === newValue,
    );
    return duplicateValue ? 'Ovaj povezani zapis već je dodan.' : null;
}

export async function updateEntityStateAction(entity: UpdateEntity) {
    await auth(['admin']);

    const authData = await auth(['admin']);

    try {
        await storageUpdateEntity(entity, {
            id: authData.userId,
            name: authData.user.userName,
        });
    } catch (error) {
        return {
            success: false,
            message: entityActionErrorMessage(error),
        };
    }

    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityTypePath, 'page');
    revalidatePath(KnownPages.DirectoryEntityTypePath, 'layout');
    revalidatePath(KnownPages.DirectoryEntityPath, 'page');
    revalidatePath(KnownPages.DirectoryEntityPath, 'layout');
    await revalidatePublicDirectoryPagesForEntity(
        entity,
        'entity.state.update',
    );

    return {
        success: true,
        message: null,
    };
}

export async function duplicateEntity(
    entityTypeName: string,
    entityId: number,
) {
    await auth(['admin']);

    const newEntityId = await storageDuplicateEntity(entityId);
    revalidatePath(KnownPages.Directories);
    revalidatePath(KnownPages.DirectoryEntityType(entityTypeName));
    await revalidatePublicDirectoryPagesForEntityType(
        entityTypeName,
        'entity.duplicate',
    );
    redirect(KnownPages.DirectoryEntity(entityTypeName, newEntityId));
}

export async function handleValueSave(
    entityTypeName: string,
    entityId: number,
    attributeDefinition: SelectAttributeDefinition,
    attributeValueId?: number,
    newValue?: string | null,
) {
    await auth(['admin']);

    const normalizedValue = normalizeSunflowerPackageAttributeValue(
        attributeDefinition,
        newValue,
    );
    const newAttributeValueValue =
        normalizedValue && normalizedValue.length > 0 ? normalizedValue : null;
    const packageProblem = await sunflowerPackageValueProblem(
        attributeDefinition,
        newAttributeValueValue,
        attributeDefinition.entityTypeName === sunflowerPackageEntityTypeName
            ? await getEntityRaw(entityId)
            : undefined,
    );
    if (packageProblem) {
        return { success: false, message: packageProblem } as const;
    }

    const authData = await auth(['admin']);
    // Two saves before the page refreshes both come without an id. With two
    // rows the editor would change one and the public page show the other.
    const storedValueId =
        attributeValueId || attributeDefinition.multiple
            ? attributeValueId
            : (await getEntityRaw(entityId))?.attributes.find(
                  (attribute) =>
                      attribute.attributeDefinitionId ===
                      attributeDefinition.id,
              )?.id;
    const value = {
        attributeDefinition,
        attributeValueId: storedValueId,
        entityId,
        newValue: newAttributeValueValue,
    };
    const linkProblem =
        (await plantRelationshipProblem(value)) ??
        (await referenceProblem(value));
    if (linkProblem) {
        return { success: false, message: linkProblem } as const;
    }

    await upsertAttributeValue(
        {
            id: storedValueId || undefined,
            attributeDefinitionId: attributeDefinition.id,
            entityTypeName: entityTypeName,
            entityId: entityId,
            value: newAttributeValueValue,
        },
        {
            id: authData.userId,
            name: authData.user.userName,
        },
    );
    revalidatePath(KnownPages.DirectoryEntity(entityTypeName, entityId));
    await revalidatePublicDirectoryPagesForEntityType(
        entityTypeName,
        'entity.attribute.update',
    );
    return { success: true, message: null } as const;
}

export async function handleValueDelete(attributeValue: SelectAttributeValue) {
    await auth(['admin']);

    const authData = await auth(['admin']);

    await deleteAttributeValue(attributeValue.id, {
        id: authData.userId,
        name: authData.user.userName,
    });
    revalidatePath(
        `/admin/directories/${attributeValue.entityTypeName}/${attributeValue.entityId}`,
    );
    await revalidatePublicDirectoryPagesForEntityType(
        attributeValue.entityTypeName,
        'entity.attribute.delete',
    );
}

export async function uploadAttributeImage(formData: FormData) {
    await auth(['admin']);
    const file = formData.get('file');
    if (!(file instanceof File)) {
        throw new Error('Image file is required');
    }
    const metadata = entityImageUploadMetadata(file);
    const buffer = Buffer.from(await file.arrayBuffer());
    const {
        CDN_R2_ACCESS_KEY_ID,
        CDN_R2_SECRET_ACCESS_KEY,
        CDN_R2_BUCKET_NAME,
        CDN_R2_ENDPOINT,
        CDN_R2_PUBLIC_URL,
    } = process.env;
    if (
        !CDN_R2_ACCESS_KEY_ID ||
        !CDN_R2_SECRET_ACCESS_KEY ||
        !CDN_R2_BUCKET_NAME ||
        !CDN_R2_ENDPOINT ||
        !CDN_R2_PUBLIC_URL
    ) {
        throw new Error('R2 configuration is missing');
    }

    const client = new S3Client({
        region: 'auto',
        endpoint: CDN_R2_ENDPOINT,
        credentials: {
            accessKeyId: CDN_R2_ACCESS_KEY_ID,
            secretAccessKey: CDN_R2_SECRET_ACCESS_KEY,
        },
    });

    await client.send(
        new PutObjectCommand({
            Bucket: CDN_R2_BUCKET_NAME,
            ...metadata,
            Body: buffer,
        }),
    );

    const url = `${CDN_R2_PUBLIC_URL}/${metadata.Key}`;
    return { url };
}

export async function handleEntityDelete(
    entityTypeName: string,
    entityId: number,
) {
    await auth(['admin']);

    const authData = await auth(['admin']);

    await deleteEntity(entityId, {
        id: authData.userId,
        name: authData.user.userName,
    });
    revalidatePath(KnownPages.Directories);
    await revalidatePublicDirectoryPagesForEntityType(
        entityTypeName,
        'entity.delete',
    );
    redirect(KnownPages.DirectoryEntityType(entityTypeName));
}

export async function getEntityIncomingLinksAction(
    entityId: number,
): Promise<IncomingEntityLinkGroup[]> {
    await auth(['admin']);
    return getEntityIncomingLinks(entityId);
}

export async function reorderEntityType(
    entityTypeId: number,
    prevOrder?: string | null,
    nextOrder?: string | null,
) {
    await auth(['admin']);
    const order = lexinsert(prevOrder ?? undefined, nextOrder ?? undefined);
    await upsertEntityType({ id: entityTypeId, order });
    revalidatePath(KnownPages.Directories);
}
