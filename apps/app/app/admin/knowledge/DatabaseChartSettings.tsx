import type {
    KnowledgeColumn,
    KnowledgeView,
} from '@gredice/storage/knowledge';
import { SelectItems } from '@gredice/ui/SelectItems';
import {
    aggregateLabels,
    type Chart,
    canAccumulate,
    canChartGroup,
    canMeasure,
    chartFields,
    chartLabels,
} from './databaseChartModel';

export function DatabaseChartSettings({
    view,
    columns,
    update,
}: {
    view: KnowledgeView;
    columns: KnowledgeColumn[];
    update: (changes: Partial<KnowledgeView>) => void;
}) {
    const { chart, group } = chartFields(view, columns);
    const measures = columns.filter(canMeasure);
    const groups = columns.filter(canChartGroup);
    const option = (c: KnowledgeColumn) => ({ value: c.key, label: c.name });
    function edit(changes: Partial<Chart>) {
        update({ chart: { ...chart, ...changes } });
    }
    const aggregates: Chart['aggregate'][] = [
        'count',
        'sum',
        'average',
        'min',
        'max',
    ];
    const types: Chart['type'][] = ['bar', 'line', 'donut'];
    return (
        <div className="flex flex-wrap items-end gap-3">
            <SelectItems
                label="Vrsta grafikona"
                value={chart.type}
                items={types.map((value) => ({
                    value,
                    label: chartLabels[value],
                }))}
                onValueChange={(type) => edit({ type })}
            />
            <SelectItems
                label="Grupiraj prema"
                value={group ?? ''}
                items={groups.map(option)}
                disabled={!groups.length}
                onValueChange={(group) => update({ group })}
            />
            {chart.interval && (
                <SelectItems
                    label="Razdoblje"
                    value={chart.interval}
                    items={[
                        { value: 'day', label: 'Dan' },
                        { value: 'month', label: 'Mjesec' },
                        { value: 'year', label: 'Godina' },
                    ]}
                    onValueChange={(interval) => edit({ interval })}
                />
            )}
            <SelectItems
                label="Izračun"
                value={chart.aggregate}
                items={aggregates.map((value) => ({
                    value,
                    label: aggregateLabels[value],
                    disabled: value !== 'count' && !measures.length,
                }))}
                onValueChange={(aggregate) =>
                    edit({
                        aggregate,
                        value:
                            aggregate === 'count'
                                ? undefined
                                : (chart.value ?? measures[0]?.key),
                    })
                }
            />
            {chart.aggregate !== 'count' && (
                <SelectItems
                    label="Brojčano svojstvo"
                    value={chart.value}
                    items={measures.map(option)}
                    onValueChange={(value) => edit({ value })}
                />
            )}
            {chart.aggregate !== 'count' && (
                <SelectItems
                    label="Oblik broja"
                    value={chart.currency ?? ''}
                    items={[
                        { value: '', label: 'Broj' },
                        { value: 'EUR', label: 'Euro (€)' },
                    ]}
                    onValueChange={(currency) =>
                        edit({ currency: currency || undefined })
                    }
                />
            )}
            <SelectItems
                label="Redoslijed grupa"
                value={chart.descending ? 'desc' : 'asc'}
                items={[
                    {
                        value: 'asc',
                        label: chart.interval
                            ? 'Od najstarijeg'
                            : 'Od najmanje vrijednosti',
                    },
                    {
                        value: 'desc',
                        label: chart.interval
                            ? 'Od najnovijeg'
                            : 'Od najveće vrijednosti',
                    },
                ]}
                onValueChange={(order) =>
                    edit({ descending: order === 'desc' })
                }
            />
            {chart.type !== 'donut' && (
                <SelectItems
                    label="Boja grafikona"
                    value={chart.color ?? 'auto'}
                    items={[
                        { value: 'auto', label: 'Automatski' },
                        { value: 'red', label: 'Crvena' },
                    ]}
                    onValueChange={(color) => edit({ color })}
                />
            )}
            {chart.interval && canAccumulate(chart) && (
                <label className="flex min-h-10 items-center gap-2 text-sm">
                    <input
                        type="checkbox"
                        checked={!!chart.cumulative}
                        onChange={(event) =>
                            edit({ cumulative: event.target.checked })
                        }
                    />
                    Kumulativni zbroj
                </label>
            )}
        </div>
    );
}
