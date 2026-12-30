import { minimumShoppingCartAmountEur } from '@gredice/js/shoppingCart';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { Container } from '@gredice/ui/Container';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import {
    SunflowerPackageVisual,
    sunflowerMascotArtwork,
} from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import Link from 'next/link';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from '../../components/shared/Card';
import { RewardsNav } from '../../components/shared/RewardsNav';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { StructuredDataScript } from '../../components/shared/seo/StructuredDataScript';
import {
    createPublicMetadata,
    PUBLIC_SITE_ORIGIN,
} from '../../lib/seo/publicMetadata';
import {
    getPublicSunflowerPackages,
    type PublicSunflowerPackage,
} from '../../lib/sunflowerPackages';
import { sunflowerRateLabel, sunflowersPerEuro } from '../../lib/sunflowerRate';
import { KnownPages } from '../../src/KnownPages';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Suncokreti i Gredice saldo',
    description:
        'Suncokreti su unaprijed plaćeni Gredice bodovi za vrtne akcije. Pogledaj pakete, bonus suncokrete i pravila korištenja salda.',
    path: KnownPages.Sunflowers,
    eyebrow: 'Gredice saldo',
});

const sunflowerFormatter = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 0,
});
const priceCurrency = 'EUR';
const inStock = 'https://schema.org/InStock';
const limitedAvailability = 'https://schema.org/LimitedAvailability';
const euroFormatter = new Intl.NumberFormat('hr-HR', {
    currency: priceCurrency,
    style: 'currency',
});

function packagePrice(pkg: PublicSunflowerPackage) {
    return euroFormatter.format(pkg.priceCents / 100);
}

function packageCtaUrl() {
    return `${KnownPages.GardenApp}/?pregled=suncokreti`;
}

function packageCard(pkg: PublicSunflowerPackage) {
    return (
        <Card key={pkg.code} className="h-full border-tertiary border-b-4">
            <CardHeader>
                <SunflowerPackageVisual
                    packageCode={pkg.code}
                    className="mb-3 h-28 w-full"
                    aria-hidden
                />
                <div className="flex items-start justify-between gap-3">
                    <Stack spacing={1}>
                        <CardTitle>{pkg.name}</CardTitle>
                        {pkg.tag ? (
                            <Chip size="sm" variant="soft">
                                {pkg.tag}
                            </Chip>
                        ) : null}
                    </Stack>
                    <Typography level="body1" bold className="tabular-nums">
                        {packagePrice(pkg)}
                    </Typography>
                </div>
            </CardHeader>
            <CardContent>
                <Stack spacing={3}>
                    <Typography
                        level="h3"
                        component="p"
                        className="tabular-nums"
                    >
                        {sunflowerFormatter.format(pkg.sunflowers)}
                        <GameSunflowerIcon className="ml-1 inline-block size-6 align-text-bottom" />
                    </Typography>
                    {pkg.bonusSunflowers > 0 ? (
                        <Typography level="body2" className="text-primary">
                            Uključeno{' '}
                            {sunflowerFormatter.format(pkg.bonusSunflowers)}{' '}
                            bonus suncokreta
                        </Typography>
                    ) : null}
                    {pkg.descriptionShort ? (
                        <Typography level="body2" secondary>
                            {pkg.descriptionShort}
                        </Typography>
                    ) : null}
                    {pkg.isOneTime ? (
                        <Typography level="body3" secondary>
                            Jednokratna ponuda po korisničkom računu.
                        </Typography>
                    ) : null}
                    <Button
                        href={packageCtaUrl()}
                        endDecorator={<Navigate className="size-4" />}
                    >
                        {pkg.cta ?? 'Kupi paket'}
                    </Button>
                </Stack>
            </CardContent>
        </Card>
    );
}

export default async function SunflowersPage() {
    const packages = await getPublicSunflowerPackages();
    const renderPackage = (pkg: PublicSunflowerPackage) => packageCard(pkg);
    const initialOffer = packages.filter(
        (pkg) => pkg.role === 'initial_one_time',
    );
    const mainPackages = packages.filter(
        (pkg) => pkg.role === 'main' && pkg.showInPrimaryList,
    );
    // The catalogue total already includes the bonus. Use a repeatable offer
    // and a sample order at the same minimum as checkout.
    const exampleCost = Math.round(
        minimumShoppingCartAmountEur * sunflowersPerEuro,
    );
    const examplePackage = mainPackages.find(
        (pkg) => !pkg.isOneTime && pkg.sunflowers >= exampleCost,
    );
    const upsellPackages = packages.filter((pkg) => pkg.role === 'upsell');
    const offers = [...initialOffer, ...mainPackages, ...upsellPackages].map(
        (pkg) => ({
            '@type': 'Offer',
            name: pkg.name,
            description: pkg.descriptionShort ?? undefined,
            price: pkg.priceCents / 100,
            priceCurrency,
            availability:
                pkg.isOneTime || pkg.upsellTriggerCode
                    ? limitedAvailability
                    : inStock,
            url: packageCtaUrl(),
        }),
    );
    const [firstOffer] = offers;
    const prices = offers.map((offer) => offer.price);

    return (
        <Container maxWidth="lg" padded={false} className="py-8 sm:py-12">
            {firstOffer && (
                <StructuredDataScript
                    data={{
                        '@context': 'https://schema.org',
                        '@type': 'Product',
                        name: 'Paketi suncokreta',
                        description:
                            'Unaprijed plaćeni Gredice bodovi za vrtne akcije u tvojoj gredici.',
                        url: new URL(KnownPages.Sunflowers, PUBLIC_SITE_ORIGIN)
                            .href,
                        offers:
                            offers.length === 1
                                ? firstOffer
                                : {
                                      '@type': 'AggregateOffer',
                                      lowPrice: Math.min(...prices),
                                      highPrice: Math.max(...prices),
                                      offerCount: offers.length,
                                      priceCurrency,
                                      availability: offers.some(
                                          (offer) =>
                                              offer.availability === inStock,
                                      )
                                          ? inStock
                                          : limitedAvailability,
                                      offers,
                                  },
                    }}
                />
            )}
            <PublicBreadcrumbs
                className="mb-8"
                items={[
                    { label: 'Početna', href: KnownPages.Landing },
                    { label: 'Suncokreti' },
                ]}
            />
            <Stack spacing={8}>
                <header className="grid items-center gap-6 lg:grid-cols-[1.4fr_1fr] lg:gap-10">
                    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-3">
                        <div className="space-y-3">
                            <p className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                                <GameSunflowerIcon
                                    aria-hidden
                                    className="size-6"
                                />
                                Gredice saldo
                            </p>
                            <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
                                Suncokreti
                            </h1>
                        </div>
                        <Image
                            src={sunflowerMascotArtwork}
                            alt=""
                            className="size-16 sm:row-span-2 sm:size-36"
                            width={144}
                            height={144}
                            priority
                        />
                        <p className="col-span-full max-w-xl text-muted-foreground sm:col-span-1 sm:text-lg">
                            Suncokretima plaćaš sadnju, njegu i berbu u svojoj
                            gredici. Pri plaćanju vrijedi orijentacijski odnos{' '}
                            <strong className="text-foreground">
                                {sunflowerRateLabel}
                            </strong>
                            .
                        </p>
                        <div className="col-span-full flex flex-wrap gap-3">
                            <Button
                                href={packageCtaUrl()}
                                endDecorator={<Navigate className="size-4" />}
                            >
                                Otvori vrt
                            </Button>
                            <Button
                                href={KnownPages.Pricing}
                                variant="outlined"
                            >
                                Pogledaj cjenik
                            </Button>
                        </div>
                    </div>
                    {examplePackage && (
                        <section
                            aria-labelledby="sunflower-example"
                            className="earth-card rounded-2xl border border-b-4 p-5 sm:p-6"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <h2
                                        id="sunflower-example"
                                        className="text-lg font-semibold"
                                    >
                                        Primjer potrošnje
                                    </h2>
                                    <p className="text-sm">
                                        {examplePackage.name} ·{' '}
                                        {packagePrice(examplePackage)}
                                    </p>
                                </div>
                                <SunflowerPackageVisual
                                    aria-hidden
                                    packageCode={examplePackage.code}
                                    className="size-16 shrink-0"
                                />
                            </div>
                            <dl className="mt-3 space-y-2 text-sm tabular-nums">
                                <div className="flex justify-between gap-2">
                                    <dt>Suncokreti iz paketa</dt>
                                    <dd>
                                        {sunflowerFormatter.format(
                                            examplePackage.sunflowers,
                                        )}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2">
                                    <dt>
                                        Narudžba od{' '}
                                        {euroFormatter.format(
                                            minimumShoppingCartAmountEur,
                                        )}
                                    </dt>
                                    <dd>
                                        −
                                        {sunflowerFormatter.format(exampleCost)}
                                    </dd>
                                </div>
                                <div className="flex justify-between gap-2 border-t pt-3 font-semibold">
                                    <dt>Preostali suncokreti</dt>
                                    <dd>
                                        {sunflowerFormatter.format(
                                            examplePackage.sunflowers -
                                                exampleCost,
                                        )}
                                    </dd>
                                </div>
                            </dl>
                        </section>
                    )}
                </header>

                <RewardsNav current="sunflowers" />

                <section
                    className="space-y-4"
                    aria-labelledby="sunflower-packages-title"
                >
                    <Typography
                        level="h4"
                        component="h2"
                        id="sunflower-packages-title"
                    >
                        Paketi suncokreta
                    </Typography>
                    <p className="text-sm text-muted-foreground">
                        Uz svaki paket vidiš ukupan broj suncokreta koji se
                        dodaje na saldo. U taj je broj već uračunat eventualni
                        bonus.
                    </p>

                    {packages.length === 0 ? (
                        <Card>
                            <CardContent noHeader>
                                <Typography level="body2" secondary>
                                    Paketi se trenutno ne mogu učitati.
                                    Suncokrete možeš kupiti iz profila u vrtu
                                    čim je katalog dostupan.
                                </Typography>
                            </CardContent>
                        </Card>
                    ) : null}

                    {initialOffer.length > 0 ? (
                        <Stack spacing={2}>
                            <Typography level="body1" bold>
                                Početna ponuda
                            </Typography>
                            <div className="grid gap-4 md:grid-cols-2">
                                {initialOffer.map(renderPackage)}
                            </div>
                        </Stack>
                    ) : null}

                    {mainPackages.length > 0 ? (
                        <Stack spacing={2}>
                            <Typography level="body1" bold>
                                Glavni paketi
                            </Typography>
                            <div className="grid gap-4 md:grid-cols-3">
                                {mainPackages.map(renderPackage)}
                            </div>
                        </Stack>
                    ) : null}

                    {upsellPackages.length > 0 ? (
                        <Stack spacing={2}>
                            <Typography level="body1" bold>
                                Najveći paket
                            </Typography>
                            <div className="grid gap-4 md:grid-cols-2">
                                {upsellPackages.map(renderPackage)}
                            </div>
                        </Stack>
                    ) : null}
                </section>

                <section
                    className="space-y-4"
                    aria-labelledby="sunflower-how-title"
                >
                    <Typography
                        level="h4"
                        component="h2"
                        id="sunflower-how-title"
                    >
                        Kako funkcioniraju suncokreti
                    </Typography>
                    <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
                        <Card>
                            <CardHeader>
                                <CardTitle>Kako funkcionira saldo</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Stack spacing={3}>
                                    <Typography level="body1">
                                        Suncokreti su Gredice bodovi koje
                                        koristiš za vrtne akcije - sadnju,
                                        sjetvu, zalijevanje, plijevljenje,
                                        fotografiranje, berbu, dostavu i druge
                                        zadatke u svojoj gredici.
                                    </Typography>
                                    <Typography level="body2" secondary>
                                        Kod korištenja salda vrijedi
                                        orijentacijski odnos{' '}
                                        {sunflowerRateLabel}. Saldo se
                                        evidentira na korisničkom računu i
                                        dostupan je u vrtu nakon uspješne
                                        uplate.
                                    </Typography>
                                    <Typography level="body2" secondary>
                                        Suncokreti se mogu koristiti samo unutar
                                        Gredica, ne prenose se na druge
                                        korisnike i ne mijenjaju se za gotovinu
                                        osim kod zakonski obveznih ili odobrenih
                                        povrata.
                                    </Typography>
                                </Stack>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Korištenje u vrtu</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <Stack spacing={3}>
                                    <Typography level="body2" secondary>
                                        Pri potvrdi narudžbe vrtne akcije
                                        suncokreti se odmah oduzimaju sa salda.
                                        Ako se akcija otkaže prije obrade, iznos
                                        se vraća na saldo.
                                    </Typography>
                                    <Typography level="body2" secondary>
                                        Nakon izvršene akcije eventualni povrat
                                        ili korekciju rješava podrška, a
                                        dokumenti su dostupni u korisničkom
                                        profilu.
                                    </Typography>
                                    <Link
                                        className="font-medium text-primary underline-offset-4 hover:underline"
                                        href={KnownPages.Refunds}
                                    >
                                        Pravila povrata i korekcija
                                    </Link>
                                </Stack>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                <section
                    className="space-y-4"
                    aria-labelledby="sunflower-balance-rights"
                >
                    <Typography
                        level="h4"
                        component="h2"
                        id="sunflower-balance-rights"
                    >
                        Uplate, bonus i povrati
                    </Typography>
                    <Typography level="body2">
                        Cijena paketa, ukupan broj suncokreta i eventualni bonus
                        prikazani su uz ponudu. Bonus nije zasebna novčana
                        uplata. Orijentacijski odnos prema euru ne znači da se
                        svaki suncokret može isplatiti u novcu.
                    </Typography>
                    <Typography level="body2">
                        Otkazivanje neobrađene vrtne akcije vraća bodove na
                        raspoloživi saldo; ne vraća automatski raniju uplatu na
                        karticu. Za zahtjev za povrat uplate ili korekciju
                        naplaćene radnje navedi paket odnosno narudžbu na koju
                        se zahtjev odnosi.
                    </Typography>
                    <Typography level="body2">
                        Kod povrata razlikujemo uplaćeni iznos, iskorištene
                        radnje i bonus. Zakonsko pravo na povrat novca ne
                        prestaje zato što je uplata evidentirana u suncokretima.
                        Zamjena zakonskog novčanog povrata bodovima zahtijeva
                        tvoj odgovarajući izričit pristanak.
                    </Typography>
                    <Typography level="body2">
                        Besplatne nagrade u suncokretima, poput dnevne nagrade,
                        same po sebi ne sprječavaju brisanje računa. Ako imaš
                        uplate, narudžbe ili potrošnju suncokreta, prije
                        brisanja računa javi se podršci radi provjere salda i
                        mogućih povrata. Zahtjev za povrat i zahtjev za brisanje
                        osobnih podataka različiti su postupci.
                    </Typography>
                    <Typography level="body2">
                        Pročitaj{' '}
                        <Link href={KnownPages.Refunds} className="underline">
                            pravila povrata i korekcija
                        </Link>{' '}
                        i{' '}
                        <Link
                            href={KnownPages.LegalTerms}
                            className="underline"
                        >
                            uvjete korištenja
                        </Link>
                        , a za pojedinačni zahtjev javi se na{' '}
                        <a
                            href="mailto:kontakt@gredice.com"
                            className="underline"
                        >
                            kontakt@gredice.com
                        </a>
                        .
                    </Typography>
                </section>

                <section
                    className="rounded-2xl border bg-muted/30 p-6"
                    aria-labelledby="achievement-rewards-title"
                >
                    <Typography
                        level="h4"
                        component="h2"
                        id="achievement-rewards-title"
                    >
                        Suncokreti za tvoja postignuća
                    </Typography>
                    <p className="mt-2 text-muted-foreground">
                        Sadnja, zalijevanje, berba i doprinos zajednici donose
                        značke i nagrade nakon odobrenja postignuća.
                    </p>
                    <Link
                        href={KnownPages.Achievements}
                        className="mt-4 inline-block font-semibold underline underline-offset-4"
                    >
                        Pogledaj sva postignuća i nagrade
                    </Link>
                    <p className="mt-4 text-muted-foreground">
                        Suncokrete trošiš na vrtne akcije, a XP skupljaš
                        odobrenim postignućima. Kupnja i trošenje suncokreta ne
                        mijenjaju tvoju razinu.
                    </p>
                    <Link
                        href={KnownPages.Experience}
                        className="mt-4 inline-block underline underline-offset-4"
                    >
                        Saznaj kako skupljati XP i napredovati kroz razine
                    </Link>
                </section>
            </Stack>
            <RelatedFaq placement="sunflowers" />
        </Container>
    );
}
