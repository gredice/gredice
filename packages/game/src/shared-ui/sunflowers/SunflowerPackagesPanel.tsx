'use client';

import { Alert } from '@gredice/ui/Alert';
import { useSearchParam } from '@gredice/ui/hooks';
import { Check } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { SunflowerPackageVisual } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGameAnalytics } from '../../analytics/GameAnalyticsContext';
import { currentAccountKeys } from '../../hooks/useCurrentAccount';
import {
    SunflowerPackageCheckoutError,
    useSunflowerPackageCheckout,
} from '../../hooks/useSunflowerPackageCheckout';
import {
    type SunflowerPackageData,
    sunflowerPackageKeys,
    useSunflowerPackages,
} from '../../hooks/useSunflowerPackages';
import { formatSunflowers } from '../../utils/sunflowerPricing';
import { gameRiseInClassName } from '../game-motion';
import { GameCandyButton, gameCardClassName } from '../game-pieces/GamePieces';
import { SunflowerPackageCard } from './SunflowerPackageCard';

function CandySpinner({ loading }: { loading: boolean }) {
    return loading ? (
        <Spinner loadingLabel="Učitavanje" className="shrink-0" />
    ) : null;
}

function packagesByCodes(
    packages: SunflowerPackageData[],
    codes: string[] | undefined,
) {
    const byCode = new Map(packages.map((pkg) => [pkg.code, pkg]));
    return (codes ?? [])
        .map((code) => byCode.get(code) ?? null)
        .filter((pkg) => pkg !== null);
}

export function SunflowerPackagesPanel() {
    const { data, isError, isLoading } = useSunflowerPackages();
    const checkout = useSunflowerPackageCheckout();
    const queryClient = useQueryClient();
    const { track } = useGameAnalytics();
    const [returnStatus, setReturnStatus] = useSearchParam('status');
    const [checkoutStatus, setCheckoutStatus] = useState<
        'success' | 'cancel' | null
    >(null);
    const [activeCheckoutCode, setActiveCheckoutCode] = useState<string | null>(
        null,
    );
    const [upsellTriggerCode, setUpsellTriggerCode] = useState<string | null>(
        null,
    );
    const didTrackCatalogView = useRef(false);

    useEffect(() => {
        if (returnStatus !== 'success' && returnStatus !== 'cancel') {
            return;
        }
        setCheckoutStatus(returnStatus);
        setReturnStatus(undefined);
        queryClient.invalidateQueries({ queryKey: currentAccountKeys });
        queryClient.invalidateQueries({ queryKey: sunflowerPackageKeys });
    }, [queryClient, returnStatus, setReturnStatus]);

    const packages = data?.packages ?? [];
    const initialOffers = useMemo(
        () =>
            packagesByCodes(packages, data?.groups.initialOffer).filter(
                (pkg) => pkg.eligible,
            ),
        [data?.groups.initialOffer, packages],
    );
    const mainPackages = useMemo(
        () => packagesByCodes(packages, data?.groups.main),
        [data?.groups.main, packages],
    );

    useEffect(() => {
        if (!data || didTrackCatalogView.current) {
            return;
        }
        didTrackCatalogView.current = true;
        track('sunflower_package_catalog_viewed', {
            package_count: data.packages.length,
            initial_offer_count: initialOffers.length,
            main_package_count: mainPackages.length,
        });
    }, [data, initialOffers.length, mainPackages.length, track]);

    const upsellPackage = packages.find(
        (pkg) =>
            pkg.role === 'upsell' &&
            pkg.upsellTriggerCode === upsellTriggerCode &&
            pkg.eligible,
    );
    const upsellTriggerPackage = mainPackages.find(
        (pkg) => pkg.code === upsellTriggerCode,
    );

    function startCheckout(
        pkg: SunflowerPackageData,
        source: 'direct' | 'upsell_accept' | 'upsell_decline',
    ) {
        setActiveCheckoutCode(pkg.code);
        track('sunflower_package_selected', {
            package_code: pkg.code,
            package_role: pkg.role,
            price_cents: pkg.priceCents,
            source,
            sunflowers: pkg.sunflowers,
        });
        if (source === 'upsell_accept') {
            track('sunflower_package_upsell_accepted', {
                package_code: pkg.code,
                trigger_package_code: pkg.upsellTriggerCode,
            });
        }
        if (source === 'upsell_decline') {
            track('sunflower_package_upsell_declined', {
                package_code: pkg.code,
                upsell_package_code: upsellPackage?.code ?? null,
            });
        }
        checkout.mutate(
            { code: pkg.code },
            {
                onSettled: () => setActiveCheckoutCode(null),
            },
        );
    }

    function handleMainPackage(pkg: SunflowerPackageData) {
        const nextUpsell = packages.find(
            (candidate) =>
                candidate.role === 'upsell' &&
                candidate.upsellTriggerCode === pkg.code &&
                candidate.eligible,
        );
        if (!nextUpsell) {
            startCheckout(pkg, 'direct');
            return;
        }
        setUpsellTriggerCode(pkg.code);
        track('sunflower_package_upsell_shown', {
            package_code: nextUpsell.code,
            trigger_package_code: pkg.code,
        });
    }

    function packageCard(pkg: SunflowerPackageData, featured = false) {
        return (
            <SunflowerPackageCard
                key={pkg.code}
                pkg={pkg}
                featured={featured}
                disabled={!pkg.eligible || checkout.isPending}
                loading={activeCheckoutCode === pkg.code}
                onSelect={() =>
                    pkg.role === 'main'
                        ? handleMainPackage(pkg)
                        : startCheckout(pkg, 'direct')
                }
            />
        );
    }

    const checkoutError =
        checkout.error instanceof SunflowerPackageCheckoutError
            ? checkout.error.reason
            : checkout.error
              ? 'checkout_failed'
              : null;

    return (
        <Stack
            spacing={4}
            className="@container/sunflower-packages min-w-0"
            data-sunflower-packages-panel
        >
            <Stack spacing={1}>
                <Typography level="h5" className="font-extrabold">
                    Paketi suncokreta
                </Typography>
                <Typography
                    level="body3"
                    className="font-semibold text-muted-foreground"
                >
                    Nadoplati Gredice saldo za sadnju, zalijevanje,
                    plijevljenje, fotografiranje, berbu i dostavu.
                </Typography>
            </Stack>

            {checkoutStatus === 'success' ? (
                <Alert color="success" startDecorator={<Check />}>
                    Plaćanje je zaprimljeno. Ako se saldo još nije promijenio,
                    pričekaj trenutak dok se uplata obradi.
                </Alert>
            ) : null}
            {checkoutStatus === 'cancel' ? (
                <Alert color="neutral">
                    Plaćanje je otkazano. Paket možeš ponovno odabrati kad
                    želiš.
                </Alert>
            ) : null}
            {checkoutError ? (
                <Alert color="warning">
                    {checkoutError === 'already_used'
                        ? 'Ova jednokratna ponuda je već iskorištena na tvom računu.'
                        : 'Paket trenutno nije moguće kupiti. Pokušaj ponovno za nekoliko trenutaka.'}
                </Alert>
            ) : null}
            {isError ? (
                <Alert color="warning">
                    Paketi se trenutno ne mogu učitati, ali saldo i aktivnosti
                    su i dalje dostupni.
                </Alert>
            ) : null}
            {isLoading ? (
                <div className="min-h-32 animate-pulse rounded-[1.25rem] bg-tertiary/25 motion-reduce:animate-none" />
            ) : null}

            {initialOffers.length > 0 || mainPackages.length > 0 ? (
                <div
                    className={cx(
                        'grid min-w-0 grid-cols-3 gap-x-1 gap-y-4 @[20rem]/sunflower-packages:gap-x-2 @[36rem]/sunflower-packages:gap-x-3',
                        gameRiseInClassName,
                    )}
                >
                    {initialOffers.map((pkg) => packageCard(pkg, true))}
                    {mainPackages.map((pkg) => packageCard(pkg))}
                </div>
            ) : null}

            {upsellPackage && upsellTriggerPackage ? (
                <div
                    className={cx(
                        gameCardClassName,
                        gameRiseInClassName,
                        'p-4',
                    )}
                >
                    <Stack spacing={4}>
                        <Row spacing={3} alignItems="start">
                            <SunflowerPackageVisual
                                packageCode={upsellPackage.code}
                                className="size-16 shrink-0"
                                aria-hidden
                            />
                            <Stack spacing={1}>
                                <Typography
                                    level="body1"
                                    className="font-extrabold"
                                >
                                    Želiš veći saldo?
                                </Typography>
                                <Typography
                                    level="body3"
                                    className="font-semibold text-muted-foreground"
                                >
                                    Umjesto paketa {upsellTriggerPackage.name}{' '}
                                    možeš uzeti {upsellPackage.name} s ukupno{' '}
                                    {formatSunflowers(upsellPackage.sunflowers)}{' '}
                                    suncokreta.
                                </Typography>
                            </Stack>
                        </Row>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <GameCandyButton
                                size="sm"
                                tone="grass"
                                className="whitespace-normal"
                                disabled={
                                    activeCheckoutCode === upsellPackage.code
                                }
                                startDecorator={
                                    <CandySpinner
                                        loading={
                                            activeCheckoutCode ===
                                            upsellPackage.code
                                        }
                                    />
                                }
                                onClick={() =>
                                    startCheckout(
                                        upsellPackage,
                                        'upsell_accept',
                                    )
                                }
                            >
                                {upsellPackage.cta ?? 'Odaberi veći paket'}
                            </GameCandyButton>
                            <GameCandyButton
                                size="sm"
                                tone="cream"
                                className="whitespace-normal"
                                disabled={
                                    activeCheckoutCode ===
                                    upsellTriggerPackage.code
                                }
                                startDecorator={
                                    <CandySpinner
                                        loading={
                                            activeCheckoutCode ===
                                            upsellTriggerPackage.code
                                        }
                                    />
                                }
                                onClick={() =>
                                    startCheckout(
                                        upsellTriggerPackage,
                                        'upsell_decline',
                                    )
                                }
                            >
                                Nastavi s {upsellTriggerPackage.name}
                            </GameCandyButton>
                        </div>
                        <button
                            type="button"
                            className="self-center rounded-full px-3 py-1.5 font-bold text-muted-foreground text-sm hover:bg-tertiary/25 hover:text-foreground focus-visible:outline-3 focus-visible:outline-primary"
                            onClick={() => setUpsellTriggerCode(null)}
                        >
                            Vrati me na pakete
                        </button>
                    </Stack>
                </div>
            ) : null}
        </Stack>
    );
}
