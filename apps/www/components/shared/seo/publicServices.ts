import { maximumDeliveryDistanceKilometres } from '@gredice/js/delivery';
import { PUBLIC_SITE_ORIGIN } from '../../../lib/seo/publicMetadata';
import { KnownPages } from '../../../src/KnownPages';
import { publicCompanyDetails } from '../../../src/publicCompanyDetails';

const home = new URL(KnownPages.Landing, PUBLIC_SITE_ORIGIN).href;
export const organizationId = `${home}#organization`;
export const websiteId = `${home}#website`;
export const serviceProvider = {
    '@type': 'Organization',
    '@id': organizationId,
    name: publicCompanyDetails.name,
};
export const websiteData = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': websiteId,
    name: 'Gredice',
    url: home,
    inLanguage: 'hr-HR',
    publisher: { '@id': organizationId },
};

const garden = {
    name: 'Uzgoj povrća na podignutoj gredici',
    path: KnownPages.RaisedBeds,
    description:
        'U aplikaciji biraš biljke i naručuješ radnje. Partnerski OPG obavlja sadnju, njegu i berbu.',
};
const delivery = {
    name: 'Dostava povrća iz tvoje gredice',
    path: KnownPages.Delivery,
    description:
        'Dostava je besplatna unutar Grada Zagreba. Izvan Zagreba cijena ovisi o udaljenosti cestom od Gredice HQ-a.',
    areaServed: [
        'Grad Zagreb',
        `Adrese u Hrvatskoj do ${maximumDeliveryDistanceKilometres} km cestom od Gredice HQ-a`,
    ],
};
const services = {
    garden,
    delivery,
    sowing: {
        name: 'Sjetva biljaka',
        path: KnownPages.Sowing,
        description: 'U cijenu sadnje ulaze sjeme, priprema tla i sjetva.',
    },
    zagreb: {
        name: 'Dostava povrća u Zagrebu',
        path: KnownPages.DeliveryZagreb,
        description: 'Dostava uroda na adrese u Gradu Zagrebu je besplatna.',
        areaServed: { '@type': 'City', name: 'Zagreb' },
    },
};
export function serviceData(key: keyof typeof services) {
    const service = services[key];
    const url = new URL(service.path, PUBLIC_SITE_ORIGIN).href;
    return {
        '@context': 'https://schema.org',
        '@type': 'Service',
        '@id': `${url}#service`,
        name: service.name,
        url,
        description: service.description,
        provider: serviceProvider,
        ...('areaServed' in service ? { areaServed: service.areaServed } : {}),
    };
}
