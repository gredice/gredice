'use server';

import {
    createInventoryItem,
    createInventoryItemEvent,
    getInventoryConfigByEntityTypeName,
    getInventoryItemsByConfig,
    updateInventoryItem,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { auth } from '../../../../lib/auth/auth';
import { formOptionalText, formText } from '../../../../lib/utils/formValues';
import { KnownPages } from '../../../../src/KnownPages';
import { inventoryFieldText } from '../../inventory/inventoryItemFields';

/**
 * Saves the stock card of a record and adds a changed quantity to the stock
 * history. A record can have several items, so only the one the card showed is
 * changed. `shownItemId` is null when the card showed none.
 */
export async function saveEntityInventory(
    entityTypeName: string,
    entityId: number,
    shownItemId: number | null,
    formData: FormData,
) {
    await auth(['admin']);

    // Read again: the page may have been open while the stock changed.
    const config = await getInventoryConfigByEntityTypeName(entityTypeName);
    const items = config ? await getInventoryItemsByConfig(config.id) : [];
    const recordItems = items.filter((item) => item.entityId === entityId);
    const item = recordItems.find(({ id }) => id === shownItemId);
    if (!config || (shownItemId !== null && !item)) {
        return {
            success: false,
            message: 'Ova zaliha više ne postoji. Osvježi stranicu.',
        } as const;
    }
    if (!item && recordItems.length > 0) {
        return {
            success: false,
            message:
                'Za ovaj zapis je u međuvremenu dodana zaliha. Osvježi stranicu.',
        } as const;
    }

    const typedQuantity = Number.parseInt(formText(formData, 'quantity'), 10);
    const openedQuantity = Number.parseInt(
        formText(formData, 'openedQuantity'),
        10,
    );
    const typedNotes = formOptionalText(formData, 'notes');
    const savedQuantity = item?.quantity ?? 0;
    const savedNotes = item?.notes?.trim() || null;
    // What the admin did not touch says nothing about the stock now.
    const quantity =
        typedQuantity >= 0 && typedQuantity !== openedQuantity
            ? typedQuantity
            : savedQuantity;
    const notes =
        typedNotes === formOptionalText(formData, 'openedNotes')
            ? savedNotes
            : typedNotes;

    if (!item) {
        const inventoryItemId = await createInventoryItem({
            inventoryConfigId: config.id,
            entityId,
            trackingType: config.defaultTrackingType,
            quantity,
            notes,
        });
        await createInventoryItemEvent({
            inventoryItemId,
            action: 'created',
            previousQuantity: null,
            newQuantity: quantity,
            previousState: null,
            newState: null,
            notes,
        });
    } else if (quantity !== savedQuantity) {
        const state = config.statusAttributeName
            ? inventoryFieldText(
                  item.additionalFields?.[config.statusAttributeName],
              ) || null
            : null;
        await updateInventoryItem({ id: item.id, quantity, notes });
        await createInventoryItemEvent({
            inventoryItemId: item.id,
            action: 'updated',
            previousQuantity: savedQuantity,
            newQuantity: quantity,
            previousState: state,
            newState: state,
            notes,
        });
        revalidatePath(KnownPages.InventoryItem(config.id, item.id));
    } else if (notes !== savedNotes) {
        await updateInventoryItem({ id: item.id, notes });
        revalidatePath(KnownPages.InventoryItem(config.id, item.id));
    }

    revalidatePath(KnownPages.DirectoryEntity(entityTypeName, entityId));
    revalidatePath(KnownPages.InventoryConfig(config.id));
    return { success: true, message: null } as const;
}
