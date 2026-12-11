import { readSelectedPlantingOperationTarget } from '@gredice/js/plants';
import { CalendarDatePicker } from '@gredice/ui/CalendarDatePicker';
import { Chip } from '@gredice/ui/Chip';
import {
    GameBackpackIcon as BackpackIcon,
    GameRaisedBedIcon as RaisedBedIcon,
    GameSeedlingIcon as Sprout,
} from '@gredice/ui/GameIcons';
import { IconButton } from '@gredice/ui/IconButton';
import { Close, Delete, Navigate, Timer } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useGameAnalytics } from '../../../analytics/GameAnalyticsContext';
import { getCartItemOutletOfferId } from '../../../hooks/shoppingCartPositionPayload';
import { useCurrentAccount } from '../../../hooks/useCurrentAccount';
import { useCurrentGarden } from '../../../hooks/useCurrentGarden';
import { useInventory } from '../../../hooks/useInventory';
import { usePlantSort } from '../../../hooks/usePlantSorts';
import { useSetShoppingCartItemMutation } from '../../../hooks/useSetShoppingCartItem';
import {
    type ShoppingCartItemData,
    useShoppingCartQueryKey,
} from '../../../hooks/useShoppingCart';
import { EntityAnchorPrice } from '../../../shared-ui/EntityAnchorPrice';
import { gameCandyClassName } from '../../../shared-ui/game-pieces/GamePieces';
import { findAdvancedSowingGardenPlanting } from '../../raisedBed/advancedSowingGardenVisuals';
import { RaisedBedWateringCalendar } from '../../raisedBed/RaisedBedWateringCalendar';
import { OutletBadge } from '../OutletBadge';
import { ButtonPricePickPaymentMethod } from './ButtonPricePickPaymentMethod';
import { GreenhouseSowingToggle } from './GreenhouseSowingToggle';

const outletReservationCountdownIntervalMs = 1000;
const outletReservationRefetchBufferMs = 500;
const urgentOutletReservationThresholdMs = 5 * 60 * 1000;

function formatCountdown(remainingMs: number) {
    const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseAdditionalData(additionalData?: string | null) {
    if (!additionalData) {
        return {};
    }

    try {
        const parsed = JSON.parse(additionalData);
        return isRecord(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

function dateFromUnknown(value: unknown) {
    if (typeof value !== 'string' && !(value instanceof Date)) {
        return null;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getTomorrowDate() {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
}

function formatDateInput(date: Date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function parseDateInput(date: string) {
    const [year, month, day] = date.split('-').map(Number);
    if (!year || !month || !day) {
        return null;
    }

    const parsedDate = new Date(Date.UTC(year, month - 1, day));
    return Number.isNaN(parsedDate.getTime()) ? null : parsedDate;
}

function formatCartDate(date: Date) {
    return date.toLocaleDateString('hr-HR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
}

type CartItemScheduledDateInfo = {
    date: Date;
    source: 'scheduled' | 'outlet' | 'default';
};

function getCartItemScheduledDateInfo(
    item: ShoppingCartItemData,
): CartItemScheduledDateInfo {
    const outletSowingDate = dateFromUnknown(item.outlet?.sowingDate);
    if (outletSowingDate) {
        return {
            date: outletSowingDate,
            source: 'outlet',
        };
    }

    const additionalData = parseAdditionalData(item.additionalData);
    const scheduledDate = dateFromUnknown(additionalData.scheduledDate);
    if (scheduledDate) {
        return {
            date: scheduledDate,
            source: 'scheduled',
        };
    }

    return {
        date: getTomorrowDate(),
        source: 'default',
    };
}

function greenhouseAdditionalData(
    additionalData: Record<string, unknown>,
    enabled: boolean,
) {
    if (enabled) {
        return {
            ...additionalData,
            sowingLocation: 'greenhouse',
        };
    }

    const nextAdditionalData = { ...additionalData };
    delete nextAdditionalData.sowingLocation;
    return nextAdditionalData;
}

export function ShoppingCartItem({ item }: { item: ShoppingCartItemData }) {
    const { data: garden } = useCurrentGarden();
    const { data: account } = useCurrentAccount();
    const { data: inventory } = useInventory();
    const { track } = useGameAnalytics();
    const queryClient = useQueryClient();
    const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
    const [datePickerOpen, setDatePickerOpen] = useState(false);
    const [datePickerError, setDatePickerError] = useState<string | null>(null);

    const hasDiscount = typeof item.shopData.discountPrice === 'number';
    const hasRaisedBed = Boolean(item.raisedBedId);
    const hasPosition = typeof item.positionIndex === 'number';
    const isProcessed = item.status === 'paid';

    const raisedBed = hasRaisedBed
        ? garden?.raisedBeds.find((rb) => rb.id === item.raisedBedId)
        : null;
    let plantingTarget: ReturnType<typeof readSelectedPlantingOperationTarget>;
    try {
        plantingTarget = readSelectedPlantingOperationTarget(
            item.additionalData,
        );
    } catch {
        plantingTarget = null;
    }
    const targetPlanting = findAdvancedSowingGardenPlanting(
        raisedBed,
        plantingTarget?.plantingId,
    );
    const plantingFieldLabels = targetPlanting?.memberships
        .map((membership) => membership.positionIndex + 1)
        .sort((a, b) => a - b);
    const targetPlantSortId =
        plantingTarget?.expectedPlantSortId ??
        (item.entityTypeName === 'operation' && hasPosition
            ? raisedBed?.fields.find(
                  (field) => field.positionIndex === item.positionIndex,
              )?.plantSortId
            : null);
    const { data: targetPlantSort } = usePlantSort(targetPlantSortId);
    const additionalData = parseAdditionalData(item.additionalData);
    const scheduledDateInfo = getCartItemScheduledDateInfo(item);
    const scheduledDate = scheduledDateInfo.date;
    const scheduledDateLabel = formatCartDate(scheduledDate);
    const outletHoldExpiresAt = item.outlet?.holdExpiresAt
        ? new Date(item.outlet.holdExpiresAt)
        : null;
    const hasOutletReservation = Boolean(item.outlet);
    const outletReservationExpiredFromApi = item.outlet?.expired ?? false;
    const outletHoldExpiresAtMs = outletHoldExpiresAt?.getTime() ?? null;
    const isGreenhouseSowing =
        item.entityTypeName === 'plantSort' &&
        (hasOutletReservation ||
            additionalData.sowingLocation === 'greenhouse');
    const outletReservationRemainingMs =
        outletHoldExpiresAtMs != null
            ? outletHoldExpiresAtMs - countdownNowMs
            : null;
    const outletReservationExpired =
        outletReservationExpiredFromApi ||
        (outletReservationRemainingMs != null &&
            outletReservationRemainingMs <= 0);
    const outletReservationText = outletReservationExpired
        ? 'Rezervacija istekla'
        : outletReservationRemainingMs != null
          ? `Istječe za ${formatCountdown(outletReservationRemainingMs)}`
          : 'Rezervirano';
    const outletReservationTitle = outletReservationExpired
        ? 'Outlet cijena više nije rezervirana.'
        : outletHoldExpiresAt
          ? `Outlet cijena čuva se do ${outletHoldExpiresAt.toLocaleTimeString(
                'hr-HR',
                {
                    hour: '2-digit',
                    minute: '2-digit',
                },
            )}.`
          : undefined;
    const outletReservationChipColor = outletReservationExpired
        ? 'error'
        : (outletReservationRemainingMs ?? Number.POSITIVE_INFINITY) <=
            urgentOutletReservationThresholdMs
          ? 'warning'
          : 'neutral';
    const changeCurrencyShoppingCartItem = useSetShoppingCartItemMutation(
        item.cartId,
    );
    const removeShoppingCartItem = useSetShoppingCartItemMutation(item.cartId);
    const changeScheduledDateShoppingCartItem = useSetShoppingCartItemMutation(
        item.cartId,
    );
    const changeGreenhouseSowingShoppingCartItem =
        useSetShoppingCartItemMutation(item.cartId);
    const canChangeScheduledDate = !isProcessed && !hasOutletReservation;
    const canChangeGreenhouseSowing =
        item.entityTypeName === 'plantSort' &&
        !isProcessed &&
        !hasOutletReservation;
    const parsedOperationId = Number(item.entityId);
    const operationId =
        Number.isInteger(parsedOperationId) && parsedOperationId > 0
            ? parsedOperationId
            : undefined;
    const showWateringCalendar =
        item.entityTypeName === 'operation' &&
        operationId !== undefined &&
        typeof item.gardenId === 'number' &&
        typeof item.raisedBedId === 'number';

    useEffect(() => {
        if (
            !hasOutletReservation ||
            outletReservationExpiredFromApi ||
            !outletHoldExpiresAtMs
        ) {
            return;
        }

        setCountdownNowMs(Date.now());
        const interval = window.setInterval(() => {
            setCountdownNowMs(Date.now());
        }, outletReservationCountdownIntervalMs);

        return () => window.clearInterval(interval);
    }, [
        hasOutletReservation,
        outletReservationExpiredFromApi,
        outletHoldExpiresAtMs,
    ]);

    useEffect(() => {
        if (
            !hasOutletReservation ||
            outletReservationExpiredFromApi ||
            !outletHoldExpiresAtMs
        ) {
            return;
        }

        const delayMs = Math.max(outletHoldExpiresAtMs - Date.now(), 0);
        const timeout = window.setTimeout(() => {
            setCountdownNowMs(Date.now());
            void queryClient.invalidateQueries({
                queryKey: useShoppingCartQueryKey,
            });
        }, delayMs + outletReservationRefetchBufferMs);

        return () => window.clearTimeout(timeout);
    }, [
        hasOutletReservation,
        outletReservationExpiredFromApi,
        outletHoldExpiresAtMs,
        queryClient,
    ]);

    const usesInventory = item.currency === 'inventory';
    const availableFromInventory = inventory?.items?.find(
        (invItem) =>
            invItem.entityTypeName === item.entityTypeName &&
            invItem.entityId === item.entityId,
    )?.amount;
    const hasAvailableInventory = (availableFromInventory ?? 0) > 0;

    async function handleChangePaymentType(isSunflower: boolean) {
        const outletOfferId = getCartItemOutletOfferId(item);

        track('game_cart_payment_method_changed', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            payment_method: isSunflower ? 'sunflower' : 'eur',
        });
        await changeCurrencyShoppingCartItem.mutateAsync({
            id: item.id,
            amount: item.amount,
            entityId: item.entityId,
            entityTypeName: item.entityTypeName,
            currency: isSunflower ? 'sunflower' : 'eur',
            additionalData: item.additionalData,
            positionIndex: item.positionIndex ?? undefined,
            gardenId: item.gardenId ?? undefined,
            raisedBedId: item.raisedBedId ?? undefined,
            outletOfferId,
        });
    }

    async function handleRemoveItem() {
        track('game_cart_item_removed', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            item_id: item.id,
        });
        await removeShoppingCartItem.mutateAsync({
            id: item.id,
            amount: 0,
            entityId: item.entityId,
            entityTypeName: item.entityTypeName,
        });
    }

    async function handleToggleInventory() {
        track('game_cart_item_inventory_toggled', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            item_id: item.id,
            use_inventory: !usesInventory,
        });
        await changeCurrencyShoppingCartItem.mutateAsync({
            id: item.id,
            amount: item.amount,
            entityId: item.entityId,
            entityTypeName: item.entityTypeName,
            currency: usesInventory ? 'eur' : 'inventory',
            additionalData: item.additionalData,
            positionIndex: item.positionIndex ?? undefined,
            gardenId: item.gardenId ?? undefined,
            raisedBedId: item.raisedBedId ?? undefined,
        });
    }

    async function handleToggleGreenhouseSowing(checked: boolean) {
        const nextAdditionalData = greenhouseAdditionalData(
            parseAdditionalData(item.additionalData),
            checked,
        );

        track('game_cart_greenhouse_sowing_toggled', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            item_id: item.id,
            sow_in_greenhouse: checked,
        });
        await changeGreenhouseSowingShoppingCartItem.mutateAsync({
            id: item.id,
            amount: item.amount,
            entityId: item.entityId,
            entityTypeName: item.entityTypeName,
            currency: item.currency,
            additionalData: JSON.stringify(nextAdditionalData),
            positionIndex: item.positionIndex ?? undefined,
            gardenId: item.gardenId ?? undefined,
            raisedBedId: item.raisedBedId ?? undefined,
        });
    }

    async function handleScheduledDateChange(date: string) {
        const parsedDate = parseDateInput(date);
        if (!parsedDate) {
            setDatePickerError('Odaberi datum.');
            return;
        }

        const nextScheduledDate = parsedDate.toISOString();
        const additionalData = {
            ...parseAdditionalData(item.additionalData),
            scheduledDate: nextScheduledDate,
        };

        setDatePickerError(null);
        track('game_cart_scheduled_date_changed', {
            entity_id: item.entityId,
            entity_type: item.entityTypeName,
            item_id: item.id,
            scheduled_date: nextScheduledDate,
        });

        try {
            await changeScheduledDateShoppingCartItem.mutateAsync({
                id: item.id,
                amount: item.amount,
                entityId: item.entityId,
                entityTypeName: item.entityTypeName,
                currency: item.currency,
                additionalData: JSON.stringify(additionalData),
                positionIndex: item.positionIndex ?? undefined,
                gardenId: item.gardenId ?? undefined,
                raisedBedId: item.raisedBedId ?? undefined,
            });
            setDatePickerOpen(false);
        } catch {
            setDatePickerError('Promjena datuma nije uspjela.');
        }
    }

    const plantSort =
        item.entityTypeName === 'plantSort' ? item.entityData : null;
    function renderGreenhouseSowingControl() {
        if (canChangeGreenhouseSowing) {
            return (
                <GreenhouseSowingToggle
                    checked={isGreenhouseSowing}
                    disabled={changeGreenhouseSowingShoppingCartItem.isPending}
                    onCheckedChange={(checked) => {
                        void handleToggleGreenhouseSowing(checked);
                    }}
                />
            );
        }

        if (!isGreenhouseSowing) {
            return null;
        }

        return (
            <Chip
                color="success"
                size="sm"
                startDecorator={<Sprout />}
                variant="soft"
            >
                Staklenik
            </Chip>
        );
    }

    function renderScheduledDateControl() {
        return canChangeScheduledDate ? (
            <CalendarDatePicker
                open={datePickerOpen}
                onOpenChange={(open) => {
                    setDatePickerOpen(open);
                    if (open) {
                        setDatePickerError(null);
                    }
                }}
                align="start"
                closeOnSelect={false}
                disabled={changeScheduledDateShoppingCartItem.isPending}
                min={formatDateInput(getTomorrowDate())}
                name={`cartItemScheduledDate-${item.id}`}
                onValueChange={(nextDate) => {
                    void handleScheduledDateChange(nextDate);
                }}
                side="bottom"
                trigger={
                    <Chip
                        startDecorator={<Timer className="size-4" />}
                        color="neutral"
                        disabled={changeScheduledDateShoppingCartItem.isPending}
                        onClick={() => setDatePickerError(null)}
                        size="sm"
                        title={`Promijeni datum: ${scheduledDateLabel}`}
                        variant="soft"
                    >
                        {scheduledDateLabel}
                    </Chip>
                }
                value={formatDateInput(scheduledDate)}
            >
                <Stack spacing={2}>
                    {datePickerError ? (
                        <Typography level="body3" className="text-red-600">
                            {datePickerError}
                        </Typography>
                    ) : null}
                    {showWateringCalendar &&
                    typeof item.gardenId === 'number' &&
                    typeof item.raisedBedId === 'number' ? (
                        <RaisedBedWateringCalendar
                            className="shadow-none"
                            gardenId={item.gardenId}
                            operationId={operationId}
                            raisedBedId={item.raisedBedId}
                        />
                    ) : null}
                </Stack>
            </CalendarDatePicker>
        ) : (
            <Chip
                startDecorator={<Timer className="size-4" />}
                color="neutral"
                size="sm"
                title={
                    scheduledDateInfo.source === 'outlet'
                        ? 'Datum sjetve outlet sadnice'
                        : 'Datum'
                }
                variant="soft"
            >
                {scheduledDateLabel}
            </Chip>
        );
    }

    function renderOutletReservationBadges() {
        if (!item.outlet) {
            return null;
        }

        return (
            <>
                <OutletBadge>Outlet sadnica</OutletBadge>
                <Chip
                    color={outletReservationChipColor}
                    size="sm"
                    title={outletReservationTitle}
                    variant="soft"
                >
                    {outletReservationText}
                </Chip>
            </>
        );
    }

    return (
        <Row
            spacing={3}
            alignItems="start"
            className="rounded-2xl border-2 border-tertiary/50 bg-tertiary/10 p-3"
        >
            {plantSort ? (
                <PlantOrSortImage
                    className="rounded-xl border-2 border-tertiary/60 bg-background overflow-hidden size-14 aspect-square shrink-0"
                    width={56}
                    height={56}
                    alt={item.shopData.name ?? 'Nepoznato'}
                    plantSort={plantSort}
                />
            ) : item.entityTypeName === 'operation' && targetPlantSort ? (
                <div
                    className="relative size-14 shrink-0"
                    data-shopping-cart-item-media="plant"
                >
                    <PlantOrSortImage
                        className="rounded-xl border-2 border-tertiary/60 bg-background overflow-hidden size-14 aspect-square"
                        width={56}
                        height={56}
                        alt={targetPlantSort.information.name}
                        plantSort={targetPlantSort}
                    />
                    <span
                        className="-right-1 -top-1 absolute flex size-6 items-center justify-center rounded-full border-2 border-tertiary bg-background text-foreground shadow-xs"
                        data-shopping-cart-item-operation-badge
                    >
                        <OperationImage operation={item.entityData} size={18} />
                    </span>
                </div>
            ) : item.entityTypeName === 'operation' ? (
                <div
                    className="rounded-xl border-2 border-tertiary/60 bg-background overflow-hidden size-14 aspect-square shrink-0 flex items-center justify-center"
                    data-shopping-cart-item-media="operation"
                >
                    <OperationImage operation={item.entityData} size={56} />
                </div>
            ) : (
                <PlantOrSortImage
                    className="rounded-xl border-2 border-tertiary/60 bg-background overflow-hidden size-14 aspect-square shrink-0"
                    width={56}
                    height={56}
                    alt={item.shopData.name ?? 'Nepoznato'}
                    coverUrl={item.shopData.image}
                />
            )}
            <Stack className="min-w-0 grow">
                {item.entityTypeName === 'operation' &&
                    typeof additionalData.requestNote === 'string' &&
                    additionalData.requestNote.trim() && (
                        <Typography
                            level="body2"
                            className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                        >
                            <strong>Napomena za vrtlara:</strong>{' '}
                            {additionalData.requestNote}
                        </Typography>
                    )}
                <div className="grid grid-cols-[1fr_auto] items-center gap-2">
                    <Typography level="body1" noWrap className="font-extrabold">
                        {item.shopData.name}
                    </Typography>
                    <Row spacing={2} className="justify-end">
                        {usesInventory ? (
                            <Row spacing={1}>
                                <BackpackIcon className="size-4 shrink-0" />
                                <Typography
                                    level="body2"
                                    className="font-semibold"
                                >
                                    Iz ruksaka
                                </Typography>
                                <IconButton
                                    title="Poništi korištenje iz ruksaka"
                                    variant="plain"
                                    size="sm"
                                    onClick={handleToggleInventory}
                                >
                                    <Close className="size-4 shrink-0" />
                                </IconButton>
                            </Row>
                        ) : (
                            <>
                                {hasAvailableInventory && (
                                    <button
                                        type="button"
                                        title="Iskoristi iz ruksaka"
                                        className={gameCandyClassName(
                                            'inline-grid size-9 shrink-0 place-items-center p-0',
                                        )}
                                        data-tone="grass"
                                        onClick={handleToggleInventory}
                                    >
                                        <BackpackIcon className="size-5 shrink-0" />
                                    </button>
                                )}
                                <ButtonPricePickPaymentMethod
                                    price={item.shopData.price}
                                    isSunflower={item.currency === 'sunflower'}
                                    onChange={handleChangePaymentType}
                                    availableSunflowers={
                                        account?.sunflowers.amount ?? 0
                                    }
                                    discountPrice={item.shopData.discountPrice}
                                    disabled={
                                        changeCurrencyShoppingCartItem.isPending
                                    }
                                />
                            </>
                        )}
                    </Row>
                </div>
                {!usesInventory && item.status !== 'paid' && (
                    <EntityAnchorPrice
                        entityTypeName={
                            item.entityTypeName === 'plantSort' &&
                            item.entityData.prices?.perPlant == null
                                ? 'plant'
                                : item.entityTypeName
                        }
                        entityId={
                            item.entityTypeName === 'plantSort' &&
                            item.entityData.prices?.perPlant == null
                                ? (item.entityData.information?.plant?.id ??
                                  item.entityId)
                                : item.entityId
                        }
                        currentPrice={
                            item.shopData.discountPrice ?? item.shopData.price
                        }
                    />
                )}
                {hasDiscount &&
                    typeof item.shopData.discountPrice === 'number' &&
                    typeof item.shopData.price === 'number' && (
                        <Typography
                            level="body3"
                            secondary
                            className="text-green-600"
                        >
                            {`Popust: ${(100 - (item.shopData.discountPrice / item.shopData.price) * 100).toFixed(0)}% - ${item.shopData.discountDescription}`}
                        </Typography>
                    )}
                <Row justifyContent="space-between">
                    <Stack spacing={1}>
                        <Row spacing={2}>
                            <Row spacing={1} className="flex-wrap gap-y-0">
                                {hasRaisedBed && (
                                    <Typography
                                        level="body3"
                                        secondary
                                        component="span"
                                    >
                                        {raisedBed?.physicalId ? (
                                            <Row spacing={2}>
                                                <RaisedBedIcon
                                                    physicalId={
                                                        raisedBed.physicalId
                                                    }
                                                    className="size-6"
                                                />
                                                <span>
                                                    {`${raisedBed?.name}`}
                                                </span>
                                            </Row>
                                        ) : (
                                            'Nova gredica'
                                        )}
                                    </Typography>
                                )}
                                {hasRaisedBed && hasPosition && (
                                    <Navigate className="size-3 shrink-0" />
                                )}
                                {plantingFieldLabels && (
                                    <Typography
                                        level="body3"
                                        secondary
                                    >{`${plantingFieldLabels.length === 1 ? 'Polje' : 'Polja'} ${plantingFieldLabels.join(', ')}`}</Typography>
                                )}
                                {hasPosition && (
                                    <Typography level="body3" secondary>
                                        {`Poz.${(item.positionIndex ?? 0) + 1}`}
                                    </Typography>
                                )}
                            </Row>
                        </Row>
                        <Row
                            spacing={1}
                            className="flex-wrap"
                            data-shopping-cart-item-badges
                        >
                            {renderOutletReservationBadges()}
                            {renderScheduledDateControl()}
                            {renderGreenhouseSowingControl()}
                        </Row>
                    </Stack>
                    {!isProcessed && (
                        <ModalConfirm
                            title="Potvrdi brisanje stavke"
                            header="Brisanje stavke iz košare"
                            onConfirm={handleRemoveItem}
                            trigger={
                                <IconButton
                                    title="Makni s popisa"
                                    variant="plain"
                                    loading={removeShoppingCartItem.isPending}
                                    className="rounded-full aspect-square p-1 text-[#d93224] hover:bg-[#ffe2dd] dark:text-[#ff8a80] dark:hover:bg-[#f23b2c]/20"
                                    size="sm"
                                >
                                    <Delete className="size-4 shrink-0" />
                                </IconButton>
                            }
                        >
                            <Typography>
                                Jeste li sigurni da želite ukloniti ovu stavku
                                iz košare?
                            </Typography>
                        </ModalConfirm>
                    )}
                </Row>
            </Stack>
        </Row>
    );
}
