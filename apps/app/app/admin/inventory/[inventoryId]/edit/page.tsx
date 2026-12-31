import { croatianPlural } from '@gredice/js/i18n';
import {
    getInventoryConfig,
    getInventoryStatusItemsByConfigIds,
} from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Card } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { notFound } from 'next/navigation';
import { AdminPageHeader } from '../../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { ConfirmActionButton } from '../../../../../components/shared/ConfirmActionButton';
import { SubmitButton } from '../../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../../components/shared/UnsavedChangesGuard';
import { auth } from '../../../../../lib/auth/auth';
import {
    getInventoryFieldType,
    getInventorySelectOptions,
} from '../../../../../lib/inventoryFieldTypes';
import { KnownPages } from '../../../../../src/KnownPages';
import {
    createInventoryItemFieldDefinitionAction,
    deleteInventoryConfigAction,
    deleteInventoryItemFieldDefinitionAction,
    updateInventoryConfigAction,
} from '../../../../(actions)/inventoryActions';
import { AddFieldDefinitionForm } from './AddFieldDefinitionForm';
import { DeleteFieldDefinitionButton } from './DeleteFieldDefinitionButton';

export const dynamic = 'force-dynamic';
const noAttributeValue = 'none';

export default async function EditInventoryConfigPage({
    params,
}: {
    params: Promise<{ inventoryId: string }>;
}) {
    await auth(['admin']);

    const { inventoryId } = await params;
    const id = parseInt(inventoryId, 10);

    const config = await getInventoryConfig(id);
    if (!config) {
        notFound();
    }
    const items = await getInventoryStatusItemsByConfigIds([id]);
    const itemNoun = croatianPlural(items.length, {
        one: 'stavku',
        few: 'stavke',
        many: 'stavki',
    });
    const lostOnDelete =
        items.length > 0
            ? `Zaliha sadrži ${items.length} ${itemNoun}. Brisanjem nestaje i njezin sadržaj.`
            : 'Zaliha nema stavki.';

    const attributeItems = [
        { value: noAttributeValue, label: '- Nije odabrano -' },
        ...config.fieldDefinitions.map((field) => ({
            value: field.name,
            label: field.label,
        })),
    ];
    if (
        config.statusAttributeName &&
        !attributeItems.some(
            (item) => item.value === config.statusAttributeName,
        )
    ) {
        attributeItems.push({
            value: config.statusAttributeName,
            label: `${config.statusAttributeName} (postojeće)`,
        });
    }
    if (
        config.amountAttributeName &&
        !attributeItems.some(
            (item) => item.value === config.amountAttributeName,
        )
    ) {
        attributeItems.push({
            value: config.amountAttributeName,
            label: `${config.amountAttributeName} (postojeće)`,
        });
    }
    const hasStatusField = config.fieldDefinitions.some(
        (field) => field.name === 'status',
    );
    const hasAmountField = config.fieldDefinitions.some(
        (field) => field.name === 'amount',
    );

    const updateConfigBound = updateInventoryConfigAction.bind(null, id);
    const deleteConfigBound = deleteInventoryConfigAction.bind(null, id);
    const createFieldBound = createInventoryItemFieldDefinitionAction.bind(
        null,
        id,
    );

    return (
        <Stack spacing={8}>
            <AdminPageHeader
                breadcrumbs={
                    <Breadcrumbs
                        items={[
                            {
                                label: <AdminBreadcrumbLevelSelector />,
                            },
                            {
                                label: config.label,
                                href: KnownPages.InventoryConfig(id),
                            },
                            { label: 'Uredi' },
                        ]}
                    />
                }
                heading="Uredi zalihu"
            />

            <Typography level="h2" className="text-2xl" semiBold>
                Uredi zalihu
            </Typography>

            <Card className="max-w-2xl">
                <Stack spacing={8} className="p-6">
                    <form action={updateConfigBound}>
                        <UnsavedChangesGuard />
                        <Stack spacing={8}>
                            <Stack spacing={6}>
                                <Input
                                    name="label"
                                    label="Naziv zalihe"
                                    defaultValue={config.label}
                                    required
                                />
                                <SelectItems
                                    name="defaultTrackingType"
                                    label="Zadani način praćenja"
                                    items={[
                                        {
                                            value: 'pieces',
                                            label: 'Komadi',
                                        },
                                        {
                                            value: 'serialNumber',
                                            label: 'Serijski broj',
                                        },
                                    ]}
                                    defaultValue={config.defaultTrackingType}
                                />
                                <SelectItems
                                    name="statusAttributeName"
                                    label="Atribut statusa (opcionalno)"
                                    items={attributeItems}
                                    defaultValue={
                                        config.statusAttributeName ??
                                        noAttributeValue
                                    }
                                    helperText="Polje stavke zalihe koje definira status stavke"
                                />
                                <Input
                                    name="emptyStatusValue"
                                    label="Vrijednost praznog statusa (opcionalno)"
                                    defaultValue={config.emptyStatusValue ?? ''}
                                    helperText="Vrijednost koja označava praznu stavku i automatski smanjuje zalihu"
                                />
                                <SelectItems
                                    name="amountAttributeName"
                                    label="Atribut količine (opcionalno)"
                                    items={attributeItems}
                                    defaultValue={
                                        config.amountAttributeName ??
                                        noAttributeValue
                                    }
                                    helperText="Polje stavke zalihe koje doprinosi izračunu ukupne količine"
                                />
                                <Input
                                    name="lowCountThreshold"
                                    label="Niska količina (opcionalno)"
                                    type="number"
                                    min={0}
                                    defaultValue={
                                        config.lowCountThreshold?.toString() ??
                                        ''
                                    }
                                    helperText="Prikaži indikator niske zalihe kada je količina manja ili jednaka ovoj vrijednosti"
                                />
                            </Stack>
                            <SubmitButton
                                variant="solid"
                                className="w-fit"
                                pendingLabel="Spremanje…"
                            >
                                Spremi promjene
                            </SubmitButton>
                        </Stack>
                    </form>
                </Stack>
            </Card>

            <Stack spacing={4}>
                <Typography level="h3" semiBold>
                    Dodatna polja
                </Typography>
                <Typography level="body1" secondary>
                    Konfigurirajte dodatna polja za stavke zalihe (npr. rok
                    trajanja, serija).
                </Typography>

                {config.fieldDefinitions.length > 0 && (
                    <Card className="max-w-2xl">
                        <Stack spacing={0}>
                            {config.fieldDefinitions.map((field, index) => {
                                const fieldType = getInventoryFieldType(
                                    field.dataType,
                                );
                                const selectOptions =
                                    fieldType === 'select'
                                        ? getInventorySelectOptions(
                                              field.dataType,
                                          )
                                        : [];

                                return (
                                    <div
                                        key={field.id}
                                        className={`flex items-center justify-between p-4 ${index < config.fieldDefinitions.length - 1 ? 'border-b' : ''}`}
                                    >
                                        <Stack spacing={0}>
                                            <Typography level="body1" semiBold>
                                                {field.label}
                                            </Typography>
                                            <Typography level="body2" secondary>
                                                {field.name} · {fieldType}
                                                {field.required
                                                    ? ' · Obavezno'
                                                    : ''}
                                                {selectOptions.length > 0
                                                    ? ` · ${selectOptions
                                                          .map(
                                                              (option) =>
                                                                  `${option.value}:${option.label}`,
                                                          )
                                                          .join(', ')}`
                                                    : ''}
                                            </Typography>
                                        </Stack>
                                        <DeleteFieldDefinitionButton
                                            inventoryConfigId={id}
                                            fieldId={field.id}
                                            onDelete={
                                                deleteInventoryItemFieldDefinitionAction
                                            }
                                        />
                                    </div>
                                );
                            })}
                        </Stack>
                    </Card>
                )}

                <AddFieldDefinitionForm
                    onSubmit={createFieldBound}
                    hasStatusField={hasStatusField}
                    hasAmountField={hasAmountField}
                />
            </Stack>

            <Stack spacing={4}>
                <Typography level="h3" semiBold>
                    Opasna zona
                </Typography>
                <ConfirmActionButton
                    action={deleteConfigBound}
                    variant="solid"
                    color="danger"
                    className="w-fit"
                    dialogTitle="Brisanje zalihe"
                    question={`Obrisati zalihu „${config.label}”?`}
                    explanation={`${lostOnDelete} To se ne može poništiti.`}
                    confirmLabel="Obriši zalihu"
                >
                    Obriši zalihu
                </ConfirmActionButton>
            </Stack>
        </Stack>
    );
}
