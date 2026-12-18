// The only values allowed to cross the public site / garden boundary.
// Do not turn paths, campaign names, queries or referrers into event properties.
const contentGroups = {
    home: 'service',
    pricing: 'service',
    delivery: 'service',
    zagreb: 'service',
    raised_bed: 'service',
    sowing: 'service',
    archive: 'plants',
    tomato: 'plants',
    crop: 'plants',
    calendar: 'seasonal',
    monthly: 'seasonal',
    plan: 'plans',
    evidence: 'proof',
    game: 'games',
    article: 'other',
    other: 'other',
    unknown: 'unknown',
};
export type ContentId = keyof typeof contentGroups;
export const acquisitionGroups = Array.from(
    new Set(Object.values(contentGroups)),
);
export const acquisitionChannels = new Set([
    'organic',
    'paid',
    'referral',
    'direct',
    'unknown',
]);
const pages = new Map<string, ContentId>([
    ['/', 'home'],
    ['/cjenik', 'pricing'],
    ['/dostava', 'delivery'],
    ['/dostava-povrca-zagreb', 'zagreb'],
    ['/podignuta-gredica', 'raised_bed'],
    ['/sjetva', 'sowing'],
    ['/biljke', 'archive'],
    ['/biljke/rajcica', 'tomato'],
    ['/kalendar-sjetve', 'calendar'],
    ['/planovi-sadnje', 'plan'],
    ['/vodic-za-prvu-gredicu', 'plan'],
]);

export function contentId(pathname: string): ContentId {
    const path = pathname.split(/[?#]/, 1)[0]?.replace(/\/$/, '') || '/';
    const page = pages.get(path);
    if (page) return page;
    if (/^\/biljke\//.test(path)) return 'crop';
    if (
        /^\/(?:igre|igrice|kestenijada|staza-bundeva|vrtovi)(?:\/|$)/.test(path)
    )
        return 'game';
    if (/^\/(?:savjeti|novosti|planovi-sadnje|kalendar-sjetve)\//.test(path)) {
        if (
            /kalendar|sijecnju|veljaci|ozujku|travnju|svibnju|lipnju|srpnju|kolovozu|rujnu|listopadu|studenome?|prosincu/.test(
                path,
            )
        )
            return 'monthly';
        if (/plan(?:ovi)?-sadnje/.test(path)) return 'plan';
        if (/studija-slucaja|prica-s-opg|primjer-uroda/.test(path))
            return 'evidence';
        return 'article';
    }
    return 'other';
}

export function parseAcquisition(value: unknown) {
    if (typeof value !== 'string' || value.length > 40) return;
    const parts = value.split('.');
    if (parts.length !== 2) return;
    const [id, channel] = parts;
    if (
        !id ||
        !channel ||
        !isContentId(id) ||
        !acquisitionChannels.has(channel)
    )
        return;
    return { content_id: id, page_group: contentGroups[id], channel };
}

function isContentId(id: string): id is ContentId {
    return Object.hasOwn(contentGroups, id);
}

export function pageGroup(path: string) {
    return contentGroups[contentId(path)];
}

function channelOf(location: URL, referrer: string) {
    if (
        ['gclid', 'msclkid', 'gbraid', 'wbraid'].some((k) =>
            location.searchParams.has(k),
        ) ||
        /^(cpc|ppc|paid|paid_social|display|cpm)$/i.test(
            location.searchParams.get('utm_medium') ?? '',
        )
    )
        return 'paid';
    if (!referrer) return 'direct';
    try {
        const origin = new URL(referrer);
        if (!['https:', 'http:'].includes(origin.protocol)) return 'unknown';
        const host = origin.hostname.replace(/^www\./, '');
        if (host === 'gredice.com' || host.endsWith('.gredice.com'))
            return 'unknown';
        return /^(google\.(?:com|hr|si|ba|rs|at|it|de|co\.uk)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org)$/.test(
            host,
        )
            ? 'organic'
            : 'referral';
    } catch {
        return 'unknown';
    }
}

export function initialAcquisition(location: URL, referrer: string) {
    return `${contentId(location.pathname)}.${channelOf(location, referrer)}`;
}

export function allowsAcquisition(
    posthog: { has_opted_out_capturing(): boolean } | undefined | null,
    privacy: { doNotTrack?: string | null; globalPrivacyControl?: boolean },
) {
    try {
        return (
            !privacy.globalPrivacyControl &&
            privacy.doNotTrack !== '1' &&
            posthog?.has_opted_out_capturing() === false
        );
    } catch {
        return false;
    }
}

const key = 'gredice:acquisition:v1';
export function firstTouch(
    storage: {
        getItem(key: string): string | null;
        setItem(key: string, value: string): void;
        removeItem(key: string): void;
    },
    incoming: string | undefined,
    allowed: boolean,
    now = Date.now(),
) {
    try {
        if (!allowed) {
            storage.removeItem(key);
            return;
        }
        const [saved, stamp] = (storage.getItem(key) ?? '').split('|');
        const age = now - Number(stamp);
        if (
            saved &&
            age >= 0 &&
            age < 30 * 60 * 1000 &&
            parseAcquisition(saved)
        )
            return saved;
        storage.removeItem(key);
        if (parseAcquisition(incoming))
            storage.setItem(key, `${incoming}|${now}`);
    } catch {
        /* Storage may be disabled. Never block navigation or sign-in. */
    }
    if (allowed && parseAcquisition(incoming)) return incoming;
}

export function gardenDestination(
    href: string,
    gardenOrigin: string,
    touch: string,
) {
    if (!parseAcquisition(touch)) return;
    try {
        const url = new URL(href);
        if (
            url.origin !== gardenOrigin ||
            url.hash ||
            url.username ||
            url.password ||
            !['http:', 'https:'].includes(url.protocol)
        )
            return;
        url.hash = `gr=${touch}`;
        return url.href;
    } catch {
        return;
    }
}

export function gardenTouch(hash: string) {
    const code = hash.slice(4);
    return hash.startsWith('#gr=') && parseAcquisition(code) ? code : undefined;
}
export function acquisitionProperties(value: unknown) {
    const touch = parseAcquisition(value);
    return (
        touch && {
            ...touch,
            $process_person_profile: false,
            $geoip_disable: true,
        }
    );
}
export function acceptsTracking(headers: { get(key: string): string | null }) {
    return headers.get('dnt') !== '1' && headers.get('sec-gpc') !== '1';
}
