import { notSproutedRefundMinimumDays } from '@gredice/js/plants';
import {
    GameInformationIcon,
    GameReceiptIcon,
    GameRefundIcon,
} from '@gredice/ui/GameIcons';
import { Undo } from '@gredice/ui/icons';
import { SunflowerMascot3D } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { RelatedFaq } from '../../components/faq/RelatedFaq';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { PageHero } from '../../components/shared/PageHero';
import { PublicBreadcrumbs } from '../../components/shared/seo/PublicBreadcrumbs';
import { createPublicMetadata } from '../../lib/seo/publicMetadata';
import { KnownPages } from '../../src/KnownPages';
import { merchantReturnPolicy } from '../../src/merchantReturnPolicy';
import { RefundOptions } from './RefundOptions';

export const revalidate = 86400;

export const metadata = createPublicMetadata({
    title: 'Povrat novca',
    description:
        'Puni povrat sadnje u suncokretima za biljke koje nisu proklijale nakon 15 dana te pravila ostalih povrata i korekcija salda.',
    path: KnownPages.Refunds,
    eyebrow: 'Povrati',
});

export default function RefundsPage() {
    return (
        <>
            <PublicBreadcrumbs
                items={[
                    { label: 'Naslovnica', href: KnownPages.Landing },
                    { label: 'Povrat novca' },
                ]}
            />
            <div className="mt-5 grid grid-cols-1 gap-12 sm:gap-16">
                <PageHero
                    chip="Povrati i reklamacije"
                    chipIcon={<Undo aria-hidden />}
                    title="Povrat novca"
                    description={
                        <>
                            Za biljku koja nije proklijala nakon{' '}
                            <strong>{notSproutedRefundMinimumDays} dana</strong>{' '}
                            vraćamo puni plaćeni iznos sadnje u suncokretima.
                            Ostale reklamacije možeš zatražiti unutar{' '}
                            <strong>
                                {merchantReturnPolicy.merchantReturnDays} dana
                            </strong>{' '}
                            od kupnje.
                        </>
                    }
                    primaryAction={{
                        href: '#nije-proklijala',
                        label: 'Biljka nije proklijala',
                    }}
                    secondaryAction={{
                        href: '#reklamacije',
                        label: 'Ostale reklamacije',
                    }}
                >
                    <div
                        aria-hidden
                        className="relative mx-auto aspect-[5/3] w-full max-w-xs sm:max-w-sm lg:max-w-lg"
                    >
                        <GameReceiptIcon className="absolute right-[4%] bottom-[6%] h-auto w-[49%] rotate-6" />
                        <SunflowerMascot3D className="absolute bottom-0 left-0 h-auto w-[54%] -rotate-6" />
                        <GameRefundIcon className="absolute top-0 left-[43%] h-auto w-[16%] -rotate-12" />
                    </div>
                </PageHero>
                <RefundOptions />
                <section
                    aria-labelledby="saldo"
                    className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16"
                >
                    <LandingSectionHeader
                        id="saldo"
                        eyebrow="Bodovi u vrtu"
                        title="Suncokreti i Gredice saldo"
                    />
                    <div className="flex flex-col gap-4 text-pretty leading-relaxed text-secondary-foreground">
                        <p>
                            Suncokreti su unaprijed plaćeni Gredice bodovi koji
                            se koriste samo unutar Gredica za vrtne akcije i
                            povezane usluge. Ne prenose se na druge korisnike i
                            ne mogu se zamijeniti za gotovinu osim kada je
                            povrat zakonski obvezan ili ga Gredice izričito
                            odobre.
                        </p>
                        <p>
                            Kada naručiš akciju u vrtu, potreban broj suncokreta
                            oduzima se sa salda odmah pri potvrdi narudžbe. Ako
                            se akcija otkaže prije obrade, suncokreti se vraćaju
                            na saldo kao povrat.
                        </p>
                        <p>
                            Za ostale izvršene akcije povrat ili korekcija
                            rješava se kroz korisničku podršku. Bonus suncokreti
                            iz paketa ne predstavljaju zaseban novčani iznos i
                            ne obećavaju automatski gotovinski povrat.
                        </p>
                        <p>
                            Cijene i povezane informacije možeš provjeriti na
                            stranici{' '}
                            <Link
                                href={KnownPages.Pricing}
                                className="underline underline-offset-4"
                            >
                                Cjenik
                            </Link>
                            .
                        </p>
                    </div>
                </section>
                <section
                    aria-labelledby="vazno"
                    className="grid items-center gap-4 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:grid-cols-[auto_1fr] sm:gap-8 sm:p-7"
                >
                    <Typography
                        id="vazno"
                        level="h4"
                        component="h2"
                        className="flex items-center gap-3"
                    >
                        <GameInformationIcon aria-hidden className="size-10" />
                        Važno
                    </Typography>
                    <p className="text-pretty text-secondary-foreground">
                        Trenutno je ova politika dostupna samo za narudžbe na
                        tržištu Hrvatske (HR). Ostale zahtjeve za povrat
                        provjerava i odobrava korisnička podrška.
                    </p>
                </section>
            </div>
            <RelatedFaq placement="refunds" layout="split" />
        </>
    );
}
