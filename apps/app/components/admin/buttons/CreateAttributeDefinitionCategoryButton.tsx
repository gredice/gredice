'use client';

import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { Add } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { unstable_rethrow } from 'next/navigation';
import { type FormEvent, useState, useTransition } from 'react';
import { createAttributeDefinitionCategoryFromForm } from '../../../app/(actions)/definitionActions';
import { SubmitButton } from '../../shared/SubmitButton';

export function CreateAttributeDefinitionCategoryButton({
    entityTypeName,
}: {
    entityTypeName: string;
}) {
    const [open, setOpen] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSaving, startSaving] = useTransition();

    // With `action` React would empty both fields after a refusal.
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        setError(null);
        startSaving(async () => {
            try {
                const result = await createAttributeDefinitionCategoryFromForm(
                    entityTypeName,
                    formData,
                );
                setError(result.message);
                setOpen(!result.success);
            } catch (caught) {
                unstable_rethrow(caught);
                console.error('Creating the attribute category failed', {
                    entityTypeName,
                    error: caught,
                });
                setError(
                    'Kategorija nije spremljena. Osvježi stranicu i pokušaj ponovno.',
                );
            }
        });
    }

    return (
        <Modal
            dismissible={!isSaving}
            open={open}
            onOpenChange={(nextOpen) => {
                setError(null);
                setOpen(nextOpen);
            }}
            trigger={
                <IconButton variant="plain" title="Dodaj kategoriju">
                    <Add className="size-5" />
                </IconButton>
            }
            title="Nova definicija"
        >
            <Stack spacing={4}>
                <Stack spacing={2}>
                    <Typography level="h5">Nova kategorija</Typography>
                    <Typography level="body2">
                        Unesite podatke za kategoriju.
                    </Typography>
                </Stack>
                <form onSubmit={handleSubmit}>
                    <Stack spacing={8}>
                        <Stack spacing={2}>
                            <Input name="name" label="Naziv" required />
                            <Input name="label" label="Labela" required />
                            {error ? (
                                <Typography
                                    level="body3"
                                    color="danger"
                                    role="alert"
                                >
                                    {error}
                                </Typography>
                            ) : null}
                        </Stack>
                        <SubmitButton
                            variant="solid"
                            loading={isSaving}
                            pendingLabel="Kreiranje…"
                        >
                            Kreiraj
                        </SubmitButton>
                    </Stack>
                </form>
            </Stack>
        </Modal>
    );
}
