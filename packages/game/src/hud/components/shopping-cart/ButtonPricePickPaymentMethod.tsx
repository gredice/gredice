import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { SunflowerText } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useRef } from 'react';
import { useSunflowerTransferAnimation } from '../../../indicators/SunflowerTransfer/useSunflowerTransferAnimation';
import {
    gameChipClassName,
    gameToneClassName,
} from '../../../shared-ui/game-pieces/GamePieces';
import {
    calculateSunflowerAmountFromPrices,
    formatSunflowers,
    getEffectiveEurPrice,
} from '../../../utils/sunflowerPricing';

export function ButtonPricePickPaymentMethod({
    price,
    isSunflower,
    onChange,
    availableSunflowers,
    discountPrice,
    disabled = false,
}: {
    price: number | null | undefined;
    isSunflower: boolean;
    onChange?: (isSunflower: boolean) => void;
    availableSunflowers?: number;
    discountPrice?: number | null;
    disabled?: boolean;
}) {
    const paymentTargetRef = useRef<HTMLButtonElement>(null);
    const runSunflowerTransfer = useSunflowerTransferAnimation();

    if (price == null || price === undefined) {
        return <Typography level="body1">Nevaljan iznos</Typography>;
    }

    const effectivePrice = getEffectiveEurPrice({ price, discountPrice });
    const requiredSunflowers = calculateSunflowerAmountFromPrices({
        price,
        discountPrice,
    });
    const displayPrice = isSunflower ? requiredSunflowers : effectivePrice;
    const formattedDisplayPrice = isSunflower
        ? formatSunflowers(displayPrice)
        : displayPrice.toFixed(2);
    const canAffordSunflowers =
        availableSunflowers !== undefined
            ? availableSunflowers >= requiredSunflowers
            : true;
    const isToggleDisabled = disabled || (!isSunflower && !canAffordSunflowers);
    const nextIsSunflower = !isSunflower;

    function handleToggle() {
        if (isToggleDisabled) return;

        runSunflowerTransfer({
            paymentElement: paymentTargetRef.current,
            direction: nextIsSunflower ? 'hud-to-payment' : 'payment-to-hud',
            amount: requiredSunflowers,
        });
        onChange?.(nextIsSunflower);
    }

    return (
        <Row spacing={2}>
            {/* Price Display: a sunflower chip, or the euro amount */}
            {isSunflower ? (
                <Typography
                    level="body2"
                    className={cx(
                        gameChipClassName,
                        'inline-flex items-center gap-1 px-2 py-0.5',
                    )}
                >
                    {formattedDisplayPrice}
                    <GameSunflowerIcon aria-hidden className="size-4" />
                </Typography>
            ) : (
                <Typography
                    level="body1"
                    className="font-extrabold tabular-nums"
                >
                    {formattedDisplayPrice}
                </Typography>
            )}

            {/* Custom Switch */}
            <button
                ref={paymentTargetRef}
                type="button"
                onClick={handleToggle}
                disabled={isToggleDisabled}
                data-sunflower-payment-target
                data-tone="sunflower"
                className={cx(
                    gameToneClassName,
                    'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                    isToggleDisabled
                        ? 'cursor-not-allowed border-tertiary/60 bg-tertiary/20 opacity-50'
                        : isSunflower
                          ? 'border-(--tone-rim) bg-(--tone-face) shadow-[inset_0_2px_0_rgb(255_255_255/0.45)]'
                          : 'border-tertiary bg-tertiary/40',
                )}
                role="switch"
                aria-checked={isSunflower}
                aria-label={
                    isSunflower
                        ? `Plaćanje suncokretima, ${formatSunflowers(requiredSunflowers)} suncokreta`
                        : `Plaćanje eurima, prebaci na ${formatSunflowers(requiredSunflowers)} suncokreta`
                }
                title={
                    isToggleDisabled && !isSunflower
                        ? 'Nedovoljno suncokreta'
                        : undefined
                }
            >
                <span
                    className={cx(
                        'flex size-5 items-center justify-center rounded-full bg-white text-md font-bold text-black shadow-[0_2px_0_rgb(42_27_15/0.2)] transition-transform',
                        isSunflower ? 'translate-x-5.5' : 'translate-x-0.5',
                        isToggleDisabled && 'opacity-60',
                    )}
                >
                    <SunflowerText>{isSunflower ? '🌻' : '€'}</SunflowerText>
                </span>
            </button>
        </Row>
    );
}
