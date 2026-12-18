export const adviceLabel = 'Savjeti i planovi sadnje';
export const adviceSections = [
    { topic: 'season', header: 'Što saditi sada' },
    { topic: 'plans', header: 'Planovi za malu gredicu' },
    { topic: 'growing', header: 'Uzgoj biljaka' },
    { topic: 'service', header: 'Kako funkcioniraju Gredice' },
    { topic: 'stories', header: 'Priče iz stvarnih vrtova' },
] as const;

export type AdviceTopic = (typeof adviceSections)[number]['topic'];

const monthFormatter = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    timeZone: 'UTC',
});
const months = Array.from({ length: 12 }, (_, index) =>
    monthFormatter.format(new Date(Date.UTC(2000, index, 1))),
);

function normalize(value: string) {
    return value.trim().toLocaleLowerCase('hr-HR');
}

/** Use the editorial month tag, independent of when the guide went live. */
export function adviceMonth(tags: string[]) {
    for (const tag of tags) {
        const index = months.indexOf(normalize(tag));
        if (index >= 0) return index + 1;
    }
    return null;
}

// Both the WWW index and News article navigation use the same opt-in taxonomy.
export function adviceTopic(page: {
    contentKind: string;
    slug: string;
    category: string | null;
    tags: string[];
    noIndex: boolean;
    canonicalPath: string | null;
}): AdviceTopic | null {
    if (
        page.noIndex ||
        (page.canonicalPath && page.canonicalPath !== `/${page.slug}`)
    ) {
        return null;
    }
    if (page.contentKind === 'page') {
        return page.slug === 'planovi-sadnje' ? 'plans' : null;
    }
    if (page.contentKind !== 'blog') return null;
    const category = normalize(page.category ?? '');
    const topics = new Set([category, ...page.tags.map(normalize)]);
    if (topics.has('priče iz stvarnih vrtova')) return 'stories';
    if (topics.has('planovi sadnje') || topics.has('planovi za malu gredicu'))
        return 'plans';
    if (
        topics.has('što saditi sada') ||
        (category === 'savjeti za vrt' && adviceMonth(page.tags))
    )
        return 'season';
    if (topics.has('uzgoj biljaka') || category === 'savjeti za vrt')
        return 'growing';
    if (
        topics.has('kako funkcioniraju gredice') ||
        (category === 'dostava' && topics.has('vodič'))
    )
        return 'service';
    return null;
}

export function adjacentMonths(month: number) {
    return [month === 1 ? 12 : month - 1, month === 12 ? 1 : month + 1];
}
