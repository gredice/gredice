import { getInventoryFieldType } from '../../../lib/inventoryFieldTypes';

/** The text a form field starts with. A value that was never set is empty. */
export function inventoryFieldText(value: unknown) {
    return typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean'
        ? String(value)
        : '';
}

/** The value to save for the text of a form field, null when it is empty. */
export function parseInventoryFieldValue(dataType: string, text: string) {
    if (!text.trim()) {
        return null;
    }

    const fieldType = getInventoryFieldType(dataType);
    if (fieldType === 'number') {
        const number = Number(text);
        return Number.isFinite(number) ? number : text;
    }

    return fieldType === 'boolean' ? text === 'true' : text;
}
