import type {
    KnowledgeColumn,
    KnowledgeItem,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { dateValue, property } from './databaseModel';
import { orderBy } from './databaseRules';

export type MonthGroup = {
    key: string;
    label: string;
    rows: KnowledgeItem[];
};

const monthName = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
});

export function monthColumn(view: KnowledgeView, columns: KnowledgeColumn[]) {
    if (view.type === 'table' && view.monthGroup) {
        return columns.find(
            (column) =>
                column.type === 'date' && column.key === view.monthGroup,
        )?.key;
    }
}

// Rows have already been filtered and sorted. Keep that order inside each
// month and share the displayed order with next/previous record navigation.
export function tableMonths(
    rows: KnowledgeItem[],
    view: KnowledgeView,
    columns: KnowledgeColumn[],
): MonthGroup[] | undefined {
    const key = monthColumn(view, columns);
    if (!key) return;
    const descending = orderBy(view).find((s) => s.key === key)?.descending;
    const buckets = Map.groupBy(rows, (row) =>
        dateValue(property(row, key).trim()).slice(0, 7),
    );
    return [...buckets.entries()]
        .sort(([a], [b]) => {
            if (!a || !b) return b.length - a.length;
            return descending ? b.localeCompare(a) : a.localeCompare(b);
        })
        .map(([month, records]) => ({
            key: month,
            label: month
                ? monthName.format(Date.parse(`${month}-01`))
                : 'Bez datuma',
            rows: records,
        }));
}
