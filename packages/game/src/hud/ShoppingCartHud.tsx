import { Calendar, Truck } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useShoppingCart } from '../hooks/useShoppingCart';
import { useShoppingCartTransientHub } from '../hooks/useShoppingCartTransientHub';
import { useFlyToLandings } from '../indicators/AnimateFlyTo/flyToLanding';
import { useIsLocalHudPreview } from '../localPreview';
import type { DeliveryStepSummary } from '../shared-ui/delivery/DeliveryStep';
import { GameModal } from '../shared-ui/game-modal';
import {
    gameHoverHopClassName,
    gamePopClassName,
    useGameMotionReplay,
} from '../shared-ui/game-motion';
import { GameMedallionButton } from '../shared-ui/game-pieces/GamePieces';
import { useShoppingCartOpenParam } from '../useUrlState';
import { HudListItemPresence } from './components/HudListItemPresence';
import railStyles from './HudRail.module.css';
import type { ShoppingCartCheckoutStep } from './ShoppingCart';

const shoppingBasketIconSrc = '/assets/hud/shopping-basket.webp';

const ShoppingCart = dynamic(
    () => import('./ShoppingCart').then((module) => module.ShoppingCart),
    { loading: () => null },
);

export function ShoppingCartHud({
    enabled = true,
}: {
    enabled?: boolean;
} = {}) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const {
        data: cart,
        isPending,
        isError,
        isLoading,
        refetch: refetchCart,
    } = useShoppingCart(enabled);
    const { track } = useGameAnalytics();
    const [isOpen, setIsOpen] = useShoppingCartOpenParam();
    const [checkoutStep, setCheckoutStep] =
        useState<ShoppingCartCheckoutStep>('cart');
    const [deliverySummary, setDeliverySummary] =
        useState<DeliveryStepSummary | null>(null);
    const showTransientHub = useShoppingCartTransientHub(enabled && isOpen);
    // The basket hops when something flown from a bed lands in it.
    const landings = useFlyToLandings('shopping-cart');
    const basketHop = useGameMotionReplay<HTMLImageElement>(landings, 'hop');

    useEffect(() => {
        if (enabled && isOpen && !isLocalHudPreview) {
            // Open and refresh in parallel with loading the panel. Join a
            // cart request that is already updating the badge.
            void refetchCart({ cancelRefetch: false });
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
                        <Truck
                            className={cx('size-7 shrink-0', gamePopClassName)}
                            key="delivery"
                        />
                    ) : checkoutStep === 'harvest' ? (
                        <Calendar
                            className={cx('size-7 shrink-0', gamePopClassName)}
                            key="harvest"
                        />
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
                                className={cx(
                                    gameHoverHopClassName,
                                    basketHop.className,
                                )}
                                data-shopping-basket-trigger-icon="true"
                                draggable={false}
                                height={45}
                                loading="eager"
                                ref={basketHop.ref}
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
                    cartQuery={{ data: cart, isError, isLoading }}
                    checkoutStep={checkoutStep}
                    deliverySummary={deliverySummary}
                    onCheckoutStepChange={setCheckoutStep}
                    onDeliverySummaryChange={setDeliverySummary}
                />
            </GameModal>
        </HudListItemPresence>
    );
}
