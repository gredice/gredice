import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { KnownPages } from '../../src/KnownPages';

/** The terms for a delivery that did not happen, in the FAQ's split layout. */
export function DeliveryFailedDelivery() {
    return (
        <section
            aria-labelledby="delivery-failed-title"
            className="grid gap-6 pb-14 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16"
        >
            <LandingSectionHeader
                id="delivery-failed-title"
                eyebrow="Ako dostava ne uspije"
                title="Neuspjela dostava i preuzimanje"
            />
            <div className="flex flex-col gap-4">
                <Typography level="body1" secondary className="text-pretty">
                    Ako je dostava izostala zbog naše pogreške, obrati nam se
                    radi dogovora o ispunjenju obveze ili drugom rješenju prema
                    primjenjivim pravima. Naknadno osobno preuzimanje ne oduzima
                    pravo na reklamaciju i nije obvezna zamjena za dostavu koju
                    nismo uredno izvršili.
                </Typography>
                <Typography level="body1" secondary className="text-pretty">
                    Ako povrće ne preuzmeš nakon neuspjelog pokušaja dostave,
                    obavijestit ćemo te o mjestu preuzimanja i roku od{' '}
                    <strong>72 sata od te obavijesti</strong>. Nakon isteka roka
                    nepreuzeto povrće može biti donirano samo ako je sigurno za
                    konzumaciju. Hranu koja nije sigurna ne dostavljamo niti
                    doniramo. Taj rok nije jamstvo da svaka vrsta povrća ostaje
                    svježa 72 sata.
                </Typography>
                <Typography level="body1" secondary className="text-pretty">
                    Postupanje s nepreuzetim povrćem ne isključuje zakonska
                    prava zbog neuredne dostave ili nedostatka proizvoda. Ako
                    primijetiš problem, javi se što prije kako bismo mogli
                    provjeriti stanje. Upute su na stranicama{' '}
                    <Link
                        href={KnownPages.Refunds}
                        className="underline underline-offset-4"
                    >
                        Povrat novca
                    </Link>{' '}
                    i{' '}
                    <Link
                        href={KnownPages.Contact}
                        className="underline underline-offset-4"
                    >
                        Kontakt
                    </Link>
                    .
                </Typography>
            </div>
        </section>
    );
}
