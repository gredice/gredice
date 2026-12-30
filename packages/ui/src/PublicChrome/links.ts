export type PublicChromeLinkMode = 'relative' | 'www-origin';

export const PublicPagePaths = {
    Landing: '/',

    Delivery: '/dostava',
    DeliveryZagreb: '/dostava-povrca-zagreb',
    DeliverySlots: '/dostava/termini',
    Seeds: '/sjeme',
    SeedBrands: '/sjeme/brendovi',
    Plants: '/biljke',
    PlantDiseases: '/bolesti',
    PlantPests: '/stetnici',
    Blocks: '/blokovi',
    Sunflowers: '/suncokreti',
    Experience: '/iskustvo-i-razine',
    RaisedBeds: '/podignuta-gredica',
    PublicGardens: '/vrtovi',
    Users: '/korisnici',
    Achievements: '/postignuca',
    Wallpapers: '/pozadine',
    Sowing: '/sjetva',
    Operations: '/radnje',
    FAQ: '/cesta-pitanja',
    CompanionPlanting: '/biljni-susjedi',
    QualityHarvestSafety: '/kvaliteta-i-sigurnost-uroda',
    Contact: '/kontakt',
    Pricing: '/cjenik',
    Outlet: '/outlet',
    Refunds: '/povrati-i-povrat-novca',
    Referrals: '/preporuke',
    MySuggestions: '/moji-prijedlozi',
    SowingCalendar: '/biljke?pregled=kalendar',
    FirstRaisedBedGuide: '/vodic-za-prvu-gredicu',
    AboutUs: '/o-nama',
    PublicApiDocs: '/docs',
    MCP: '/mcp',
    Advice: '/savjeti',
    News: '/novosti',
    WhatsNew: '/novosti/sto-je-novo',

    LegalPrivacy: '/legalno/politika-privatnosti',
    LegalTerms: '/legalno/uvjeti-koristenja',
    LegalCookies: '/legalno/politika-kolacica',
    LegalLicense: '/legalno/licenca',
    LegalOccasions: '/legalno/natjecaji',

    GardenApp: 'https://vrt.gredice.com',
    Status: 'https://status.gredice.com',
} as const;

function trimTrailingSlash(value: string) {
    return value.replace(/\/+$/, '');
}

function isLocalhost(hostname: string) {
    return hostname === 'localhost' || hostname === '127.0.0.1';
}

function isLocalGrediceHostname(hostname: string) {
    return hostname === 'gredice.test' || hostname.endsWith('.gredice.test');
}

function configuredWwwOrigin() {
    return process.env.NEXT_PUBLIC_GREDICE_WWW_ORIGIN?.trim();
}

function getBrowserWwwOrigin() {
    const configured = configuredWwwOrigin();
    if (configured) {
        return trimTrailingSlash(configured);
    }

    if (typeof window === 'undefined') {
        return 'https://www.gredice.com';
    }

    const currentUrl = new URL(window.location.origin);
    if (isLocalGrediceHostname(currentUrl.hostname)) {
        currentUrl.hostname = 'www.gredice.test';
        return currentUrl.origin;
    }

    if (isLocalhost(currentUrl.hostname)) {
        return 'http://localhost:3000';
    }

    return 'https://www.gredice.com';
}

export function publicChromeHref(
    href: string,
    mode: PublicChromeLinkMode = 'relative',
) {
    if (href.startsWith('http://') || href.startsWith('https://')) {
        return href;
    }

    if (mode === 'relative') {
        return href;
    }

    return `${getBrowserWwwOrigin()}${href}`;
}

// News uses the same public origin as WWW but its router adds /novosti.
export function publicNavigationLink(href: string, mode: PublicChromeLinkMode) {
    const inNews = mode === 'www-origin';
    const targetsNews =
        href === PublicPagePaths.News ||
        href.startsWith(`${PublicPagePaths.News}/`);
    const navigation: 'client' | 'document' =
        inNews === targetsNews ? 'client' : 'document';
    return {
        href:
            inNews && targetsNews
                ? href.slice(PublicPagePaths.News.length) || '/'
                : publicChromeHref(href, mode),
        navigation,
    };
}

export function publicUserProfileHref(
    publicId: string,
    mode: PublicChromeLinkMode = 'relative',
) {
    return publicChromeHref(`/korisnici/${encodeURIComponent(publicId)}`, mode);
}
