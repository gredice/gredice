import { Info, Navigate } from '@gredice/ui/icons';
import { ModalConfirm } from '@gredice/ui/ModalConfirm';
import { Spinner } from '@gredice/ui/Spinner';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import type { useCheckout } from '../../../hooks/useCheckout';
import type { useShoppingCart } from '../../../hooks/useShoppingCart';
import { GameCandyButton } from '../../../shared-ui/game-pieces/GamePieces';
import { formatSunflowers } from '../../../utils/sunflowerPricing';
import { SunflowerCheckoutBalance } from './SunflowerCheckoutBalance';

type ButtonConfirmPaymentProps = {
    cart: ReturnType<typeof useShoppingCart>['data'];
    checkout: ReturnType<typeof useCheckout>;
    onConfirm: () => void;
    disabled?: boolean;
    requiresAccountUpgrade?: boolean;
};

export function ButtonConfirmPayment({
    cart,
    checkout,
    disabled,
    onConfirm,
    requiresAccountUpgrade,
}: ButtonConfirmPaymentProps) {
    const paymentLabel = requiresAccountUpgrade
        ? 'Spremi račun i plati'
        : 'Plati';
    const confirmPaymentLabel = requiresAccountUpgrade
        ? 'Spremi račun i plati'
        : 'Potvrdi i plati';
    const buttonDisabled =
        disabled ||
        !cart?.items.length ||
        checkout.isPending ||
        !cart?.allowPurchase;
    // The green candy is the pay action; it spins while the checkout runs.
    const startDecorator = checkout.isPending ? (
        <Spinner loadingLabel="Učitavanje" className="shrink-0" />
    ) : !cart?.allowPurchase ? (
        <Info className="size-5 shrink-0" />
    ) : undefined;
    const endDecorator = <Navigate className="size-5 shrink-0" />;

    if (requiresAccountUpgrade) {
        return (
            <GameCandyButton
                tone="grass"
                onClick={onConfirm}
                disabled={buttonDisabled}
                startDecorator={startDecorator}
                endDecorator={endDecorator}
            >
                {cart?.totalSunflowers ? confirmPaymentLabel : paymentLabel}
            </GameCandyButton>
        );
    }

    return (
        <>
            {cart?.totalSunflowers ? (
                <ModalConfirm
                    title="Potvrdi plaćanje"
                    header={
                        <SunflowerText>{`Potvrđuješ plaćanje ${formatSunflowers(cart?.totalSunflowers ?? 0)} 🌻 i ${cart?.total.toFixed(2) ?? 0} €?`}</SunflowerText>
                    }
                    onConfirm={onConfirm}
                    trigger={
                        <GameCandyButton
                            tone="grass"
                            disabled={buttonDisabled}
                            startDecorator={startDecorator}
                            endDecorator={endDecorator}
                        >
                            {confirmPaymentLabel}
                        </GameCandyButton>
                    }
                >
                    <SunflowerCheckoutBalance cart={cart} />
                </ModalConfirm>
            ) : (
                <GameCandyButton
                    tone="grass"
                    onClick={onConfirm}
                    disabled={buttonDisabled}
                    startDecorator={startDecorator}
                    endDecorator={endDecorator}
                >
                    {paymentLabel}
                </GameCandyButton>
            )}
        </>
    );
}
