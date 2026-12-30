import { SelectItems } from '@gredice/ui/SelectItems';
import {
    getInventoryFieldType,
    getInventorySelectOptions,
} from '../../../../../lib/inventoryFieldTypes';
import { inventoryFieldText } from '../../inventoryItemFields';

const yesNoOptions = [
    { value: 'true', label: 'Da' },
    { value: 'false', label: 'Ne' },
];

/**
 * A choice or yes/no field that the stock list defines. Without a value it
 * starts unset, so saving the form cannot pick the first option on its own.
 */
export function InventoryChoiceField({
    dataType,
    label,
    name,
    required,
    value,
}: {
    dataType: string;
    label: string;
    name: string;
    required?: boolean;
    value?: unknown;
}) {
    const options =
        getInventoryFieldType(dataType) === 'boolean'
            ? yesNoOptions
            : getInventorySelectOptions(dataType);
    // A required choice nobody can make would block saving the whole form.
    if (options.length === 0) {
        return null;
    }

    const savedText = inventoryFieldText(value);

    return (
        <SelectItems
            // A select ignores a later default. Without a new one, the edit form
            // would put back a status just changed in the form below it.
            key={savedText}
            name={name}
            label={label}
            items={[{ value: '', label: '- Nije odabrano -' }, ...options]}
            defaultValue={savedText}
            required={required}
        />
    );
}
