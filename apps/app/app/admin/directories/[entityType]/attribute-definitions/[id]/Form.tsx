'use client';

import type { getAttributeDefinition } from '@gredice/storage';
import { Checkbox } from '@gredice/ui/Checkbox';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { type ChangeEvent, useState } from 'react';
import { FieldSaveError } from '../../../../../../components/shared/attributes/FieldSaveError';
import { useChangeSaver } from '../../../../../../components/shared/attributes/useChangeSaver';
import { upsertAttributeDefinition } from '../../../../../(actions)/definitionActions';
import {
    attributeDataTypeItems,
    buildRangeDataType,
    getAttributeDataTypeLabel,
    parseRangeDataType,
} from '../AttributeDataTypes';

type GetAttributeDefinition = Exclude<
    Awaited<ReturnType<typeof getAttributeDefinition>>,
    undefined
>;

export function FormInput({
    definition,
    name,
    label,
    value,
    placeholder,
}: {
    definition: GetAttributeDefinition;
    name: string;
    label: string;
    value: string;
    placeholder?: string;
}) {
    const [internalValue, setValue] = useState(value);
    const { error, save } = useChangeSaver(value);
    const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
        setValue(e.target.value);
    const handleBlur = () =>
        save(internalValue, () =>
            upsertAttributeDefinition({
                id: definition.id,
                [name]:
                    typeof internalValue === 'string' &&
                    internalValue.length > 0
                        ? internalValue
                        : null,
            }),
        );
    return (
        <div className="space-y-1">
            <Input
                name={name}
                value={internalValue}
                label={label}
                onChange={handleChange}
                onBlur={handleBlur}
                placeholder={placeholder}
            />
            <FieldSaveError error={error} />
        </div>
    );
}

export function FormDataTypeSelect({
    definition,
    value,
}: {
    definition: GetAttributeDefinition;
    value: string;
}) {
    const isInitialRangeDataType =
        value === 'range' || value.startsWith('range|');
    const [selectedDataType, setSelectedDataType] = useState(
        isInitialRangeDataType ? 'range' : value,
    );
    const parsedRangeDataType = parseRangeDataType(value);
    const [rangeMinValue, setRangeMinValue] = useState(parsedRangeDataType.min);
    const [rangeMaxValue, setRangeMaxValue] = useState(parsedRangeDataType.max);
    // A plain `range` has no stored limits, so compare the limits as shown.
    const { error, save } = useChangeSaver(
        isInitialRangeDataType
            ? buildRangeDataType(rangeMinValue, rangeMaxValue)
            : value,
    );
    const isRangeDataType = selectedDataType === 'range';

    const saveDataType = (nextValue: string) => {
        const dataType =
            nextValue === 'range'
                ? buildRangeDataType(rangeMinValue, rangeMaxValue)
                : nextValue;
        return save(dataType, () =>
            upsertAttributeDefinition({ id: definition.id, dataType }),
        );
    };

    const handleValueChange = (nextValue: string) => {
        setSelectedDataType(nextValue);
        return saveDataType(nextValue);
    };

    const items = attributeDataTypeItems.some(
        (item) => item.value === selectedDataType,
    )
        ? attributeDataTypeItems
        : [
              ...attributeDataTypeItems,
              {
                  value: selectedDataType,
                  label: getAttributeDataTypeLabel(selectedDataType),
              },
          ];

    return (
        <Stack spacing={2} className="grow">
            <SelectItems
                label="Tip podatka"
                value={selectedDataType}
                onValueChange={handleValueChange}
                items={items}
                placeholder={getAttributeDataTypeLabel(value)}
            />
            {isRangeDataType && (
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                    <Input
                        type="number"
                        label="Minimalna vrijednost"
                        value={rangeMinValue}
                        onChange={(event) =>
                            setRangeMinValue(event.target.value)
                        }
                        onBlur={() => saveDataType('range')}
                        fullWidth
                    />
                    <Input
                        type="number"
                        label="Maksimalna vrijednost"
                        value={rangeMaxValue}
                        onChange={(event) =>
                            setRangeMaxValue(event.target.value)
                        }
                        onBlur={() => saveDataType('range')}
                        fullWidth
                    />
                </div>
            )}
            <FieldSaveError error={error} />
        </Stack>
    );
}

export function FormCheckbox({
    definition,
    name,
    label,
    value,
}: {
    definition: GetAttributeDefinition;
    name: string;
    label: string;
    value?: string;
}) {
    const [internalValue, setValue] = useState(value === 'true');
    const { error, save } = useChangeSaver(value ?? 'false');
    const handleOnCheckedChange = (checked: boolean) => {
        setValue(checked);
        return save(String(checked), () =>
            upsertAttributeDefinition({ id: definition.id, [name]: checked }),
        );
    };
    return (
        <div className="space-y-1">
            <Checkbox
                name={name}
                checked={internalValue}
                label={label}
                onCheckedChange={handleOnCheckedChange}
            />
            <FieldSaveError error={error} />
        </div>
    );
}
