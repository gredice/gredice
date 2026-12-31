'use server';

import {
    createInventoryConfig,
    createInventoryItem,
    createInventoryItemEvent,
    createInventoryItemFieldDefinition,
    deleteInventoryConfig,
    deleteInventoryItem,
    deleteInventoryItemEvent,
    deleteInventoryItemFieldDefinition,
    getInventoryItem,
    getInventoryItemFieldDefinitions,
    updateInventoryConfig,
    updateInventoryItem,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '../../lib/auth/auth';
import {
    encodeSelectFieldDataType,
    getInventoryFieldType,
    getInventorySelectOptions,
    parseSelectOptionsInput,
} from '../../lib/inventoryFieldTypes';
import { formOptionalText, formText } from '../../lib/utils/formValues';
import { KnownPages } from '../../src/KnownPages';
import {
    inventoryFieldText,
    parseInventoryFieldValue,
} from '../admin/inventory/inventoryItemFields';

const noEntityValue = 'none';
const noAttributeValue = 'none';

function parseQuantity(text: string, minimum: number, fallback: number) {
    const quantity = Number.parseInt(text, 10);
    return quantity >= minimum ? quantity : fallback;
}

function parseQuickActionQuantity(raw: string | null): number | null {
    const normalized = raw?.trim();
    if (!normalized) return null;
    if (!/^\d+$/.test(normalized)) {
        throw new Error('Please enter a valid quantity (0 or greater).');
    }
    return Number.parseInt(normalized, 10);
}

function parseLowCountThreshold(raw: string | null): number | null {
    const normalized = raw?.trim();
    if (!normalized) return null;
    const parsed = Number.parseInt(normalized, 10);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return null;
    }
    return parsed;
}

function parseSerialNumber(formData: FormData, trackingType: string) {
    // A list that counts pieces does not show this field, so keep what is saved.
    if (!formData.has('serialNumber')) return undefined;
    const serialNumber = formOptionalText(formData, 'serialNumber');
    return trackingType === 'serialNumber' || serialNumber === null
        ? serialNumber
        : undefined;
}

function getItemStateFromAdditionalFields(
    additionalFields: Record<string, unknown> | null | undefined,
    statusAttributeName: string | null | undefined,
): string | null {
    if (!statusAttributeName) return null;
    return inventoryFieldText(additionalFields?.[statusAttributeName]) || null;
}

async function collectAdditionalFields(
    inventoryConfigId: number,
    formData: FormData,
    savedFields: Record<string, unknown> | null = null,
): Promise<Record<string, unknown> | null> {
    const fieldDefinitions =
        await getInventoryItemFieldDefinitions(inventoryConfigId);
    const fieldDefMap = new Map(fieldDefinitions.map((f) => [f.name, f]));

    const entries: Record<string, unknown> = {};
    for (const [key, value] of formData.entries()) {
        if (!key.startsWith('field_')) continue;
        const fieldName = key.slice('field_'.length);
        const def = fieldDefMap.get(fieldName);

        // Skip fields that don't match any configured field definition
        if (!def || typeof value !== 'string') continue;
        const fieldValue = parseInventoryFieldValue(def.dataType, value);
        const wasEmpty = !inventoryFieldText(savedFields?.[fieldName]);
        // An emptied field stays in as null, or its old value would come back.
        if (fieldValue === null && wasEmpty) continue;
        if (
            fieldValue !== null &&
            getInventoryFieldType(def.dataType) === 'select' &&
            !getInventorySelectOptions(def.dataType).some(
                (option) => option.value === fieldValue,
            )
        ) {
            throw new Error(`Unknown value for select field "${fieldName}".`);
        }
        entries[fieldName] = fieldValue;
    }
    return Object.keys(entries).length > 0 ? entries : null;
}

export async function createInventoryConfigAction(formData: FormData) {
    await auth(['admin']);

    const entityTypeName = formData.get('entityTypeName') as string;
    const label = formData.get('label') as string;
    const defaultTrackingType =
        (formData.get('defaultTrackingType') as string) || 'pieces';

    const id = await createInventoryConfig({
        entityTypeName,
        label,
        defaultTrackingType,
    });

    revalidatePath(KnownPages.Inventory);
    redirect(KnownPages.InventoryConfig(id));
}

export async function updateInventoryConfigAction(
    id: number,
    formData: FormData,
) {
    await auth(['admin']);

    const label = formData.get('label') as string;
    const defaultTrackingType =
        (formData.get('defaultTrackingType') as string) || 'pieces';
    const statusAttributeNameRaw = formData.get('statusAttributeName') as
        | string
        | null;
    const statusAttributeName =
        statusAttributeNameRaw && statusAttributeNameRaw !== noAttributeValue
            ? statusAttributeNameRaw
            : null;
    const emptyStatusValue = formOptionalText(formData, 'emptyStatusValue');
    const amountAttributeNameRaw = formData.get('amountAttributeName') as
        | string
        | null;
    const amountAttributeName =
        amountAttributeNameRaw && amountAttributeNameRaw !== noAttributeValue
            ? amountAttributeNameRaw
            : null;
    const lowCountThreshold = parseLowCountThreshold(
        formData.get('lowCountThreshold') as string | null,
    );

    await updateInventoryConfig({
        id,
        label,
        defaultTrackingType,
        statusAttributeName,
        emptyStatusValue,
        amountAttributeName,
        lowCountThreshold,
    });

    revalidatePath(KnownPages.InventoryConfig(id));
    revalidatePath(KnownPages.Inventory);
    redirect(KnownPages.InventoryConfig(id));
}

export async function deleteInventoryConfigAction(id: number) {
    await auth(['admin']);

    await deleteInventoryConfig(id);
    revalidatePath(KnownPages.Inventory);
    redirect(KnownPages.Inventory);
}

export async function createInventoryItemFieldDefinitionAction(
    inventoryConfigId: number,
    formData: FormData,
) {
    await auth(['admin']);

    const name = formData.get('name') as string;
    const label = formData.get('label') as string;
    const rawDataType = (formData.get('dataType') as string) || 'text';
    const required = formData.get('required') === 'true';
    const parsedSelectOptions = parseSelectOptionsInput(
        formData.get('selectOptions'),
    );

    const dataType =
        rawDataType === 'select'
            ? encodeSelectFieldDataType(parsedSelectOptions)
            : rawDataType;

    if (rawDataType === 'select' && parsedSelectOptions.length === 0) {
        throw new Error(
            'Select polje mora sadržavati barem jednu opciju (value|label).',
        );
    }

    await createInventoryItemFieldDefinition({
        inventoryConfigId,
        name,
        label,
        dataType,
        required,
    });

    revalidatePath(KnownPages.InventoryConfigEdit(inventoryConfigId));
}

export async function deleteInventoryItemFieldDefinitionAction(
    inventoryConfigId: number,
    fieldId: number,
) {
    await auth(['admin']);

    const fieldDefinitions =
        await getInventoryItemFieldDefinitions(inventoryConfigId);
    const fieldDefinition = fieldDefinitions.find((d) => d.id === fieldId);
    if (!fieldDefinition) {
        throw new Error(
            'Field definition does not belong to the specified inventory configuration.',
        );
    }

    await deleteInventoryItemFieldDefinition(fieldId);
    revalidatePath(KnownPages.InventoryConfigEdit(inventoryConfigId));
}

export async function createInventoryItemAction(
    inventoryConfigId: number,
    formData: FormData,
) {
    await auth(['admin']);

    const entityIdRaw = formData.get('entityId') as string;
    const entityId =
        entityIdRaw && entityIdRaw !== noEntityValue
            ? parseInt(entityIdRaw, 10)
            : null;
    const trackingType = (formData.get('trackingType') as string) || 'pieces';
    const serialNumber = parseSerialNumber(formData, trackingType);
    const quantity = parseQuantity(formText(formData, 'quantity'), 1, 1);
    const notes = formOptionalText(formData, 'notes');
    const lowCountThreshold = parseLowCountThreshold(
        formData.get('lowCountThreshold') as string | null,
    );

    const additionalFields = await collectAdditionalFields(
        inventoryConfigId,
        formData,
    );

    const createdItemId = await createInventoryItem({
        inventoryConfigId,
        entityId,
        trackingType,
        serialNumber,
        quantity,
        notes,
        lowCountThreshold,
        additionalFields,
    });
    const createdItem = await getInventoryItem(createdItemId);
    if (!createdItem) {
        throw new Error('Created item not found.');
    }
    const newState = getItemStateFromAdditionalFields(
        createdItem.additionalFields,
        createdItem.inventoryConfig.statusAttributeName,
    );
    await createInventoryItemEvent({
        inventoryItemId: createdItemId,
        action: 'created',
        previousQuantity: null,
        newQuantity: quantity,
        previousState: null,
        newState,
        notes,
    });

    revalidatePath(KnownPages.InventoryConfig(inventoryConfigId));
    redirect(KnownPages.InventoryConfig(inventoryConfigId));
}

export async function updateInventoryItemAction(
    inventoryConfigId: number,
    itemId: number,
    formData: FormData,
) {
    await auth(['admin']);

    const existingItem = await getInventoryItem(itemId);
    if (!existingItem) {
        throw new Error('Item not found.');
    }
    if (existingItem.inventoryConfigId !== inventoryConfigId) {
        throw new Error(
            'Item does not belong to the specified inventory configuration.',
        );
    }

    const entityIdRaw = formData.get('entityId') as string;
    const entityId =
        entityIdRaw && entityIdRaw !== noEntityValue
            ? parseInt(entityIdRaw, 10)
            : null;
    const trackingType = (formData.get('trackingType') as string) || 'pieces';
    const serialNumber = parseSerialNumber(formData, trackingType);
    const quantity = parseQuantity(
        formText(formData, 'quantity'),
        0,
        existingItem.quantity,
    );
    const notes = formOptionalText(formData, 'notes');
    const lowCountThreshold = parseLowCountThreshold(
        formData.get('lowCountThreshold') as string | null,
    );

    const additionalFields = await collectAdditionalFields(
        inventoryConfigId,
        formData,
        existingItem.additionalFields,
    );
    const nextAdditionalFields = additionalFields
        ? {
              ...(existingItem.additionalFields ?? {}),
              ...additionalFields,
          }
        : existingItem.additionalFields;

    await updateInventoryItem({
        id: itemId,
        entityId,
        trackingType,
        serialNumber,
        quantity,
        notes,
        lowCountThreshold,
        additionalFields: nextAdditionalFields,
    });

    const oldState = getItemStateFromAdditionalFields(
        existingItem.additionalFields,
        existingItem.inventoryConfig.statusAttributeName,
    );
    const nextState = getItemStateFromAdditionalFields(
        nextAdditionalFields,
        existingItem.inventoryConfig.statusAttributeName,
    );
    await createInventoryItemEvent({
        inventoryItemId: itemId,
        action: 'updated',
        previousQuantity: existingItem.quantity,
        newQuantity: quantity,
        previousState: oldState,
        newState: nextState,
        notes,
    });

    revalidatePath(KnownPages.InventoryConfig(inventoryConfigId));
    redirect(KnownPages.InventoryConfig(inventoryConfigId));
}

export async function deleteInventoryItemAction(
    inventoryConfigId: number,
    itemId: number,
) {
    await auth(['admin']);

    const item = await getInventoryItem(itemId);
    if (!item || item.inventoryConfigId !== inventoryConfigId) {
        throw new Error(
            'Item does not belong to the specified inventory configuration.',
        );
    }

    const previousState = getItemStateFromAdditionalFields(
        item.additionalFields,
        item.inventoryConfig.statusAttributeName,
    );

    await deleteInventoryItem(itemId, inventoryConfigId);
    await createInventoryItemEvent({
        inventoryItemId: itemId,
        action: 'deleted',
        previousQuantity: item.quantity,
        newQuantity: null,
        previousState,
        newState: null,
        notes: item.notes ?? null,
    });
    revalidatePath(KnownPages.InventoryConfig(inventoryConfigId));
}

export async function quickAdjustInventoryItemAction(
    inventoryConfigId: number,
    itemId: number,
    formData: FormData,
) {
    await auth(['admin']);

    const existingItem = await getInventoryItem(itemId);
    if (!existingItem) {
        throw new Error('Item not found.');
    }
    if (existingItem.inventoryConfigId !== inventoryConfigId) {
        throw new Error(
            'Item does not belong to the specified inventory configuration.',
        );
    }

    const nextQuantity = parseQuickActionQuantity(
        formData.get('quantity') as string,
    );
    const eventNotes = (formData.get('notes') as string) || null;
    const statusFieldName = existingItem.inventoryConfig.statusAttributeName;
    const nextStateRaw = (formData.get('state') as string) || '';
    const statusFieldDefinition = statusFieldName
        ? existingItem.inventoryConfig.fieldDefinitions.find(
              (field) => field.name === statusFieldName,
          )
        : undefined;
    const statusFieldOptions = statusFieldDefinition
        ? getInventorySelectOptions(statusFieldDefinition.dataType)
        : [];
    if (
        nextStateRaw.length > 0 &&
        statusFieldOptions.length > 0 &&
        !statusFieldOptions.some((option) => option.value === nextStateRaw)
    ) {
        throw new Error('Unknown status value.');
    }
    const nextStatus = parseInventoryFieldValue(
        statusFieldDefinition?.dataType ?? 'text',
        nextStateRaw,
    );
    const nextState = inventoryFieldText(nextStatus) || null;
    const previousState = getItemStateFromAdditionalFields(
        existingItem.additionalFields,
        statusFieldName,
    );

    const updates: {
        id: number;
        quantity?: number;
        additionalFields?: Record<string, unknown> | null;
    } = { id: itemId };

    const quantityChanged =
        nextQuantity !== null && nextQuantity !== existingItem.quantity;
    // A form without the status field says nothing about the status.
    const stateChanged =
        statusFieldName !== null &&
        formData.has('state') &&
        nextState !== previousState;
    const hasEventNotes = eventNotes !== null;

    if (!quantityChanged && !stateChanged && !hasEventNotes) {
        throw new Error(
            'Please provide at least one change: update quantity, change status, or add notes.',
        );
    }

    if (quantityChanged) {
        updates.quantity = nextQuantity;
    }
    if (statusFieldName && stateChanged) {
        const previousAdditionalFields =
            (existingItem.additionalFields as Record<string, unknown> | null) ??
            {};
        updates.additionalFields = {
            ...previousAdditionalFields,
            [statusFieldName]: nextStatus,
        };
    }

    if (quantityChanged || stateChanged) {
        await updateInventoryItem(updates);
    }

    await createInventoryItemEvent({
        inventoryItemId: itemId,
        action: 'quick-adjustment',
        previousQuantity: existingItem.quantity,
        newQuantity: nextQuantity ?? existingItem.quantity,
        previousState,
        newState: stateChanged ? nextState : previousState,
        notes: eventNotes,
    });

    revalidatePath(KnownPages.InventoryConfig(inventoryConfigId));
    revalidatePath(KnownPages.InventoryItem(inventoryConfigId, itemId));
}

export async function deleteInventoryItemEventAction(
    inventoryConfigId: number,
    itemId: number,
    eventId: number,
) {
    await auth(['admin']);

    const existingItem = await getInventoryItem(itemId);
    if (!existingItem || existingItem.inventoryConfigId !== inventoryConfigId) {
        throw new Error(
            'Item does not belong to the specified inventory configuration.',
        );
    }

    const eventDeleted = await deleteInventoryItemEvent(eventId, itemId);
    if (!eventDeleted) {
        throw new Error(
            'Event does not belong to the specified inventory item.',
        );
    }

    revalidatePath(KnownPages.InventoryItem(inventoryConfigId, itemId));
}
