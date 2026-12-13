import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { aggregate } from './databaseCalculation';
import {
    canGroup,
    computed,
    dateValue,
    numeric,
    property,
} from './databaseModel';

export type Chart = NonNullable<KnowledgeView['chart']>;

const amountFormat = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 8,
});
const euroFormat = new Intl.NumberFormat('hr-HR', {
    style: 'currency',
    currency: 'EUR',
});
export function formatChartValue(value: number, chart: Chart) {
    return (chart.currency === 'EUR' ? euroFormat : amountFormat).format(value);
}

export const chartLabels = {
    bar: 'Stupčasti grafikon',
    line: 'Linijski grafikon',
    donut: 'Prstenasti grafikon',
};

export const aggregateLabels = {
    count: 'Broj zapisa',
    sum: 'Zbroj',
    average: 'Prosjek',
    min: 'Minimum',
    max: 'Maksimum',
};

export function canChartGroup(column: KnowledgeColumn) {
    return canGroup(column) || column.type === 'date';
}

export function canMeasure(column: KnowledgeColumn) {
    return column.type === 'number' || computed(column);
}

export function canAccumulate(chart: Chart) {
    return (
        chart.type !== 'donut' &&
        (chart.aggregate === 'sum' || chart.aggregate === 'count')
    );
}

// Resolve the same defaults for preview, saving and column changes. Never
// silently move a saved aggregate to an unrelated numeric property.
export function chartFields(view: KnowledgeView, columns: KnowledgeColumn[]) {
    const groups = columns.filter(canChartGroup);
    const group =
        groups.find((c) => c.key === view.group) ??
        groups.find((c) => c.type === 'select') ??
        groups[0];
    const chart: Chart = { type: 'bar', aggregate: 'count', ...view.chart };
    if (
        chart.aggregate === 'count' ||
        !columns.some((c) => c.key === chart.value && canMeasure(c))
    ) {
        chart.aggregate = 'count';
        delete chart.value;
        delete chart.currency;
    }
    if (group?.type === 'date') chart.interval ??= 'day';
    else delete chart.interval;
    if (!chart.interval || !canAccumulate(chart)) delete chart.cumulative;
    return { group: group?.key, chart };
}

const dayFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'UTC',
    dateStyle: 'medium',
});
const monthFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
});

function label(key: string, interval: Chart['interval']) {
    if (interval === 'month')
        return monthFormat.format(Date.parse(`${key}-01`));
    if (interval === 'day') return dayFormat.format(Date.parse(key));
    return key || 'Bez vrijednosti';
}

const dateKeyLength = { year: 4, month: 7, day: 10 };

export function chartData(rows: KnowledgeItem[], group: string, chart: Chart) {
    const buckets = new Map<
        string,
        { rows: KnowledgeItem[]; numbers: number[] }
    >();
    let omitted = 0;
    for (const row of rows) {
        const raw = property(row, group).trim();
        const key = chart.interval
            ? dateValue(raw).slice(0, dateKeyLength[chart.interval])
            : raw;
        const value =
            chart.value && chart.aggregate !== 'count'
                ? numeric(property(row, chart.value))
                : 1;
        if ((chart.interval && !key) || value === undefined) {
            omitted++;
            continue;
        }
        const bucket = buckets.get(key) ?? { rows: [], numbers: [] };
        bucket.rows.push(row);
        bucket.numbers.push(value);
        buckets.set(key, bucket);
    }
    const points = Array.from(buckets, ([key, bucket]) => ({
        key,
        label: label(key, chart.interval),
        rows: bucket.rows,
        value: Number(aggregate(bucket.numbers, chart.aggregate)),
    }));
    points.sort((a, b) =>
        chart.interval
            ? a.key.localeCompare(b.key)
            : a.value - b.value || a.label.localeCompare(b.label, 'hr'),
    );
    // Chronological totals remain the same when viewing newest dates first.
    if (chart.cumulative) {
        let total = 0;
        for (const point of points) {
            total += point.value;
            point.value = total;
        }
    }
    if (chart.descending) points.reverse();
    const total = Number(
        aggregate(
            Array.from(buckets.values()).flatMap((b) => b.numbers),
            chart.aggregate,
        ),
    );
    return { points, omitted, total };
}
