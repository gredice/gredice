import {
    getEntitiesRaw,
    getEntityDisplayLabels,
    getInventoryItem,
    getInventoryItemEvents,
} from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Input } from '@gredice/ui/Input';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { notFound } from 'next/navigation';
import { AdminPageHeader } from '../../../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { AdminPageTitle } from '../../../../../../components/admin/navigation/AdminPageTitle';
import { SubmitButton } from '../../../../../../components/shared/SubmitButton';
import { UnsavedChangesGuard } from '../../../../../../components/shared/UnsavedChangesGuard';
import { auth } from '../../../../../../lib/auth/auth';
import {
    getInventoryFieldType,
    getInventorySelectOptions,
} from '../../../../../../lib/inventoryFieldTypes';
import { KnownPages } from '../../../../../../src/KnownPages';
import {
    quickAdjustInventoryItemAction,
    updateInventoryItemAction,
} from '../../../../../(actions)/inventoryActions';
import { inventoryFieldText } from '../../../inventoryItemFields';
import { isInventoryItemOrphaned } from '../../inventoryStatus';
import { InventoryChoiceField } from '../InventoryChoiceField';
import { DeleteInventoryItemEventButton } from './DeleteInventoryItemEventButton';

export const dynamic = 'force-dynamic';
const noEntityValue = 'none';

export default async function InventoryItemPage({
    params,
}: {
    params: Promise<{ inventoryId: string; itemId: string }>;
}) {
    await auth(['admin']);

    const { inventoryId, itemId } = await params;
    const inventoryConfigId = parseInt(inventoryId, 10);
    const id = parseInt(itemId, 10);

    const item = await getInventoryItem(id);
    if (!item || item.inventoryConfigId !== inventoryConfigId) {
        notFound();
    }
    const events = await getInventoryItemEvents(id);

    const config = item.inventoryConfig;
    const entities = await getEntitiesRaw(config.entityTypeName, 'published');
    const entityItems = [
        { value: noEntityValue, label: '- Bez entiteta -' },
        ...entities.map((entity) => {
            const nameAttr = entity.attributes.find(
                (a) =>
                    a.attributeDefinition.name === 'name' ||
                    a.attributeDefinition.name === 'label',
            );
            const label = nameAttr?.value ?? `Entitet #${entity.id}`;
            return {
                value: entity.id.toString(),
                label,
            };
        }),
    ];
    const entityId = item.entityId;
    const isOrphaned = isInventoryItemOrphaned(item);
    if (
        entityId &&
        !entityItems.some(
            (entityItem) => entityItem.value === entityId.toString(),
        )
    ) {
        // Keep the current reference selectable so saving any other field does
        // not silently re-point the item at a different entity.
        const [linkedEntity] = await getEntityDisplayLabels([entityId]);
        let label = linkedEntity?.label ?? `Entitet #${entityId}`;
        if (isOrphaned) {
            label += ' (obrisano)';
        } else if (item.entity?.state === 'draft') {
            label += ' (Nacrt)';
        }
        entityItems.splice(1, 0, {
            value: entityId.toString(),
            label,
        });
    }
    const entityLabel = entityId
        ? entityItems.find(
              (entityItem) => entityItem.value === entityId.toString(),
          )?.label
        : null;
    const itemTitle = entityLabel
        ? `${entityLabel} - stavka #${id}`
        : `Stavka #${id}`;

    const additionalFields = item.additionalFields ?? {};
    // An item keeps its serial number after its list switches to pieces.
    const usesSerialNumber =
        config.defaultTrackingType === 'serialNumber' ||
        item.trackingType === 'serialNumber';
    const trackingTypeItems = usesSerialNumber
        ? [
              {
                  value: 'pieces',
                  label: 'Komadi',
              },
              {
                  value: 'serialNumber',
                  label: 'Serijski broj',
              },
          ]
        : [
              {
                  value: 'pieces',
                  label: 'Komadi',
              },
          ];
    const trackingTypeDefault = usesSerialNumber ? item.trackingType : 'pieces';

    const updateItemBound = updateInventoryItemAction.bind(
        null,
        inventoryConfigId,
        id,
    );
    const quickAdjustItemBound = quickAdjustInventoryItemAction.bind(
        null,
        inventoryConfigId,
        id,
    );
    const statusAttributeName = config.statusAttributeName;
    const statusFieldDefinition = statusAttributeName
        ? config.fieldDefinitions.find(
              (field) => field.name === statusAttributeName,
          )
        : undefined;
    const statusDataType = statusFieldDefinition?.dataType ?? 'text';
    const isStatusChoice =
        getInventoryFieldType(statusDataType) === 'boolean' ||
        getInventorySelectOptions(statusDataType).length > 0;
    const currentState = statusAttributeName
        ? additionalFields[statusAttributeName]
        : null;

    return (
        <Stack spacing={8}>
            <AdminPageTitle title={itemTitle} />
            <AdminPageHeader
                breadcrumbs={
                    <Breadcrumbs
                        items={[
                            {
                                label: <AdminBreadcrumbLevelSelector />,
                            },
                            {
                                label: config.label,
                                href: KnownPages.InventoryConfig(
                                    inventoryConfigId,
                                ),
                            },
                            { label: `Stavka #${id}` },
                        ]}
                    />
                }
                heading={`Uredi stavku #${id}`}
            />

            <Typography level="h2" className="text-2xl" semiBold>
                Uredi stavku #{id}
            </Typography>

            <Card className="max-w-2xl">
                <Stack spacing={8} className="p-6">
                    <form action={updateItemBound}>
                        <UnsavedChangesGuard />
                        <Stack spacing={8}>
                            <Stack spacing={6}>
                                <SelectItems
                                    name="entityId"
                                    label="Entitet (opcionalno)"
                                    items={entityItems}
                                    defaultValue={
                                        item.entityId?.toString() ??
                                        noEntityValue
                                    }
                                />
                                {isOrphaned ? (
                                    <Typography
                                        level="body2"
                                        className="text-amber-600"
                                    >
                                        Entitet ove stavke nije dostupan
                                        (obrisan je ili ne postoji). Stavka je
                                        zadržana - odaberi drugi entitet ili
                                        obriši stavku.
                                    </Typography>
                                ) : null}
                                <SelectItems
                                    name="trackingType"
                                    label="Način praćenja"
                                    items={trackingTypeItems}
                                    defaultValue={trackingTypeDefault}
                                />
                                {usesSerialNumber && (
                                    <Input
                                        name="serialNumber"
                                        label="Serijski broj (opcionalno)"
                                        defaultValue={item.serialNumber ?? ''}
                                    />
                                )}
                                <Input
                                    // An open field ignores a later default.
                                    // Without a new key this form would put
                                    // back what the quick form just changed.
                                    key={item.quantity}
                                    name="quantity"
                                    label="Količina"
                                    type="number"
                                    defaultValue={item.quantity.toString()}
                                    min={0}
                                    required
                                />
                                <Input
                                    name="notes"
                                    label="Bilješke (opcionalno)"
                                    defaultValue={item.notes ?? ''}
                                />
                                <Input
                                    name="lowCountThreshold"
                                    label="Niska količina (opcionalno)"
                                    type="number"
                                    min={0}
                                    defaultValue={
                                        item.lowCountThreshold?.toString() ?? ''
                                    }
                                    helperText="Ako nije definirano, koristi se postavka tipa entiteta."
                                />

                                {config.fieldDefinitions.length > 0 && (
                                    <Stack spacing={6}>
                                        <Typography level="body1" semiBold>
                                            Dodatna polja
                                        </Typography>
                                        {config.fieldDefinitions.map(
                                            (field) => {
                                                const fieldValue =
                                                    additionalFields[
                                                        field.name
                                                    ];
                                                const fieldType =
                                                    getInventoryFieldType(
                                                        field.dataType,
                                                    );

                                                if (
                                                    fieldType === 'boolean' ||
                                                    fieldType === 'select'
                                                ) {
                                                    return (
                                                        <InventoryChoiceField
                                                            key={field.id}
                                                            name={`field_${field.name}`}
                                                            label={field.label}
                                                            dataType={
                                                                field.dataType
                                                            }
                                                            required={
                                                                field.required
                                                            }
                                                            value={fieldValue}
                                                        />
                                                    );
                                                }

                                                const savedText =
                                                    inventoryFieldText(
                                                        fieldValue,
                                                    );
                                                return (
                                                    <Input
                                                        // The status can be
                                                        // plain text as well.
                                                        key={`${field.id}-${savedText}`}
                                                        name={`field_${field.name}`}
                                                        label={field.label}
                                                        type={
                                                            fieldType ===
                                                            'number'
                                                                ? 'number'
                                                                : fieldType ===
                                                                    'date'
                                                                  ? 'date'
                                                                  : 'text'
                                                        }
                                                        defaultValue={savedText}
                                                        required={
                                                            field.required
                                                        }
                                                    />
                                                );
                                            },
                                        )}
                                    </Stack>
                                )}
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

            <Card className="max-w-2xl">
                <Stack spacing={8} className="p-6">
                    <Typography level="h3" semiBold>
                        Brza promjena stanja/količine
                    </Typography>
                    <form action={quickAdjustItemBound}>
                        <Stack spacing={6}>
                            {/* Own ids: the form above has the same names. */}
                            <Input
                                id="quick-quantity"
                                name="quantity"
                                label="Nova količina (opcionalno)"
                                type="number"
                                min={0}
                                defaultValue={item.quantity.toString()}
                            />
                            {statusAttributeName &&
                                (isStatusChoice ? (
                                    <InventoryChoiceField
                                        name="state"
                                        label="Novo stanje (opcionalno)"
                                        dataType={statusDataType}
                                        value={currentState}
                                    />
                                ) : (
                                    <Input
                                        name="state"
                                        label="Novo stanje (opcionalno)"
                                        defaultValue={inventoryFieldText(
                                            currentState,
                                        )}
                                    />
                                ))}
                            <Input
                                id="quick-notes"
                                name="notes"
                                label="Napomena događaja (opcionalno)"
                            />
                            <SubmitButton
                                variant="solid"
                                className="w-fit"
                                pendingLabel="Dodavanje…"
                            >
                                Dodaj događaj
                            </SubmitButton>
                        </Stack>
                    </form>
                </Stack>
            </Card>

            <Card>
                <Stack spacing={4} className="p-6 pb-0">
                    <Typography level="h3" semiBold>
                        Povijest promjena
                    </Typography>
                </Stack>
                <CardOverflow>
                    {events.length === 0 ? (
                        <div className="p-4">
                            <Typography level="body2">
                                Nema događaja za ovu stavku.
                            </Typography>
                        </div>
                    ) : (
                        <ul className="divide-y">
                            {events.map((event) => (
                                <li
                                    key={event.id}
                                    className="px-3 py-3 transition-colors hover:bg-muted/40 sm:px-4"
                                >
                                    <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                        <div className="min-w-0 space-y-1">
                                            <Typography
                                                level="body2"
                                                semiBold
                                                className="min-w-0 break-words"
                                            >
                                                {event.action}
                                            </Typography>
                                            <Typography
                                                component="div"
                                                level="body3"
                                                className="text-muted-foreground"
                                            >
                                                Vrijeme:{' '}
                                                <LocalDateTime time>
                                                    {event.createdAt}
                                                </LocalDateTime>
                                            </Typography>
                                            <Typography
                                                component="div"
                                                level="body3"
                                                className="min-w-0 break-words text-muted-foreground"
                                            >
                                                Napomena:{' '}
                                                <span className="text-foreground">
                                                    {event.notes ?? '-'}
                                                </span>
                                            </Typography>
                                        </div>
                                        <div className="flex min-w-0 flex-col gap-2 lg:items-end lg:text-right">
                                            <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 lg:justify-end">
                                                <Typography
                                                    component="div"
                                                    level="body3"
                                                    className="text-muted-foreground"
                                                >
                                                    Količina:{' '}
                                                    <span className="text-foreground">
                                                        {event.previousQuantity ??
                                                            '-'}{' '}
                                                        →{' '}
                                                        {event.newQuantity ??
                                                            '-'}
                                                    </span>
                                                </Typography>
                                                <Typography
                                                    component="div"
                                                    level="body3"
                                                    className="text-muted-foreground"
                                                >
                                                    Stanje:{' '}
                                                    <span className="text-foreground">
                                                        {event.previousState ??
                                                            '-'}{' '}
                                                        →{' '}
                                                        {event.newState ?? '-'}
                                                    </span>
                                                </Typography>
                                            </div>
                                            <div className="flex justify-start lg:justify-end">
                                                <DeleteInventoryItemEventButton
                                                    inventoryConfigId={
                                                        inventoryConfigId
                                                    }
                                                    itemId={id}
                                                    eventId={event.id}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </CardOverflow>
            </Card>
        </Stack>
    );
}
