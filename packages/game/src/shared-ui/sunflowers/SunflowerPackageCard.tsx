import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { ExpandDown } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { SunflowerPackageVisual } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import type { SunflowerPackageData } from '../../hooks/useSunflowerPackages';
import { formatSunflowers } from '../../utils/sunflowerPricing';
import { GameCandyButton, gameChipClassName } from '../game-pieces/GamePieces';

const euroFormatter = new Intl.NumberFormat('hr-HR', {
    currency: 'EUR',
    style: 'currency',
});

function packagePrice(pkg: SunflowerPackageData) {
    return euroFormatter.format(pkg.priceCents / 100);
}

/**
 * The package total as a sunflower chip. The amount and the sunflower stay
 * in one element so the total reads as "42.000 Suncokreti".
 */
function PackageTotalChip({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <span
            className={cx(
                gameChipClassName,
                'inline-flex items-center gap-0.5 whitespace-nowrap py-px pr-0.5 pl-1.5',
                className,
            )}
        >
            {children}{' '}
            <GameSunflowerIcon className="inline-block size-[1.3em] shrink-0" />
        </span>
    );
}

export function SunflowerPackageCard({
    pkg,
    featured = false,
    disabled = false,
    loading = false,
    onSelect,
}: {
    pkg: SunflowerPackageData;
    featured?: boolean;
    disabled?: boolean;
    loading?: boolean;
    onSelect: () => void;
}) {
    const hasBonus = pkg.bonusSunflowers > 0;
    const isPopular = pkg.tag === 'Najpopularnije';

    const breakdownRows = (
        <div className="space-y-1 py-1">
            <Row
                justifyContent="space-between"
                className="min-w-0 flex-col items-start gap-0 @[12rem]/package:flex-row @[12rem]/package:items-center @[12rem]/package:gap-3"
            >
                <Typography
                    level="body3"
                    className="text-[10px] leading-tight text-foreground/75 @[12rem]/package:whitespace-nowrap @[12rem]/package:text-xs"
                >
                    Osnovni iznos
                </Typography>
                <Typography
                    level="body3"
                    bold
                    className="shrink-0 whitespace-nowrap text-[10px] tabular-nums @[12rem]/package:text-xs"
                >
                    {formatSunflowers(pkg.baseSunflowers)}{' '}
                    <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                </Typography>
            </Row>
            <Row
                justifyContent="space-between"
                className="min-w-0 flex-col items-start gap-0 @[12rem]/package:flex-row @[12rem]/package:items-center @[12rem]/package:gap-3"
            >
                <Typography
                    level="body3"
                    className="text-[10px] leading-tight text-primary @[12rem]/package:whitespace-nowrap @[12rem]/package:text-xs"
                >
                    Bonus {pkg.bonusPercentage} %
                </Typography>
                <Typography
                    level="body3"
                    bold
                    className="shrink-0 whitespace-nowrap text-[10px] text-primary tabular-nums @[12rem]/package:text-xs"
                >
                    + {formatSunflowers(pkg.bonusSunflowers)}{' '}
                    <GameSunflowerIcon className="inline-block size-[1.2em] align-[-0.2em]" />
                </Typography>
            </Row>
        </div>
    );

    return (
        <div
            key={pkg.code}
            data-sunflower-package={pkg.code}
            className={cx(
                // A cream game card: a 3 px rim, thicker along the bottom.
                '@container/package relative min-w-0 rounded-[1.25rem] border-[3px] border-tertiary border-b-[6px] bg-background p-1 shadow-[0_6px_14px_rgb(42_27_15/0.12)]',
                featured && 'col-span-3',
                featured && 'border-primary/40 bg-primary/5',
                isPopular &&
                    'border-[#ffb300] border-b-[#c98500] bg-amber-50/70 dark:bg-amber-950/40',
            )}
        >
            {pkg.tag ? (
                <span
                    data-package-tag
                    className={cx(
                        // `top` offsets the 3 px rim so the tag centres on the
                        // card's outer top edge.
                        'absolute left-1/2 top-[-3px] z-10 inline-flex min-h-5 w-max max-w-[calc(100%-0.5rem)] -translate-x-1/2 -translate-y-1/2 items-center justify-center whitespace-normal break-words rounded-full px-1.5 py-0 text-center font-extrabold text-[9px] leading-tight @[12rem]/package:min-h-6 @[12rem]/package:whitespace-nowrap @[12rem]/package:px-2 @[12rem]/package:py-0.5 @[12rem]/package:text-xs',
                        isPopular
                            ? gameChipClassName
                            : 'border-2 border-tertiary bg-background text-foreground',
                    )}
                >
                    {pkg.tag}
                </span>
            ) : null}
            <div className="h-full p-1.5 @[12rem]/package:p-2">
                <div className="flex h-full flex-col">
                    <SunflowerPackageVisual
                        packageCode={pkg.code}
                        className="mb-2 h-14 w-full shrink-0 @[12rem]/package:mb-3 @[12rem]/package:h-20"
                        aria-hidden
                    />
                    <div className="min-w-0">
                        <Typography
                            level="body1"
                            className="min-w-0 font-extrabold text-xs leading-tight @[12rem]/package:text-base"
                        >
                            {pkg.name}
                        </Typography>
                        {pkg.descriptionShort ? (
                            <Typography
                                level="body3"
                                className="mt-1 hidden min-h-7 text-foreground/75 @[12rem]/package:block"
                            >
                                {pkg.descriptionShort}
                            </Typography>
                        ) : null}
                    </div>

                    {hasBonus ? (
                        <>
                            <div
                                data-package-breakdown="desktop"
                                className="mt-1 hidden rounded-2xl bg-tertiary/20 p-3 @[28rem]/package:block"
                            >
                                <Typography
                                    level="body3"
                                    bold
                                    uppercase
                                    className="mb-0.5 text-foreground/75"
                                >
                                    Sadržaj paketa
                                </Typography>
                                {breakdownRows}
                                <div className="mt-1.5 flex items-baseline justify-between gap-3 border-t pt-1.5">
                                    <Typography
                                        level="body3"
                                        bold
                                        uppercase
                                        className="shrink-0 whitespace-nowrap text-foreground/75"
                                    >
                                        Ukupno
                                    </Typography>
                                    <PackageTotalChip className="text-base">
                                        {formatSunflowers(pkg.sunflowers)}
                                    </PackageTotalChip>
                                </div>
                            </div>

                            <details
                                data-package-breakdown="compact"
                                // The breakdown folds open (the garden app
                                // eases height to `auto`).
                                className="group mt-1 @[28rem]/package:hidden [&::details-content]:h-0 [&::details-content]:overflow-clip [&::details-content]:transition-[height,content-visibility] [&::details-content]:duration-200 [&::details-content]:ease-out [&::details-content]:[transition-behavior:allow-discrete] open:[&::details-content]:h-auto motion-reduce:[&::details-content]:transition-none"
                            >
                                <summary className="flex cursor-pointer list-none flex-col items-start gap-0.5 py-2 @[12rem]/package:flex-row @[12rem]/package:items-center @[12rem]/package:justify-between @[12rem]/package:gap-2 [&::-webkit-details-marker]:hidden">
                                    <span className="min-w-0">
                                        <Typography
                                            level="body3"
                                            bold
                                            uppercase
                                            className="text-[10px] leading-tight text-foreground/75 @[12rem]/package:text-xs"
                                        >
                                            Ukupno
                                        </Typography>
                                    </span>
                                    <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1 @[12rem]/package:shrink-0 @[12rem]/package:flex-nowrap">
                                        <PackageTotalChip className="text-[10px] @[12rem]/package:text-sm">
                                            {formatSunflowers(pkg.sunflowers)}
                                        </PackageTotalChip>
                                        <ExpandDown className="size-3 text-foreground/75 transition-transform duration-200 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-open:rotate-180 motion-reduce:transition-none @[12rem]/package:size-4" />
                                    </span>
                                </summary>
                                <div className="pb-1 pt-0.5">
                                    {breakdownRows}
                                </div>
                            </details>
                        </>
                    ) : (
                        <div
                            data-package-total
                            className="mt-1 flex min-w-0 flex-col items-start justify-between gap-0.5 py-2 @[12rem]/package:flex-row @[12rem]/package:items-baseline @[12rem]/package:gap-3"
                        >
                            <Typography
                                level="body3"
                                bold
                                uppercase
                                className="shrink-0 whitespace-nowrap text-[10px] leading-tight text-foreground/75 @[12rem]/package:text-xs"
                            >
                                Ukupno
                            </Typography>
                            <PackageTotalChip className="text-[10px] @[12rem]/package:text-sm">
                                {formatSunflowers(pkg.sunflowers)}
                            </PackageTotalChip>
                        </div>
                    )}

                    <div className="mt-auto pt-2 @[12rem]/package:pt-3">
                        <GameCandyButton
                            data-package-cta
                            size="sm"
                            fullWidth
                            tone={isPopular ? 'grass' : 'cream'}
                            className="px-1 text-xs tabular-nums @[12rem]/package:px-3 @[12rem]/package:text-sm"
                            aria-busy={loading || undefined}
                            disabled={disabled || loading}
                            startDecorator={
                                loading ? (
                                    <Spinner
                                        loadingLabel="Učitavanje"
                                        className="shrink-0"
                                    />
                                ) : undefined
                            }
                            onClick={onSelect}
                        >
                            <span className="sr-only">
                                Odaberi {pkg.name} za{' '}
                            </span>
                            <span data-package-price>{packagePrice(pkg)}</span>
                        </GameCandyButton>
                    </div>
                </div>
            </div>
        </div>
    );
}
