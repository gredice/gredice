import {
    acquisitionChannels,
    acquisitionGroups,
    pageGroup,
} from '@gredice/js/acquisition';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';

const count = z
    .union([z.number(), z.string().regex(/^\d+$/)])
    .transform(Number)
    .pipe(z.number().int().nonnegative());
const group = z.string().refine((value) => acquisitionGroups.includes(value));
const channel = z.string().refine((value) => acquisitionChannels.has(value));
const usage = z.object({
    week: z.iso.date(),
    page_group: group,
    channel,
    cta_clicks: count,
    app_starts: count,
});
const orders = z.object({
    week: z.iso.date(),
    page_group: group,
    channel,
    registrations: count,
    first_paid: count,
    converted_28d: count,
    fulfilled: count,
});

type Search = {
    impressions: number;
    clicks: number;
    position: number | null;
    ctr: number | null;
};
function csv(input: string) {
    return z
        .array(z.array(z.string()))
        .parse(parse(input, { bom: true, skip_empty_lines: true }));
}

// Search Console exports page totals separately from property and query totals.
// Fold landing URLs into the same allowlist as the browser and discard the URLs.
export function summarizePages(input: string) {
    const [header, ...pages] = csv(input);
    if (header?.[0] !== 'Top pages' || pages.length >= 1000)
        throw new Error(
            'Expected an untruncated Search Console Pages.csv export in English.',
        );
    const columns = (metric: string) =>
        header.flatMap((name, i) =>
            name === metric || name.endsWith(` ${metric}`) ? [i] : [],
        );
    const clicks = columns('Clicks'),
        impressions = columns('Impressions'),
        positions = columns('Position');
    if (
        !clicks.length ||
        clicks.length !== impressions.length ||
        clicks.length !== positions.length
    )
        throw new Error(
            'Enable clicks, impressions and position in Search Console.',
        );
    return clicks.map((index, period) => {
        const totals = new Map<string, Search>();
        for (const row of pages) {
            const url = new URL(row[0]);
            const key =
                url.origin === 'https://www.gredice.com'
                    ? pageGroup(url.pathname)
                    : 'other';
            const total = totals.get(key) ?? {
                impressions: 0,
                clicks: 0,
                position: null,
                ctr: null,
            };
            const n = count.parse(row[impressions[period]]);
            const position = n
                ? z.coerce.number().positive().parse(row[positions[period]])
                : 0;
            total.clicks += count.parse(row[index]);
            const weighted =
                (total.position ?? 0) * total.impressions + position * n;
            total.impressions += n;
            total.position = total.impressions
                ? weighted / total.impressions
                : null;
            total.ctr = total.impressions
                ? total.clicks / total.impressions
                : null;
            totals.set(key, total);
        }
        return {
            period: header[index].replace(/ ?Clicks$/, ''),
            groups: Object.fromEntries(totals),
        };
    });
}

export function weeklyReport(
    week: string,
    searchCsv: string | undefined,
    usageCsv: string | undefined,
    orderRows: unknown,
    cohortReady: boolean,
    trackingLive: boolean,
) {
    const periods = searchCsv ? summarizePages(searchCsv) : [];
    if (periods.length > 1)
        throw new Error(
            'Use a single Monday to Sunday export for a weekly view.',
        );
    const usageRows = usageCsv
        ? z
              .array(usage)
              .parse(
                  parse(usageCsv, {
                      columns: true,
                      bom: true,
                      skip_empty_lines: true,
                  }),
              )
              .filter((row) => row.week === week)
        : [];
    const commerce = z.array(orders).parse(orderRows);
    if (commerce.some((row) => row.week !== week))
        throw new Error('Unexpected database week.');
    const groups = new Set(
        acquisitionGroups.map(
            (page_group) =>
                page_group +
                '.' +
                (page_group === 'unknown' ? 'unknown' : 'organic'),
        ),
    );
    for (const row of [...usageRows, ...commerce])
        groups.add(`${row.page_group}.${row.channel}`);
    return Array.from(groups)
        .sort()
        .map((key) => {
            const [page_group, channel] = key.split('.');
            const matches = (row: { page_group: string; channel: string }) =>
                row.page_group === page_group && row.channel === channel;
            const traffic = usageRows.filter(matches);
            const paid = commerce.find(matches);
            const search =
                channel === 'organic'
                    ? periods[0]?.groups[page_group]
                    : undefined;
            const registrations = trackingLive
                ? (paid?.registrations ?? 0)
                : null;
            return {
                week,
                page_group,
                channel,
                impressions: search?.impressions ?? null,
                clicks: search?.clicks ?? null,
                ctr: search?.ctr ?? null,
                position: search?.position ?? null,
                cta_clicks:
                    trackingLive && usageRows.length
                        ? traffic.reduce((n, r) => n + r.cta_clicks, 0)
                        : null,
                app_starts:
                    trackingLive && usageRows.length
                        ? traffic.reduce((n, r) => n + r.app_starts, 0)
                        : null,
                registrations,
                first_paid:
                    paid?.first_paid ??
                    (trackingLive || page_group === 'unknown' ? 0 : null),
                fulfilled:
                    paid?.fulfilled ??
                    (trackingLive || page_group === 'unknown' ? 0 : null),
                conversion_28d:
                    cohortReady && registrations
                        ? (paid?.converted_28d ?? 0) / registrations
                        : null,
            };
        });
}
