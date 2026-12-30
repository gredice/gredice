import {
    calendarActivities,
    calendarActivityKeys,
} from '../lib/plants/calendarActivities';

export function canonicalLegacyNewsQueryPath(
    pathname: string,
    searchParams: Pick<URLSearchParams, 'get'>,
): string | null {
    if (pathname !== '/') {
        return null;
    }

    const tag = searchParams.get('tag')?.trim();
    if (tag) {
        return `/novosti/sto-je-novo?tag=${encodeURIComponent(tag)}`;
    }

    const category = searchParams.get('category')?.trim();
    const type = searchParams.get('type')?.trim();
    if (type === 'changelog') {
        return '/novosti/sto-je-novo';
    }

    if (category) {
        return `/novosti?category=${encodeURIComponent(category)}`;
    }

    return type ? '/novosti' : null;
}

export function canonicalPlantArchiveQueryPath(
    pathname: string,
    searchParams: URLSearchParams,
): string | null {
    if (pathname === '/kalendar-sjetve') {
        const params = new URLSearchParams({ pregled: 'kalendar' });
        const month = searchParams.get('mjesec');
        if (month && /^(?:[1-9]|1[0-2])$/.test(month)) {
            params.set('mjesec', month);
        }
        const action = calendarActivityKeys.find(
            (key) => key === searchParams.get('radnja'),
        );
        if (action) {
            params.set('aktivnost', calendarActivities[action].filter);
        } else if (params.has('mjesec')) {
            // Month-only links on the old page included all four activities.
            params.set('aktivnost', 'sve');
        }
        for (const [key, value] of searchParams) {
            if (
                ![
                    'pregled',
                    'mjesec',
                    'radnja',
                    'aktivnost',
                    'vrijemeZaSijanje',
                ].includes(key)
            ) {
                params.append(key, value);
            }
        }
        return `/biljke?${params}`;
    }

    if (pathname !== '/biljke' || searchParams.get('pregled') !== 'popis') {
        return null;
    }

    const canonicalSearchParams = new URLSearchParams(searchParams);
    canonicalSearchParams.delete('pregled');
    const query = canonicalSearchParams.toString();
    return `/biljke${query ? `?${query}` : ''}`;
}
