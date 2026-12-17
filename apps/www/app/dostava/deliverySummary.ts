import {
    deliveryPricePerKilometre,
    maximumDeliveryDistanceKilometres,
} from '@gredice/js/delivery';
import { formatPrice } from '../../lib/formatPrice';

/**
 * Short, factual summary of how Gredice works, rendered at the top of the
 * delivery page so search engines and AI assistants can quote it accurately.
 *
 * Every claim here has to stay supported by the rest of the delivery page.
 */
export const deliverySummaryHeadingId = 'gredice-ukratko';

export const deliverySummaryHeading = 'Gredice ukratko';

export const deliverySummaryLead =
    'Gredice je digitalni vrt dostupan u Zagrebu i šire. Kroz aplikaciju biraš ' +
    'što ćeš posaditi u svoju vlastitu gredicu, pratiš rast biljaka i ' +
    'naručuješ berbu. Nakon berbe dostavljamo svježe povrće iz tvoje gredice ' +
    'na tvoju adresu ili ga besplatno preuzimaš osobno u Zagrebu.';

export const deliverySummaryFacts = [
    'Dostava svježeg povrća na adrese unutar granica Grada Zagreba je besplatna.',
    `Izvan Zagreba dostava se naplaćuje ${formatPrice(deliveryPricePerKilometre)} po kilometru cijele vožnje od Gredice HQ-a, do ${maximumDeliveryDistanceKilometres} km i samo unutar Hrvatske.`,
    'Osobno preuzimanje na lokaciji Gredice HQ u Zagrebu je besplatno.',
    'Dostava se zakazuje najmanje 48 sati unaprijed, u 2-satnim terminima.',
];

/**
 * The figures a visitor needs before reading on, shown as a strip under the
 * hero. Each one restates a sentence from `deliverySummaryFacts`.
 */
export const deliveryFacts = [
    { key: 'zagreb', value: '0 €', label: 'dostava na adresu u Gradu Zagrebu' },
    {
        key: 'per-kilometre',
        value: formatPrice(deliveryPricePerKilometre),
        label: 'po kilometru izvan Zagreba',
    },
    {
        key: 'range',
        value: `${maximumDeliveryDistanceKilometres} km`,
        label: 'najveća udaljenost dostave, samo unutar Hrvatske',
    },
    {
        key: 'notice',
        value: '48 sati',
        label: 'najmanje unaprijed, u 2-satnim terminima',
    },
];
