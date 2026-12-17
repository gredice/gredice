import {
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import { Alert } from '@gredice/ui/Alert';
import { Warning } from '@gredice/ui/icons';
import { LandingSectionHeader } from '../../components/landing/LandingSectionHeader';
import { formatPrice } from '../../lib/formatPrice';
import { DeliveryPriceCard } from './DeliveryPriceCard';
import { DeliveryZoneCard } from './DeliveryZoneCard';
import { DeliveryZoneMap } from './DeliveryZoneMap';

/** Where we deliver and what it costs: the zone map, its zones and prices. */
export function DeliveryZones({
    googleMapsApiKey,
}: {
    googleMapsApiKey: string;
}) {
    return (
        <section
            aria-labelledby="delivery-zones-title"
            className="py-14 sm:py-20"
        >
            <div className="flex flex-col gap-8">
                <LandingSectionHeader
                    id="delivery-zones-title"
                    eyebrow="Zone i cijena dostave"
                    title={
                        <>
                            Besplatno u Zagrebu,{' '}
                            <span className="text-brand sm:block">
                                izvan Zagreba po kilometru.
                            </span>
                        </>
                    }
                    description="Zone dostave prikazane su na karti, a u tablici su primjeri cijena za nekoliko mjesta."
                />
                <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                    <div className="flex min-w-0 flex-col gap-5">
                        <figure id="zone-dostave" className="m-0 w-full">
                            <DeliveryZoneMap apiKey={googleMapsApiKey} />
                            <figcaption className="mt-2 text-pretty text-sm text-secondary-foreground">
                                <strong>Zone dostave</strong> – područje do{' '}
                                {maximumDeliveryDistanceKilometres} km
                                izračunato je prema udaljenosti vožnje cestom i
                                ograničeno na Hrvatsku. Podaci o cestama:{' '}
                                <a
                                    href="https://www.openstreetmap.org/copyright"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline"
                                >
                                    © OpenStreetMap contributors
                                </a>
                                , izračun{' '}
                                <a
                                    href="https://valhalla.github.io/valhalla/api/isochrone/api-reference/"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline"
                                >
                                    Valhalla
                                </a>
                                . Granica Grada Zagreba prikazana je prema{' '}
                                <a
                                    href="https://geohub-zagreb.hub.arcgis.com/"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline"
                                >
                                    službenim podacima GeoHuba Grada Zagreba
                                </a>
                                .
                            </figcaption>
                        </figure>
                        <div className="grid gap-5 sm:grid-cols-2">
                            <DeliveryZoneCard
                                id="besplatna-dostava"
                                swatchClassName="rounded-sm border-amber-700 bg-amber-500/40"
                                title="Besplatna dostava"
                            >
                                Za adrese unutar granica Grada Zagreba dostava
                                je <strong>besplatna</strong>, bez obzira na
                                broj biljaka ili količinu povrća u narudžbi.
                            </DeliveryZoneCard>
                            <DeliveryZoneCard
                                swatchClassName="rounded-full border-green-800 bg-green-700/20 dark:border-green-500 dark:bg-green-500/20"
                                title="Dostava izvan Zagreba"
                            >
                                Dostava za adrese izvan Zagreba računa se prema
                                udaljenosti:{' '}
                                <strong>
                                    {formatPrice(deliveryPricePerKilometre)} po
                                    kilometru
                                </strong>
                                .
                            </DeliveryZoneCard>
                        </div>
                        <Alert
                            color="warning"
                            role="note"
                            startDecorator={<Warning aria-hidden />}
                        >
                            Dostava nije moguća na udaljenost veću od{' '}
                            <strong>
                                {maximumDeliveryDistanceKilometres} km od naše{' '}
                                <a
                                    href="#osobno-preuzimanje"
                                    className="underline"
                                >
                                    lokacije za osobno preuzimanje
                                </a>
                            </strong>
                            , niti nudimo dostavu{' '}
                            <strong>izvan Hrvatske</strong>.
                        </Alert>
                    </div>
                    <DeliveryPriceCard />
                </div>
            </div>
        </section>
    );
}
