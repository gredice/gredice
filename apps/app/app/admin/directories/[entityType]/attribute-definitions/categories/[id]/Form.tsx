'use client';

import type { getAttributeDefinitionCategories } from '@gredice/storage';
import { Input } from '@gredice/ui/Input';
import { type ChangeEvent, useState } from 'react';
import { FieldSaveError } from '../../../../../../../components/shared/attributes/FieldSaveError';
import { useChangeSaver } from '../../../../../../../components/shared/attributes/useChangeSaver';
import { upsertAttributeDefinitionCategory } from '../../../../../../(actions)/definitionActions';

type GetAttributeDefinitionCategory = Exclude<
    Awaited<ReturnType<typeof getAttributeDefinitionCategories>>[0],
    undefined
>;

export function FormInput({
    category,
    name,
    label,
    value,
}: {
    category: GetAttributeDefinitionCategory;
    name: string;
    label: string;
    value: string;
}) {
    const [internalValue, setValue] = useState(value);
    const { error, save } = useChangeSaver(value);
    const handleChange = (e: ChangeEvent<HTMLInputElement>) =>
        setValue(e.target.value);
    const handleBlur = () =>
        save(internalValue, () =>
            upsertAttributeDefinitionCategory({
                id: category.id,
                [name]: internalValue,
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
            />
            <FieldSaveError error={error} />
        </div>
    );
}
