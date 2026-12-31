'use client';

import type {
    SelectAttributeDefinition,
    SelectAttributeDefinitionCategory,
} from '@gredice/storage';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { unstable_rethrow } from 'next/navigation';
import { useState, useTransition } from 'react';
import { upsertAttributeDefinition } from '../../../../../(actions)/definitionActions';

export function FormCategorySelect({
    definition,
    categories,
}: {
    definition: Pick<SelectAttributeDefinition, 'id' | 'category'>;
    categories: Pick<SelectAttributeDefinitionCategory, 'name' | 'label'>[];
}) {
    const [category, setCategory] = useState(definition.category);
    const [savedCategory, setSavedCategory] = useState(definition.category);
    const [error, setError] = useState<string | null>(null);
    const [isSaving, startSaving] = useTransition();

    const items = categories.map(({ name, label }) => ({ value: name, label }));
    if (!items.some(({ value }) => value === category)) {
        items.unshift({ value: category, label: `${category} (ne postoji)` });
    }

    function save(nextCategory: string) {
        if (nextCategory === savedCategory) {
            return;
        }

        setCategory(nextCategory);
        setError(null);
        startSaving(async () => {
            try {
                const { message } = await upsertAttributeDefinition({
                    id: definition.id,
                    category: nextCategory,
                });
                if (message) {
                    setCategory(savedCategory);
                    setError(message);
                    return;
                }
                setSavedCategory(nextCategory);
            } catch (caught) {
                unstable_rethrow(caught);
                console.error('Saving the attribute category failed', {
                    attributeDefinitionId: definition.id,
                    error: caught,
                });
                setCategory(savedCategory);
                setError(
                    'Kategorija nije spremljena. Osvježi stranicu i pokušaj ponovno.',
                );
            }
        });
    }

    return (
        <Stack spacing={1} className="w-full max-w-xs">
            <SelectItems
                name="category"
                label="Kategorija"
                value={category}
                onValueChange={save}
                items={items}
                disabled={isSaving}
            />
            {error ? (
                <Typography level="body3" color="danger" role="alert">
                    {error}
                </Typography>
            ) : null}
        </Stack>
    );
}
