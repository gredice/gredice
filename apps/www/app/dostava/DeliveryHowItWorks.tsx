import { deliveryPricePerKilometre } from '@gredice/js/delivery';
import { Mobile, Truck } from '@gredice/ui/icons';
import { NavigatingButton } from '@gredice/ui/NavigatingButton';
import { Typography } from '@gredice/ui/Typography';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { FactRows } from '../../components/shared/FactRows';
import { TimelineStep } from '../../components/shared/TimelineStep';
import { formatPrice } from '../../lib/formatPrice';
import { KnownPages } from '../../src/KnownPages';

const scheduleRows = [
    { term: 'Najraniji termin', value: 'za 48 sati' },
    { term: 'Trajanje termina', value: '2 sata' },
];

const outcomeRows = [
    { term: 'Nakon zahtjeva', value: 'potvrda ili odbijanje' },
    { term: 'Ako te ne pronađemo', value: 'kontaktiramo te' },
    { term: 'Ako dostava ne uspije', value: 'osobno preuzimanje' },
];

export function DeliveryHowItWorks() {
    const optionRows = [
        { term: 'Dostava na adresu u Zagrebu', value: 'besplatno' },
        {
            term: 'Dostava izvan Zagreba',
            value: `${formatPrice(deliveryPricePerKilometre)}/km`,
        },
        { term: 'Osobno preuzimanje', value: 'besplatno' },
    ];

    return (
        <section
            aria-labelledby="delivery-how-it-works-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-10">
                <LandingSectionHeader
                    id="delivery-how-it-works-title"
                    eyebrow="Kako funkcionira dostava"
                    title={
                        <>
                            Ti biraš termin.{' '}
                            <span className="text-brand">Mi dostavljamo.</span>
                        </>
                    }
                    description="U nastavku možeš saznati kako funkcionira dostava, koje su opcije dostupne i koji su uvjeti."
                />

                <ol aria-label="Tri koraka dostave" className="flex flex-col">
                    <TimelineStep
                        step={1}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Odaberi dostavu ili preuzimanje"
                        media={<FactRows rows={optionRows} />}
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Kroz aplikaciju naručuješ berbu. Nakon berbe
                            dostavljamo svježe povrće iz tvoje gredice na tvoju
                            adresu ili ga besplatno preuzimaš osobno u Zagrebu.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Za preuzimanje prilikom narudžbe odaberi opciju
                            &quot;Osobno preuzimanje&quot; te{' '}
                            <a
                                href="#osobno-preuzimanje"
                                className="underline underline-offset-4"
                            >
                                lokaciju
                            </a>{' '}
                            i termin koji ti najviše odgovara.
                        </Typography>
                    </TimelineStep>
                    <TimelineStep
                        id="planiranje-i-zakazivanje"
                        step={2}
                        actor="Ti, u aplikaciji"
                        actorIcon={<Mobile aria-hidden />}
                        title="Zakaži termin"
                        media={
                            <div className="flex flex-col gap-3">
                                <FactRows rows={scheduleRows} />
                                <Typography
                                    level="body2"
                                    secondary
                                    className="text-pretty"
                                >
                                    Napomena: termini unutar dva dana često više
                                    nisu dostupni.
                                </Typography>
                            </div>
                        }
                        showConnector
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Dostave se zakazuju unaprijed, minimalno{' '}
                            <strong>48 sati</strong> prije željenog termina,
                            kako bismo stigli pripremiti tvoje povrće i
                            organizirati dostavu na vrijeme.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Dostave se odvijaju u{' '}
                            <strong>2-satnim vremenskim blokovima</strong>, a
                            sve dostupne termine možeš vidjeti u aplikaciji ili
                            na našoj stranici s terminima.
                        </Typography>
                        <NavigatingButton
                            variant="link"
                            className="w-fit"
                            href={KnownPages.DeliverySlots}
                        >
                            Pogledaj dostupne termine
                        </NavigatingButton>
                    </TimelineStep>
                    <TimelineStep
                        step={3}
                        actor="Tim Gredica"
                        actorIcon={<Truck aria-hidden />}
                        highlighted
                        earth
                        title="Potvrđujemo i dostavljamo"
                        media={<FactRows rows={outcomeRows} />}
                    >
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Nakon što zatražiš dostavu, obavijestit ćemo te ako
                            je ona potvrđena ili eventualno odbijena, ovisno o
                            trenutnoj popunjenosti rasporeda.
                        </Typography>
                        <Typography
                            level="body1"
                            secondary
                            className="text-pretty"
                        >
                            Ako te ne pronađemo na adresi u dogovoreno vrijeme,
                            pokušat ćemo te kontaktirati. U slučaju da dostava
                            ipak ne uspije, svoje povrće možeš naknadno osobno
                            preuzeti na našoj lokaciji u Zagrebu.
                        </Typography>
                    </TimelineStep>
                </ol>
            </div>
        </section>
    );
}
