import {
    notSproutedRefundMinimumDays,
    notSproutedRefundPolicy,
} from '@gredice/js/plants';
import {
    GameBellIcon,
    GameContactIcon,
    GamePlantStatusIcon,
} from '@gredice/ui/GameIcons';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { LandingCheckItem } from '../../components/landing/LandingCheckItem';
import { KnownPages } from '../../src/KnownPages';
import { merchantReturnPolicy } from '../../src/merchantReturnPolicy';

export function RefundOptions() {
    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section
                id="nije-proklijala"
                aria-labelledby="automatski-povrat"
                className="earth-card flex scroll-mt-28 flex-col gap-4 rounded-2xl border border-b-4 p-5 sm:p-8"
            >
                <div className="flex items-center gap-3 font-medium text-brand">
                    <GamePlantStatusIcon
                        aria-hidden
                        status="notSprouted"
                        className="size-14 shrink-0"
                    />
                    Nakon najmanje {notSproutedRefundMinimumDays} dana od
                    sijanja
                </div>
                <Typography
                    id="automatski-povrat"
                    level="h2"
                    className="text-2xl sm:text-3xl"
                >
                    Puni povrat za biljku koja nije proklijala
                </Typography>
                <p className="text-pretty leading-relaxed text-secondary-foreground">
                    {notSproutedRefundPolicy}
                </p>
                <div className="mt-auto flex items-start gap-3 border-t pt-4">
                    <GameBellIcon aria-hidden className="size-9 shrink-0" />
                    <p className="text-pretty">
                        Povrat dobivaš automatski u suncokretima, bez zahtjeva
                        podršci. Obavijest u vrtu potvrđuje iznos povrata.
                    </p>
                </div>
            </section>
            <section
                id="reklamacije"
                aria-labelledby="zahtjev-za-povrat"
                className="flex scroll-mt-28 flex-col gap-4 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-8"
            >
                <div className="flex items-center gap-3 font-medium text-brand">
                    <GameContactIcon aria-hidden className="size-14 shrink-0" />
                    Unutar {merchantReturnPolicy.merchantReturnDays} dana od
                    kupnje
                </div>
                <Typography
                    id="zahtjev-za-povrat"
                    level="h2"
                    className="text-2xl sm:text-3xl"
                >
                    Kako zatražiti povrat
                </Typography>
                <p className="text-pretty leading-relaxed text-secondary-foreground">
                    Javi se našoj podršci i opiši razlog nezadovoljstva. Nakon
                    provjere zahtjeva predložit ćemo puni povrat novca ili
                    korekciju Gredice salda.
                </p>
                <Typography level="h5" component="h3">
                    Naša politika
                </Typography>
                <p className="text-pretty text-secondary-foreground">
                    Reklamacije su moguće za biljke i radnje unutar{' '}
                    <strong>
                        {merchantReturnPolicy.merchantReturnDays} dana
                    </strong>{' '}
                    od trenutka kupovine. Kako se radi o uslugama i digitalno
                    vođenim procesima, klasičan fizički povrat robe nije
                    primjenjiv. Umjesto povrata robe, odobravamo:
                </p>
                <ul className="flex flex-col gap-2">
                    <LandingCheckItem>puni povrat novca, ili</LandingCheckItem>
                    <LandingCheckItem>
                        kredit u obliku suncokreta na korisničkom računu, prema
                        dogovoru sa podrškom.
                    </LandingCheckItem>
                </ul>
                <p className="mt-auto border-t pt-4">
                    Kontakt stranicu možeš otvoriti ovdje:{' '}
                    <Link
                        href={KnownPages.Contact}
                        className="font-medium underline underline-offset-4"
                    >
                        Kontakt
                    </Link>
                    .
                </p>
            </section>
        </div>
    );
}
