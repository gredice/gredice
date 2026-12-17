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
    'Gredice su digitalni vrt dostupan u Zagrebu i šire. U aplikaciji planiraš vlastitu gredicu i naručuješ berbu. Nakon berbe svježe povrće dostavljamo na tvoju adresu ili ga preuzimaš osobno.';

export const deliverySummaryFacts = [
    'Dostava unutar Grada Zagreba je besplatna.',
    `Izvan Zagreba plaćaš ${formatPrice(deliveryPricePerKilometre)} po kilometru od Gredice HQ-a. Dostavljamo do ${maximumDeliveryDistanceKilometres} km unutar Hrvatske.`,
    'Preuzimanje u Gredice HQ-u je besplatno.',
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
        label: 'najdalje unutar Hrvatske',
    },
    {
        key: 'notice',
        value: '48 sati',
        label: 'najmanje unaprijed, u 2-satnim terminima',
    },
];
