import {
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import { Typography } from '@gredice/ui/Typography';
import { formatPrice } from '../../lib/formatPrice';
import { DeliveryPriceRow } from './DeliveryPriceRow';

const deliveryLocations = [
    { name: 'Velika Gorica', distance: 20 },
    { name: 'Karlovac', distance: 50 },
    { name: 'Sisak', distance: 60 },
    { name: 'Varaždin', distance: 90 },
];

/** What delivery costs outside Zagreb, with example places. */
export function DeliveryPriceCard() {
    const pricePerKilometre = formatPrice(deliveryPricePerKilometre);

    return (
        <article
            id="cijena-dostave"
            className="flex min-w-0 flex-col gap-4 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-7"
        >
            <Typography
                level="h4"
                component="h3"
                className="text-xl lg:text-2xl"
            >
                Cijena dostave
            </Typography>
            <Typography level="body1" secondary className="text-pretty">
                Za dostavu izvan Zagreba cijena se računa prema udaljenosti od
                naše najbliže{' '}
                <a
                    href="#osobno-preuzimanje"
                    className="underline underline-offset-4"
                >
                    lokacije za osobno preuzimanje
                </a>
                : <strong>{pricePerKilometre} po kilometru</strong>.
            </Typography>
            <table className="w-full border-separate border-spacing-0">
                <caption className="sr-only">
                    Primjeri cijene dostave za nekoliko mjesta
                </caption>
                <thead>
                    <tr className="text-sm text-secondary-foreground">
                        <th scope="col" className="pb-2 text-left font-normal">
                            Mjesto
                        </th>
                        <th scope="col" className="pb-2 text-right font-normal">
                            Cijena dostave
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <DeliveryPriceRow
                        place="Zagreb"
                        price="0 €"
                        priceDetail="besplatna dostava"
                    />
                    {deliveryLocations.map((location) => (
                        <DeliveryPriceRow
                            key={location.name}
                            place={location.name}
                            placeDetail={`${location.distance.toString()} km`}
                            price={formatPrice(
                                location.distance * deliveryPricePerKilometre,
                            )}
                            priceDetail={`${location.distance.toString()} km × ${pricePerKilometre}/km`}
                        />
                    ))}
                    <DeliveryPriceRow
                        place="Ostala mjesta"
                        placeDetail={`unutar ${maximumDeliveryDistanceKilometres.toString()} km od lokacije za osobno preuzimanje`}
                        price={`${pricePerKilometre}/km`}
                        priceDetail={`udaljenost × ${pricePerKilometre}/km`}
                    />
                </tbody>
            </table>
            <Typography level="body2" secondary className="text-pretty">
                Udaljenost će biti točno izračunata prilikom naručivanja
                dostave.
            </Typography>
        </article>
    );
}
