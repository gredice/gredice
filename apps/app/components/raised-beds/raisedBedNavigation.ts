import { type ListSearchParams, listValue } from '../../lib/utils/listQuery';
import { KnownPages } from '../../src/KnownPages';
import { parsePositiveIntegerRouteParam } from '../../src/routeParams';

export const historyPageSize = 25;
const eventFilters = ['eventsPage', 'eventsScope', 'eventsField'];

export function bedListQuery(params: ListSearchParams) {
    const query: Record<string, string> = {};
    for (const key of ['q', 'status', 'from']) {
        const value = listValue(params[key]);
        if (value) query[key] = value;
    }
    return query;
}

export function raisedBedNavigation(
    raisedBedId: number,
    params: Record<string, string | string[] | undefined>,
    showAccountHistory: boolean,
) {
    const { section: requested, history: page } = params;
    const eventParams = Object.fromEntries(
        eventFilters.flatMap((key) => {
            const value = params[key];
            return typeof value === 'string' ? [[key, value]] : [];
        }),
    );
    const section =
        showAccountHistory &&
        (requested === 'operations' || requested === 'notifications')
            ? requested
            : requested === 'events' ||
                (!requested && Object.keys(eventParams).length)
              ? 'events'
              : 'fields';
    const historyPage =
        typeof page === 'string' && page.length <= 6
            ? (parsePositiveIntegerRouteParam(page) ?? 1)
            : 1;
    return {
        section,
        history: {
            limit: historyPage * historyPageSize,
            olderHref: {
                pathname: KnownPages.RaisedBed(raisedBedId),
                query: {
                    ...bedListQuery(params),
                    section,
                    history: historyPage + 1,
                    ...(section === 'events' && eventParams),
                },
            },
        },
    };
}
