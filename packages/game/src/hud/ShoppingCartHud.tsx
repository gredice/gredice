import { Alert } from '@gredice/ui/Alert';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Calendar, Delete, Info, Navigate, Truck } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useEffect, useLayoutEffect, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { consumeOutletGardenCommerceAttribution } from '../analytics/outletGardenCommerceAttribution';
import {
    isCompleteDeliverySelection,
    requestTemporaryAccountUpgrade,
    useCheckout,
} from '../hooks/useCheckout';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useCurrentUser } from '../hooks/useCurrentUser';
import { useHarvestSchedule } from '../hooks/useHarvestSchedule';
import { usePreviewWriteNotice } from '../hooks/usePreviewWriteNotice';
import { useShoppingCart } from '../hooks/useShoppingCart';
import { useShoppingCartDelete } from '../hooks/useShoppingCartDelete';
import { useShoppingCartTransientHub } from '../hooks/useShoppingCartTransientHub';
import { useIsLocalHudPreview } from '../localPreview';
import {
    type DeliverySelectionData,
    DeliveryStep,
    type DeliveryStepSummary,
} from '../shared-ui/delivery/DeliveryStep';
import {
    type HarvestScheduleDateSelection,
    HarvestScheduleStep,
} from '../shared-ui/delivery/HarvestScheduleStep';
import { isHarvestDateWithinRange } from '../shared-ui/delivery/harvestSchedule';
import { GameModal } from '../shared-ui/game-modal';
import {
    GameCandyButton,
    GameMedallionButton,
    gameChipClassName,
    gameToneClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { useShoppingCartOpenParam } from '../useUrlState';
import {
    calculateSunflowerAmountFromPrices,
    formatSunflowers,
} from '../utils/sunflowerPricing';
import { HudListItemPresence } from './components/HudListItemPresence';
import { ButtonConfirmPayment } from './components/shopping-cart/ButtonConfirmPayment';
import { ShoppingCartItemsPresence } from './components/shopping-cart/ShoppingCartItemsPresence';
import { ShoppingCartStepTransition } from './components/shopping-cart/ShoppingCartStepTransition';
import railStyles from './HudRail.module.css';

const sunflowerSuggestionLayoutExitDelayMs = 150;
const shoppingBasketIconSrc = '/assets/hud/shopping-basket.webp';

function useSunflowerSuggestionLayout(showSuggestion: boolean) {
    const [reserveLayout, setReserveLayout] = useState(showSuggestion);

    useLayoutEffect(() => {
        if (showSuggestion) {
            if (!reserveLayout) {
                setReserveLayout(true);
            }
            return;
        }

        if (!reserveLayout) {
            return;
        }

        const timeout = window.setTimeout(() => {
            setReserveLayout(false);
        }, sunflowerSuggestionLayoutExitDelayMs);

        return () => window.clearTimeout(timeout);
    }, [reserveLayout, showSuggestion]);

    return reserveLayout;
}

export type ShoppingCartCheckoutStep = 'cart' | 'delivery' | 'harvest';

interface ShoppingCartProps {
    checkoutStep: ShoppingCartCheckoutStep;
    deliverySummary: DeliveryStepSummary | null;
    onCheckoutStepChange: (step: ShoppingCartCheckoutStep) => void;
    onDeliverySummaryChange: (summary: DeliveryStepSummary) => void;
}

export function ShoppingCart({
    checkoutStep,
    deliverySummary,
    onCheckoutStepChange,
    onDeliverySummaryChange,
}: ShoppingCartProps) {
    const { blockPreviewWrite, isLocalHudPreview, notice } =
        usePreviewWriteNotice();
    const { data: account } = useCurrentAccount();
    const { data: currentUser } = useCurrentUser();
    const { data: cart, isLoading, isError } = useShoppingCart();
    const { track } = useGameAnalytics();
    const deleteCart = useShoppingCartDelete();
    const checkout = useCheckout();
    const isTemporaryUser = Boolean(currentUser?.isTemporary);
    const shouldRenderCartItems = !isLoading && (!isError || Boolean(cart));

    // State for delivery flow
    const [deliverySelection, setDeliverySelection] =
        useState<DeliverySelectionData | null>(null);
    const [harvestDates, setHarvestDates] = useState<
        readonly HarvestScheduleDateSelection[]
    >([]);
    const [transitionDirection, setTransitionDirection] = useState<
        'forward' | 'backward'
    >('forward');
    const harvestSchedule = useHarvestSchedule(
        deliverySelection?.slotId,
        checkoutStep === 'harvest',
    );

    const showSunflowersSuggestion = Boolean(
        !cart?.items.some((item) => item.currency === 'sunflower') &&
            cart?.items.some(
                (item) =>
                    (account?.sunflowers.amount ?? 0) >=
                    calculateSunflowerAmountFromPrices({
                        price: item.shopData.price,
                        discountPrice: item.shopData.discountPrice,
                    }),
            ),
    );
    const reserveSunflowersSuggestionLayout = useSunflowerSuggestionLayout(
        showSunflowersSuggestion,
    );

    function requestCheckoutUpgrade(source: 'checkout' | 'delivery') {
        track('game_cart_upgrade_required_opened', {
            source,
            item_count: cart?.items.length ?? 0,
            total: cart?.total ?? 0,
        });
        requestTemporaryAccountUpgrade();
    }

    function submitCheckout(
        selectedHarvestDates?: readonly HarvestScheduleDateSelection[],
    ) {
        if (blockPreviewWrite()) return;
        if (!cart?.id) {
            console.error('No cart available for checkout');
            return;
        }

        if (isTemporaryUser) {
            requestCheckoutUpgrade('checkout');
            return;
        }

        if (
            cart.hasDeliverableItems &&
            !isCompleteDeliverySelection(deliverySelection)
        ) {
            handleDelivery();
            return;
        }

        const checkoutData = {
            cartId: cart.id,
            ...(isCompleteDeliverySelection(deliverySelection) && {
                deliveryInfo: deliverySelection,
            }),
            ...(selectedHarvestDates && {
                harvestDates: [...selectedHarvestDates],
            }),
        };

        const outletAttribution = consumeOutletGardenCommerceAttribution(
            cart.items,
        );
        track('game_cart_checkout_clicked', {
            has_delivery_selection:
                isCompleteDeliverySelection(deliverySelection),
            harvest_date_count: selectedHarvestDates?.length ?? 0,
            item_count: cart.items.length,
            total: cart.total,
            total_sunflowers: cart.totalSunflowers,
            source: outletAttribution ? 'outlet_garden' : undefined,
        });
        if (outletAttribution) {
            track('game_outlet_garden_checkout_continued', {
                cart_item_id: outletAttribution.cartItemId,
                outlet_offer_id: outletAttribution.outletOfferId,
            });
        }
        checkout.mutate(checkoutData);
    }

    function handleDeleteCart() {
        if (blockPreviewWrite()) return;
        track('game_cart_cleared', {
            item_count: cart?.items.length,
            total: cart?.total,
        });
        deleteCart.mutate();
    }

    function handleBackToCart() {
        setTransitionDirection('backward');
        onCheckoutStepChange('cart');
    }

    function handleDelivery() {
        if (isTemporaryUser) {
            requestCheckoutUpgrade('delivery');
            return;
        }

        track('game_cart_delivery_opened', {
            item_count: cart?.items.length,
            total: cart?.total,
        });
        setTransitionDirection('forward');
        onCheckoutStepChange('delivery');
    }

    function handleDeliveryProceed(summary: DeliveryStepSummary) {
        if (isCompleteDeliverySelection(deliverySelection)) {
            onDeliverySummaryChange(summary);
            setHarvestDates([]);
            setTransitionDirection('forward');
            onCheckoutStepChange('harvest');
            track('game_cart_harvest_schedule_opened', {
                item_count: cart?.items.length,
                slot_id: deliverySelection.slotId,
            });
        }
    }

    function handleBackToDelivery() {
        setTransitionDirection('backward');
        onCheckoutStepChange('delivery');
    }

    if (checkoutStep === 'delivery') {
        return (
            <ShoppingCartStepTransition
                direction={transitionDirection}
                step="delivery"
            >
                <DeliveryStep
                    initialSelection={deliverySelection}
                    onSelectionChange={setDeliverySelection}
                    onBack={handleBackToCart}
                    onProceed={handleDeliveryProceed}
                    isValid={isCompleteDeliverySelection(deliverySelection)}
                />
            </ShoppingCartStepTransition>
        );
    }

    if (checkoutStep === 'harvest') {
        const scheduleItems =
            harvestSchedule.data?.items.map((item) => ({
                ...item,
                plants: item.plants.map((plant) => ({
                    id: plant.plantId,
                    label: plant.label,
                    maxHarvestDaysBeforeDelivery:
                        plant.maxHarvestDaysBeforeDelivery,
                })),
                reason: item.validationReason,
                scheduledDate: item.scheduledDate ?? '',
            })) ?? [];
        const selectedDateByItemId = new Map(
            harvestDates.map((selection) => [
                selection.cartItemId,
                selection.scheduledDate,
            ]),
        );
        const canSubmitHarvestSchedule =
            Boolean(harvestSchedule.data && deliverySummary) &&
            harvestDates.length === scheduleItems.length &&
            scheduleItems.every((item) =>
                isHarvestDateWithinRange(
                    selectedDateByItemId.get(item.cartItemId) ?? '',
                    item,
                ),
            );

        return (
            <ShoppingCartStepTransition
                direction={transitionDirection}
                step="harvest"
            >
                {harvestSchedule.isLoading ? (
                    <Stack spacing={4}>
                        <Typography
                            aria-live="polite"
                            component="h3"
                            level="body1"
                            role="status"
                        >
                            Provjeravam datume branja...
                        </Typography>
                        <Row justifyContent="end">
                            <GameCandyButton
                                disabled={checkout.isPending}
                                tone="cream"
                                onClick={handleBackToDelivery}
                            >
                                Natrag
                            </GameCandyButton>
                        </Row>
                    </Stack>
                ) : null}
                {harvestSchedule.isError ? (
                    <Stack spacing={4}>
                        <Alert color="danger">
                            Nije moguće provjeriti datume branja. Pokušaj
                            ponovno ili odaberi drugi termin.
                        </Alert>
                        <Row justifyContent="end" spacing={4}>
                            <GameCandyButton
                                tone="cream"
                                onClick={handleBackToDelivery}
                            >
                                Natrag
                            </GameCandyButton>
                            <GameCandyButton
                                disabled={harvestSchedule.isFetching}
                                startDecorator={
                                    harvestSchedule.isFetching ? (
                                        <Spinner
                                            loadingLabel="Učitavanje"
                                            className="shrink-0"
                                        />
                                    ) : undefined
                                }
                                tone="grass"
                                onClick={() => harvestSchedule.refetch()}
                            >
                                Pokušaj ponovno
                            </GameCandyButton>
                        </Row>
                    </Stack>
                ) : null}
                {harvestSchedule.data && deliverySummary ? (
                    <HarvestScheduleStep
                        confirmAction={
                            <ButtonConfirmPayment
                                cart={cart}
                                checkout={checkout}
                                disabled={!canSubmitHarvestSchedule}
                                onConfirm={() => submitCheckout(harvestDates)}
                            />
                        }
                        delivery={{
                            deliveryDate: harvestSchedule.data.deliveryDate,
                            mode: deliverySummary.mode,
                            slotStartAt: deliverySummary.startAt,
                            slotEndAt: deliverySummary.endAt,
                            destinationLabel: deliverySummary.destinationLabel,
                        }}
                        items={scheduleItems}
                        isConfirming={checkout.isPending}
                        onBack={handleBackToDelivery}
                        onConfirm={submitCheckout}
                        onSelectedDatesChange={setHarvestDates}
                    />
                ) : null}
                {checkout.isError ? (
                    <Alert color="danger">{checkout.error.message}</Alert>
                ) : null}
            </ShoppingCartStepTransition>
        );
    }

    const cartStep = (
        <Stack spacing={4}>
            {notice && (
                <Alert color="info" role="status">
                    {notice}
                </Alert>
            )}
            <Stack>
                <div
                    className={cx(
                        'opacity-0 transition-opacity duration-150',
                        reserveSunflowersSuggestionLayout
                            ? 'h-auto mb-4'
                            : 'h-0',
                        showSunflowersSuggestion
                            ? 'opacity-100'
                            : 'pointer-events-none',
                    )}
                    data-shopping-cart-sunflowers-suggestion
                >
                    <div
                        className={cx(
                            gameToneClassName,
                            'rounded-2xl border-2 border-(--tone) bg-(--tone-surface) px-3 py-2 text-sm font-semibold text-(--tone-surface-ink)',
                        )}
                        data-tone="sunflower"
                    >
                        Dio košare možeš platiti u{' '}
                        <span>
                            <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                        </span>
                        . Odaberi željeni način plaćanja desno od cijene.
                    </div>
                </div>
                <Stack>
                    <Stack
                        spacing={4}
                        className="max-h-[50vh] overflow-x-visible overflow-y-scroll px-2 py-1 -mx-2"
                    >
                        {isLoading && (
                            <Typography level="body1">Učitavanje...</Typography>
                        )}
                        {isError && (
                            <Typography level="body1">
                                Greška prilikom učitavanja košare
                            </Typography>
                        )}
                        {shouldRenderCartItems ? (
                            <ShoppingCartItemsPresence
                                items={cart?.items ?? []}
                            />
                        ) : null}
                    </Stack>
                    <Stack
                        className="mt-4 border-t-2 border-tertiary/50 pt-3"
                        data-shopping-cart-summary
                        spacing={2}
                    >
                        <Row
                            justifyContent="space-between"
                            alignItems="start"
                            spacing={4}
                        >
                            <Typography
                                level="body1"
                                className="font-extrabold"
                            >
                                Ukupno
                            </Typography>
                            <Stack spacing={1} className="items-end">
                                <Typography
                                    level="body1"
                                    className="font-extrabold tabular-nums"
                                >
                                    {cart?.total.toFixed(2) ??
                                        (isLocalHudPreview
                                            ? '0.00'
                                            : undefined)}{' '}
                                    €
                                </Typography>
                                {(cart?.totalSunflowers ?? 0) > 0 && (
                                    <Typography
                                        level="body2"
                                        className={cx(
                                            gameChipClassName,
                                            'inline-flex items-center gap-1 px-2.5 py-0.5',
                                        )}
                                    >
                                        {(cart?.totalSunflowers ?? 0) > 0
                                            ? formatSunflowers(
                                                  cart?.totalSunflowers ?? 0,
                                              )
                                            : '0'}{' '}
                                        <GameSunflowerIcon className="inline-block size-[1.2em]" />
                                    </Typography>
                                )}
                            </Stack>
                        </Row>
                        <Stack spacing={2}>
                            {/* Display notes if present */}
                            {cart && (cart?.notes?.length ?? 0) > 0 && (
                                <Stack spacing={2}>
                                    {cart.notes.map((note) => (
                                        <Alert
                                            key={note}
                                            color="info"
                                            startDecorator={
                                                <Info className="opacity-80 stroke-blue-900 dark:stroke-blue-100 mt-px" />
                                            }
                                        >
                                            <Typography
                                                level="body2"
                                                className="text-blue-900 dark:text-blue-100"
                                            >
                                                <SunflowerText>
                                                    {note}
                                                </SunflowerText>
                                            </Typography>
                                        </Alert>
                                    ))}
                                </Stack>
                            )}
                            {checkout.isError ? (
                                <Alert color="danger">
                                    {checkout.error.message}
                                </Alert>
                            ) : null}
                            <div className="flex flex-row gap-2 justify-between flex-wrap">
                                {/* TODO: Localize */}
                                <ModalConfirm
                                    title="Potvrdi brisanje košare"
                                    header="Brisanje košare"
                                    onConfirm={handleDeleteCart}
                                    trigger={
                                        <GameCandyButton
                                            disabled={
                                                !cart?.items.length ||
                                                deleteCart.isPending
                                            }
                                            startDecorator={
                                                deleteCart.isPending ? (
                                                    <Spinner
                                                        loadingLabel="Učitavanje"
                                                        className="shrink-0"
                                                    />
                                                ) : (
                                                    <Delete className="size-5 shrink-0" />
                                                )
                                            }
                                            tone="cream"
                                        >
                                            Očisti košaru
                                        </GameCandyButton>
                                    }
                                >
                                    <Typography>
                                        Jeste li sigurni da želite obrisati sve
                                        stavke iz košare?
                                    </Typography>
                                </ModalConfirm>
                                {cart?.hasDeliverableItems ? (
                                    <GameCandyButton
                                        disabled={!cart.allowPurchase}
                                        startDecorator={
                                            !cart?.allowPurchase ? (
                                                <Info className="size-5 shrink-0" />
                                            ) : undefined
                                        }
                                        endDecorator={
                                            <Navigate className="size-5 shrink-0" />
                                        }
                                        tone="grass"
                                        onClick={handleDelivery}
                                    >
                                        {isTemporaryUser
                                            ? 'Spremi račun za dostavu'
                                            : 'Dostava'}
                                    </GameCandyButton>
                                ) : !isLocalHudPreview ? (
                                    <ButtonConfirmPayment
                                        cart={cart}
                                        checkout={checkout}
                                        onConfirm={() => submitCheckout()}
                                        requiresAccountUpgrade={isTemporaryUser}
                                    />
                                ) : null}
                            </div>
                        </Stack>
                    </Stack>
                </Stack>
            </Stack>
        </Stack>
    );

    return (
        <ShoppingCartStepTransition direction={transitionDirection} step="cart">
            {cartStep}
        </ShoppingCartStepTransition>
    );
}

export function ShoppingCartHud({
    enabled = true,
}: {
    enabled?: boolean;
} = {}) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const {
        data: cart,
        isPending,
        refetch: refetchCart,
    } = useShoppingCart(enabled);
    const { track } = useGameAnalytics();
    const [isOpen, setIsOpen] = useShoppingCartOpenParam();
    const [checkoutStep, setCheckoutStep] =
        useState<ShoppingCartCheckoutStep>('cart');
    const [deliverySummary, setDeliverySummary] =
        useState<DeliveryStepSummary | null>(null);
    const showTransientHub = useShoppingCartTransientHub(enabled && isOpen);

    useEffect(() => {
        if (enabled && isOpen && !isLocalHudPreview) {
            void refetchCart();
        }
    }, [enabled, isOpen, isLocalHudPreview, refetchCart]);

    const visible =
        enabled &&
        !isPending &&
        (isLocalHudPreview ||
            Boolean(cart?.items.length) ||
            showTransientHub ||
            isOpen);

    const itemCount = cart?.items.length ?? 0;

    return (
        <HudListItemPresence visible={visible}>
            <GameModal
                open={enabled && isOpen}
                onOpenChange={(open) => {
                    if (open) {
                        track('game_cart_opened', {
                            item_count: cart?.items.length ?? 0,
                            total: cart?.total ?? 0,
                        });
                    } else {
                        setCheckoutStep('cart');
                        setDeliverySummary(null);
                    }
                    setIsOpen(open);
                }}
                title={
                    checkoutStep === 'cart'
                        ? 'Košara'
                        : checkoutStep === 'delivery'
                          ? 'Dostava'
                          : deliverySummary?.mode === 'pickup'
                            ? 'Sažetak preuzimanja'
                            : 'Sažetak dostave'
                }
                className={cx(railStyles.panel, 'md:max-w-2xl')}
                headerIcon={
                    checkoutStep === 'delivery' ? (
                        <Truck className="size-7 shrink-0" />
                    ) : checkoutStep === 'harvest' ? (
                        <Calendar className="size-7 shrink-0" />
                    ) : (
                        <Image
                            alt=""
                            aria-hidden="true"
                            className="h-auto w-10 max-w-none object-contain drop-shadow-[0_2px_3px_rgb(15_23_42_/_0.25)]"
                            data-shopping-basket-modal-icon="true"
                            height={40}
                            src={shoppingBasketIconSrc}
                            unoptimized
                            width={40}
                        />
                    )
                }
                hudLayer
                trigger={
                    <GameMedallionButton
                        active={enabled && isOpen}
                        aria-label={`Košara, broj stavki: ${itemCount}`}
                        badge={
                            itemCount > 0 ? (
                                <span data-shopping-cart-count-badge="true">
                                    {itemCount > 99 ? '99+' : itemCount}
                                </span>
                            ) : undefined
                        }
                        data-shopping-cart-hud-shell="true"
                        icon={
                            <Image
                                alt=""
                                aria-hidden="true"
                                data-shopping-basket-trigger-icon="true"
                                draggable={false}
                                height={45}
                                loading="eager"
                                src={shoppingBasketIconSrc}
                                unoptimized
                                width={48}
                            />
                        }
                        label="Košara"
                        medallionClassName="md:size-14"
                        size="md"
                        tone="carrot"
                    />
                }
            >
                <ShoppingCart
                    checkoutStep={checkoutStep}
                    deliverySummary={deliverySummary}
                    onCheckoutStepChange={setCheckoutStep}
                    onDeliverySummaryChange={setDeliverySummary}
                />
            </GameModal>
        </HudListItemPresence>
    );
}
