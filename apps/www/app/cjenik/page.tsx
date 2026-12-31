import { isPlantingPrice } from '@gredice/js/pricing';
import { minimumShoppingCartAmountEur } from '@gredice/js/shoppingCart';
import { getPublishedPriceList } from '@gredice/storage';
import { Alert } from '@gredice/ui/Alert';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { Container } from '@gredice/ui/Container';
import {
    GameDeliveryIcon,
    GameReceiptIcon,
    GameSeedlingIcon,
    GameSunflowerIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import {
    ArrowDownToLine,
    History,
    Info,
    Navigate,
    Warning,
} from '@gredice/ui/icons';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { Card, CardContent, CardHeader } from '../../components/shared/Card';
import { CtaBand } from '../../components/shared/CtaBand';
import { FeedbackModal } from '../../components/shared/feedback/FeedbackModal';
import { PageSectionNav } from '../../components/shared/PageSectionNav';
import { StartingPriceHighlightChip } from '../../components/shared/StartingPriceHighlightChip';
import { ServicePageHeader } from '../../components/shared/seo/ServicePageHeader';
import { formatPrice } from '../../lib/formatPrice';
import { getHqLocationsData } from '../../lib/getHqLocationsData';
import { getOperationsData } from '../../lib/plants/getOperationsData';
import { getPlantSortsData } from '../../lib/plants/getPlantSortsData';
import { getPlantsData } from '../../lib/plants/getPlantsData';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { getPublicSunflowerPackages } from '../../lib/sunflowerPackages';
import { sunflowerRateLabel } from '../../lib/sunflowerRate';
import { KnownPages } from '../../src/KnownPages';
import { raisedBedBilling } from '../../src/raisedBedBilling';
import { CatalogRow } from './CatalogRow';
import { GardenCostExamples } from './GardenCostExamples';
import {
    type PricingCatalogItem,
    PricingCatalogList,
} from './PricingCatalogList';
import { PricingHistoryReference } from './PricingHistoryReference';
import { getPricingExamples } from './pricingExamples';
import { getPricingCatalogHistory, pricingHistoryKey } from './pricingHistory';
import {
    buildDeliveryPricingRows,
    buildOperationPricingRows,
    buildPlantPricingRows,
} from './pricingRows';

// The rolling price-history window changes between directory edits.
export const dynamic = 'force-dynamic';

export const metadata = createPublicMetadata({
    title: 'Koliko košta vlastita gredica? Cjenik i primjeri',
    description:
        'Pogledaj kako se u Gredicama računaju sadnja, njega, berba i dostava. Usporedi aktualne cijene i primjere troškova svoje gredice.',
    path: KnownPages.Pricing,
    eyebrow: 'Ponuda Gredica',
});

const sunflowerFormatter = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 0,
});

function CatalogSectionHeader({
    description,
    headingId,
    icon,
    title,
}: {
    description: string;
    headingId: string;
    icon: ReactNode;
    title: string;
}) {
    return (
        <CardHeader className="p-4 pb-2">
            <div className="flex min-w-0 items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&>svg]:size-7">
                    {icon}
                </span>
                <div className="min-w-0">
                    <h2
                        className="text-xl font-semibold tracking-tight"
                        id={headingId}
                    >
                        {title}
                    </h2>
                    <Typography level="body2" secondary className="mt-1">
                        {description}
                    </Typography>
                </div>
            </div>
        </CardHeader>
    );
}

export default async function PricingPage() {
    const [
        plantsData,
        plantSortsData,
        operationsData,
        hqLocations,
        sunflowerPackages,
        publication,
    ] = await Promise.all([
        getPlantsData(),
        getPlantSortsData(),
        getOperationsData(),
        getHqLocationsData(),
        getPublicSunflowerPackages(),
        getPublishedPriceList().catch(() => {
            console.error(
                'Failed to load the published price list for pricing examples',
            );
            return null;
        }),
    ]);

    const plantPricingRows = buildPlantPricingRows(plantsData, plantSortsData);
    const operationPricingRows = buildOperationPricingRows(operationsData);
    const deliveryPricingRows = buildDeliveryPricingRows(
        hqLocations,
        KnownPages.Delivery,
    );
    const pricingHistory = await getPricingCatalogHistory({
        sunflowerPackages,
        plantRows: plantPricingRows,
        operationRows: operationPricingRows,
        deliveryRows: deliveryPricingRows,
    });

    const plantItems: PricingCatalogItem[] = plantPricingRows.map((row) => {
        const isAvailable = row.availableInStore && isPlantingPrice(row.price);
        return {
            id: row.id,
            filter: row.kind,
            searchText: `${row.label} ${row.kind === 'sort' ? row.parentLabel : 'biljka'}`,
            content: (
                <CatalogRow
                    currentValue={
                        isAvailable ? formatPrice(row.price) : 'Nije dostupno'
                    }
                    href={row.href}
                    historyValue={
                        isAvailable ? (
                            <PricingHistoryReference
                                currentPrice={row.price}
                                history={
                                    pricingHistory[
                                        pricingHistoryKey(
                                            row.kind === 'plant'
                                                ? 'plant'
                                                : 'plantSort',
                                            row.entityId,
                                        )
                                    ]
                                }
                            />
                        ) : undefined
                    }
                    subtitle={
                        row.kind === 'plant'
                            ? 'Biljka'
                            : `Sorta · ${row.parentLabel}`
                    }
                    title={row.label}
                    visual={
                        row.kind === 'plant' ? (
                            <PlantOrSortImage
                                alt={`Slika biljke ${row.label}`}
                                className="size-10 object-cover"
                                height={40}
                                plant={row.plant}
                                width={40}
                            />
                        ) : (
                            <PlantOrSortImage
                                alt={`Slika sorte ${row.label}`}
                                className="size-10 object-cover"
                                height={40}
                                plantSort={row.plantSort}
                                width={40}
                            />
                        )
                    }
                />
            ),
        };
    });

    const operationItems: PricingCatalogItem[] = operationPricingRows.map(
        (row) => {
            const isAvailable = row.availability === 'available';
            const isInternal = row.availability === 'internal';
            return {
                id: row.id,
                filter: row.availability,
                searchText: `${row.label} ${row.stageLabel} ${
                    isInternal
                        ? 'interna radnja bez naplate OPG partneri'
                        : isAvailable
                          ? 'dostupno'
                          : 'nije dostupno'
                }`,
                content: (
                    <CatalogRow
                        badge={
                            isInternal ? (
                                <Chip color="warning" size="sm" variant="soft">
                                    Interna radnja
                                </Chip>
                            ) : undefined
                        }
                        currentValue={
                            isInternal
                                ? 'Bez naplate'
                                : isAvailable
                                  ? formatPrice(row.price)
                                  : 'Nije dostupno'
                        }
                        href={row.href}
                        historyValue={
                            isAvailable ? (
                                <PricingHistoryReference
                                    currentPrice={row.price}
                                    history={
                                        pricingHistory[
                                            pricingHistoryKey(
                                                'operation',
                                                row.entityId,
                                            )
                                        ]
                                    }
                                />
                            ) : undefined
                        }
                        subtitle={
                            isInternal
                                ? `${row.stageLabel} · Za OPG partnere`
                                : row.stageLabel
                        }
                        title={row.label}
                        visual={
                            <OperationImage
                                variant="game"
                                className="size-full! rounded-md bg-muted text-muted-foreground"
                                operation={row.operation}
                                size={64}
                            />
                        }
                        visualSize="lg"
                    />
                ),
            };
        },
    );

    return (
        <Container className="pb-12" maxWidth="lg" padded={false}>
            <Stack spacing={6}>
                <ServicePageHeader service="garden" label="Cjenik" />
                <PageSectionNav
                    label="Dijelovi cjenika"
                    items={[
                        {
                            id: 'primjeri',
                            label: 'Primjeri',
                            icon: (
                                <GameReceiptIcon
                                    aria-hidden
                                    className="size-5"
                                />
                            ),
                        },
                        {
                            id: 'suncokreti',
                            label: 'Paketi suncokreta',
                            icon: (
                                <GameSunflowerIcon
                                    aria-hidden
                                    className="size-5"
                                />
                            ),
                        },
                        {
                            id: 'biljke-i-sorte',
                            label: 'Biljke i sorte',
                            icon: (
                                <GameSeedlingIcon
                                    aria-hidden
                                    className="size-5"
                                />
                            ),
                        },
                        {
                            id: 'radnje',
                            label: 'Radnje',
                            icon: (
                                <GameToolsIcon aria-hidden className="size-5" />
                            ),
                        },
                        {
                            id: 'dostava',
                            label: 'Dostava',
                            icon: (
                                <GameDeliveryIcon
                                    aria-hidden
                                    className="size-5"
                                />
                            ),
                        },
                    ]}
                    className="mt-2"
                />
                <header className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 sm:gap-x-6">
                    <div className="space-y-3">
                        <Suspense fallback={null}>
                            <StartingPriceHighlightChip kind="planting" />
                        </Suspense>
                        <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-5xl">
                            Koliko košta vlastita gredica?
                        </h1>
                    </div>
                    <GameReceiptIcon
                        aria-hidden
                        className="size-16 sm:row-span-2 sm:size-32 lg:size-36"
                    />
                    <p className="col-span-full max-w-2xl text-muted-foreground sm:col-span-1 sm:text-lg">
                        Trošak ovisi o tome što želiš posaditi i koje radnje
                        naručiš tijekom uzgoja.
                    </p>
                </header>

                <GardenCostExamples
                    {...getPricingExamples(
                        publication,
                        plantPricingRows,
                        plantSortsData,
                        operationPricingRows,
                    )}
                />

                <Typography
                    level="body2"
                    secondary
                    className="flex items-start gap-2 rounded-xl bg-muted/50 p-4"
                >
                    <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
                    <span>
                        Minimalna vrijednost narudžbe iznosi{' '}
                        {formatPrice(minimumShoppingCartAmountEur)}. Za narudžbe
                        koje sadrže samo Outlet presadnice nema minimalnog
                        iznosa narudžbe. Iznose ispod 0,50 € u Outletu možeš
                        platiti suncokretima.
                    </span>
                </Typography>

                <section aria-labelledby="postavljanje-gredice">
                    <Stack spacing={2}>
                        <Typography
                            component="h2"
                            id="postavljanje-gredice"
                            level="h4"
                        >
                            {raisedBedBilling.heading}
                        </Typography>
                        <Typography level="body2" secondary>
                            {raisedBedBilling.starter}
                        </Typography>
                        <Typography level="body2" secondary>
                            {raisedBedBilling.additional}
                        </Typography>
                    </Stack>
                </section>

                <Card className="scroll-mt-28" id="suncokreti">
                    <CatalogSectionHeader
                        description={`Kupnjom paketa nadopunjuješ saldo. Kad platiš suncokretima, s tog se salda skida iznos narudžbe. Zbog bonusa ili neiskorištenog salda uplata i potrošnja mogu se razlikovati. Orijentacijski odnos je ${sunflowerRateLabel}.`}
                        headingId="suncokreti-naslov"
                        icon={<GameSunflowerIcon aria-hidden />}
                        title="Paketi suncokreta"
                    />
                    <CardContent className="p-4 pt-2">
                        {sunflowerPackages.length > 0 ? (
                            <div className="overflow-hidden rounded-lg border">
                                {sunflowerPackages.map((pkg) => (
                                    <div
                                        className="border-b last:border-b-0"
                                        key={pkg.code}
                                    >
                                        <CatalogRow
                                            currentValue={formatPrice(
                                                pkg.priceEur,
                                            )}
                                            href={KnownPages.Sunflowers}
                                            historyValue={
                                                <PricingHistoryReference
                                                    currentPrice={pkg.priceEur}
                                                    history={
                                                        pricingHistory[
                                                            pricingHistoryKey(
                                                                'sunflowerPackage',
                                                                pkg.entityId,
                                                            )
                                                        ]
                                                    }
                                                />
                                            }
                                            subtitle={`${sunflowerFormatter.format(pkg.sunflowers)} suncokreta${
                                                pkg.bonusSunflowers > 0
                                                    ? `, od toga ${sunflowerFormatter.format(pkg.bonusSunflowers)} bonus`
                                                    : ''
                                            } · ${
                                                pkg.isOneTime
                                                    ? 'Jednokratna ponuda'
                                                    : (pkg.tag ??
                                                      'Paket suncokreta')
                                            }`}
                                            title={pkg.name}
                                            visual={
                                                <GameSunflowerIcon
                                                    aria-hidden
                                                    className="size-5 text-primary"
                                                />
                                            }
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <Alert color="neutral" startDecorator={<Warning />}>
                                <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <span>
                                        Paketi se trenutno ne mogu učitati.
                                        Aktualni saldo i kupnja dostupni su u
                                        vrtu.
                                    </span>
                                    <Button
                                        className="shrink-0"
                                        href={KnownPages.GardenApp}
                                        size="sm"
                                        variant="outlined"
                                    >
                                        Moj vrt
                                    </Button>
                                </div>
                            </Alert>
                        )}
                        <Typography level="body2" secondary className="mt-3">
                            Detalje o saldu, bonusima i korištenju pročitaj na
                            stranici{' '}
                            <Link
                                className="underline underline-offset-2"
                                href={KnownPages.Sunflowers}
                            >
                                Suncokreti
                            </Link>
                            .
                        </Typography>
                    </CardContent>
                </Card>

                <Card className="scroll-mt-28" id="biljke-i-sorte">
                    <CatalogSectionHeader
                        description="Plaćaš po sadnji. Ako sorta nema svoju cijenu, vrijedi cijena biljke."
                        headingId="biljke-i-sorte-naslov"
                        icon={<GameSeedlingIcon aria-hidden />}
                        title="Biljke i sorte"
                    />
                    <CardContent className="p-4 pt-2">
                        <PricingCatalogList
                            emptyMessage="Nema biljaka ili sorti koje odgovaraju pretrazi."
                            filters={[
                                { label: 'Sve', value: 'all' },
                                { label: 'Biljke', value: 'plant' },
                                { label: 'Sorte', value: 'sort' },
                            ]}
                            items={plantItems}
                            searchLabel="Pretraži biljke i sorte"
                        />
                        <Typography level="body2" secondary className="mt-3">
                            Za biljke i sorte vrijedi{' '}
                            <Link
                                className="underline underline-offset-2"
                                href={KnownPages.Refunds}
                            >
                                30-dnevna politika povrata novca
                            </Link>
                            .
                        </Typography>
                    </CardContent>
                </Card>

                <Card className="scroll-mt-28" id="radnje">
                    <CatalogSectionHeader
                        description="Cijene po radnji, uključujući jasno označene interne i trenutno nedostupne radnje."
                        headingId="radnje-naslov"
                        icon={<GameToolsIcon aria-hidden />}
                        title="Radnje"
                    />
                    <CardContent className="p-4 pt-2">
                        <PricingCatalogList
                            emptyMessage="Nema radnji koje odgovaraju pretrazi."
                            filters={[
                                { label: 'Sve', value: 'all' },
                                { label: 'Dostupne', value: 'available' },
                                { label: 'Interne', value: 'internal' },
                                {
                                    label: 'Nije dostupno',
                                    value: 'unavailable',
                                },
                            ]}
                            items={operationItems}
                            searchLabel="Pretraži radnje"
                        />
                        <Typography level="body2" secondary className="mt-3">
                            Za dostupne radnje koje se naplaćuju vrijedi{' '}
                            <Link
                                className="underline underline-offset-2"
                                href={KnownPages.Refunds}
                            >
                                30-dnevna politika povrata novca
                            </Link>
                            .
                        </Typography>
                    </CardContent>
                </Card>

                <Card className="scroll-mt-28" id="dostava">
                    <CatalogSectionHeader
                        description="Dostava unutar Grada Zagreba i osobno preuzimanje su besplatni. Drugdje u Hrvatskoj plaćaš svaki kilometar vožnje od Gredice HQ-a."
                        headingId="dostava-naslov"
                        icon={<GameDeliveryIcon aria-hidden />}
                        title="Dostava"
                    />
                    <CardContent className="p-4 pt-2">
                        <div className="overflow-hidden rounded-lg border">
                            {deliveryPricingRows.map((row) => (
                                <div
                                    className="border-b last:border-b-0"
                                    key={row.id}
                                >
                                    <CatalogRow
                                        currentValue={`${formatPrice(row.pricePerKilometer)} / km`}
                                        href={row.href}
                                        historyValue={
                                            <PricingHistoryReference
                                                currentPrice={
                                                    row.pricePerKilometer
                                                }
                                                history={
                                                    pricingHistory[
                                                        pricingHistoryKey(
                                                            'hqLocations',
                                                            row.entityId,
                                                        )
                                                    ]
                                                }
                                            />
                                        }
                                        subtitle={`Do ${row.zoneRadius} km vožnje`}
                                        title={row.label}
                                        visual={
                                            <GameDeliveryIcon
                                                aria-hidden
                                                className="size-6"
                                            />
                                        }
                                    />
                                </div>
                            ))}
                        </div>
                        <div className="mt-3 flex justify-end">
                            <Button
                                endDecorator={<Navigate className="size-4" />}
                                href={KnownPages.Delivery}
                                variant="solid"
                            >
                                Više o dostavi
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="p-4 pb-2">
                        <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                                <ArrowDownToLine className="size-5" />
                            </span>
                            <div>
                                <h2
                                    className="text-xl font-semibold tracking-tight"
                                    id="preuzmi-cjenik"
                                >
                                    Preuzmi cjenik
                                </h2>
                                <Typography
                                    level="body2"
                                    secondary
                                    className="mt-1"
                                >
                                    Aktualni CSV cjenik i arhiva prethodno
                                    objavljenih verzija.
                                </Typography>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2 p-4 pt-2 sm:flex-row">
                        <Button
                            href="/cjenik/cjenik.csv"
                            startDecorator={
                                <ArrowDownToLine className="size-4" />
                            }
                        >
                            Preuzmi CSV cjenik
                        </Button>
                        <Button
                            color="neutral"
                            href="/cjenik/preuzimanje"
                            startDecorator={<History className="size-4" />}
                            variant="outlined"
                        >
                            Prethodne verzije
                        </Button>
                    </CardContent>
                </Card>

                <RelatedFaq placement="pricing" />
                <CtaBand
                    id="pricing-cta-title"
                    title="Kreni s prvom gredicom."
                    description="U košarici provjeri ukupan iznos prije potvrde."
                    secondaryAction={{
                        href: KnownPages.FirstRaisedBedGuide,
                        label: 'Vodič za prvu gredicu',
                    }}
                />
                <Row spacing={4} className="pt-4">
                    <Typography level="body1">
                        Jesu li ti informacije korisne?
                    </Typography>
                    <FeedbackModal topic="www/pricing" />
                </Row>
            </Stack>
        </Container>
    );
}
