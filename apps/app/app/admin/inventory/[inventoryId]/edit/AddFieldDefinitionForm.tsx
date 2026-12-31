'use client';

import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { Row } from '@gredice/ui/Row';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useMemo, useState } from 'react';
import { SubmitButton } from '../../../../../components/shared/SubmitButton';

export function AddFieldDefinitionForm({
    onSubmit,
    hasStatusField,
    hasAmountField,
}: {
    onSubmit: (formData: FormData) => Promise<void>;
    hasStatusField: boolean;
    hasAmountField: boolean;
}) {
    const [selectedDataType, setSelectedDataType] = useState('text');
    const showSelectOptions = selectedDataType === 'select';
    const statusSelectOptions = useMemo(
        () => ['new|Novo', 'opened|Otvoreno', 'used|Korišteno'].join('\n'),
        [],
    );

    return (
        <Card className="max-w-2xl">
            <Stack spacing={8} className="p-6">
                <Typography level="body1" semiBold>
                    Dodaj novo polje
                </Typography>
                <Stack spacing={2}>
                    <Typography level="body2" secondary>
                        Brze akcije za najčešća polja:
                    </Typography>
                    <Row spacing={2} className="flex-wrap">
                        <form action={onSubmit}>
                            <input type="hidden" name="name" value="status" />
                            <input type="hidden" name="label" value="Status" />
                            <input
                                type="hidden"
                                name="dataType"
                                value="select"
                            />
                            <input
                                type="hidden"
                                name="selectOptions"
                                value={statusSelectOptions}
                            />
                            <input
                                type="hidden"
                                name="required"
                                value="false"
                            />
                            <SubmitButton
                                variant="outlined"
                                disabled={hasStatusField}
                                className="w-fit"
                                pendingLabel="Dodavanje…"
                            >
                                Dodaj status atribut
                            </SubmitButton>
                        </form>
                        <form action={onSubmit}>
                            <input type="hidden" name="name" value="amount" />
                            <input
                                type="hidden"
                                name="label"
                                value="Količina"
                            />
                            <input
                                type="hidden"
                                name="dataType"
                                value="number"
                            />
                            <input
                                type="hidden"
                                name="required"
                                value="false"
                            />
                            <SubmitButton
                                variant="outlined"
                                disabled={hasAmountField}
                                className="w-fit"
                                pendingLabel="Dodavanje…"
                            >
                                Dodaj amount atribut
                            </SubmitButton>
                        </form>
                    </Row>
                </Stack>
                <form action={onSubmit}>
                    <Stack spacing={6}>
                        <Input
                            name="name"
                            label="Naziv polja"
                            placeholder="npr. expiryDate"
                            required
                        />
                        <Input
                            name="label"
                            label="Labela"
                            placeholder="npr. Rok trajanja"
                            required
                        />
                        <SelectItems
                            name="dataType"
                            label="Tip podatka"
                            items={[
                                { value: 'text', label: 'Tekst' },
                                { value: 'number', label: 'Broj' },
                                { value: 'date', label: 'Datum' },
                                { value: 'boolean', label: 'Da/Ne' },
                                { value: 'select', label: 'Odabir (select)' },
                            ]}
                            defaultValue="text"
                            onValueChange={setSelectedDataType}
                        />
                        {showSelectOptions && (
                            <label className="flex flex-col gap-1">
                                <Typography level="body2" semiBold>
                                    Select opcije
                                </Typography>
                                <textarea
                                    name="selectOptions"
                                    required
                                    rows={4}
                                    placeholder={'new|Novo\nopened|Otvoreno'}
                                    className="min-h-24 rounded-md border bg-field px-3 py-2 text-sm"
                                />
                                <Typography level="body3" secondary>
                                    Jedna opcija po retku u formatu{' '}
                                    <code>value|label</code>. Ako ne navedete
                                    label, koristi se value.
                                </Typography>
                            </label>
                        )}
                        <SelectItems
                            name="required"
                            label="Obavezno"
                            items={[
                                { value: 'false', label: 'Ne' },
                                { value: 'true', label: 'Da' },
                            ]}
                            defaultValue="false"
                        />
                        <SubmitButton
                            variant="solid"
                            className="w-fit"
                            pendingLabel="Dodavanje…"
                        >
                            Dodaj polje
                        </SubmitButton>
                    </Stack>
                </form>
            </Stack>
        </Card>
    );
}
