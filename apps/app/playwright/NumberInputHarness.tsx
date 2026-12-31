import type { SelectAttributeDefinition } from '@gredice/storage';
import { useState } from 'react';
import { JsonInput } from '../components/shared/attributes/typed/JsonInput';
import { NumberInput } from '../components/shared/attributes/typed/NumberInput';

const spacing: SelectAttributeDefinition = {
    id: 1,
    category: 'information',
    name: 'spacing',
    label: 'Razmak',
    description: null,
    entityTypeName: 'plant',
    dataType: 'number',
    defaultValue: null,
    unit: 'cm',
    order: null,
    multiple: false,
    required: false,
    display: false,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    isDeleted: false,
};

/** Lists every value the field passes on for saving, in order. */
export function NumberInputHarness({
    isNested = false,
    value,
}: {
    isNested?: boolean;
    value: string | null;
}) {
    const [saved, setSaved] = useState<(string | null)[]>([]);

    function save(newValue: string | null) {
        setSaved((current) => [...current, newValue]);
    }

    return (
        <>
            {isNested ? (
                <JsonInput
                    value={value}
                    onChange={save}
                    schema={{ width: 'number', depth: 'number' }}
                />
            ) : (
                <NumberInput
                    attributeDefinition={spacing}
                    value={value}
                    onChange={save}
                />
            )}
            <output>{JSON.stringify(saved)}</output>
        </>
    );
}
