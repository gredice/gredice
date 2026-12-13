'use client';
import type { KnowledgeColumn } from '@gredice/storage/knowledge';
import { Button } from '@gredice/ui/Button';
import { Table } from '@gredice/ui/Table';
import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { DatabaseList } from './DatabaseList';
import {
    aggregateLabels,
    type Chart,
    chartData,
    formatChartValue,
} from './databaseChartModel';
import type { DatabaseViewProps } from './databaseModel';

const Plot = dynamic(
    () => import('./DatabaseChartPlot').then((m) => m.DatabaseChartPlot),
    {
        ssr: false,
        loading: () => (
            <p role="status" className="h-64 p-3 text-sm">
                Učitavanje grafikona…
            </p>
        ),
    },
);

const palette = [
    '#0d9488',
    '#e87927',
    '#6366f1',
    '#dc5067',
    '#0284c7',
    '#a16207',
    '#9333ea',
    '#65a30d',
];

export function DatabaseChart({
    rows,
    fields,
    columns,
    base,
    group,
    chart,
}: Pick<DatabaseViewProps, 'rows' | 'columns' | 'base'> & {
    fields: KnowledgeColumn[];
    group?: string;
    chart: Chart;
}) {
    const [selected, setSelected] = useState<string>();
    if (!group)
        return (
            <p className="p-3 text-sm">
                Za grafikon je potrebno svojstvo datuma, odabira, osobe ili
                teksta.
            </p>
        );
    if (!rows.length) return null;
    const { points, omitted, total } = chartData(rows, group, chart);
    if (!points.length)
        return (
            <p className="p-3 text-sm text-muted-foreground">
                Zapisi nemaju valjan datum ili broj za odabrani grafikon.
            </p>
        );
    if (
        !Number.isFinite(total) ||
        points.some((point) => !Number.isFinite(point.value))
    )
        return <p role="alert">Vrijednosti su izvan raspona grafikona.</p>;
    const current = points.find((p) => p.key === selected);
    const donut = chart.type === 'donut';
    const invalidDonut =
        donut &&
        (points.some((p) => p.value < 0) || !points.some((p) => p.value > 0));
    const metric = [
        chart.cumulative
            ? 'Kumulativni zbroj'
            : aggregateLabels[chart.aggregate],
        fields.find((c) => c.key === chart.value)?.name,
    ]
        .filter(Boolean)
        .join(' · ');
    const category = fields.find((c) => c.key === group)?.name;
    const data = points.map(({ label, value }, i) => ({
        label,
        value,
        fill: donut
            ? palette[i % palette.length]
            : chart.color === 'red'
              ? '#dc4646'
              : palette[0],
    }));
    function select(index: number) {
        const point = points[index];
        if (point) setSelected(point.key === selected ? undefined : point.key);
    }
    const table = (
        <details className="min-w-0" open={donut}>
            <summary className="cursor-pointer text-sm font-medium">
                Vrijednosti po grupama · {points.length}
            </summary>
            <div className="max-h-60 overflow-auto">
                <Table>
                    <caption className="sr-only">
                        {metric} · {category}
                    </caption>
                    <Table.Header>
                        <Table.Row>
                            <Table.Head
                                scope="col"
                                className="h-9 px-2 text-sm"
                            >
                                {category}
                            </Table.Head>
                            <Table.Head
                                scope="col"
                                className="h-9 px-2 text-right text-sm"
                            >
                                {metric}
                            </Table.Head>
                        </Table.Row>
                    </Table.Header>
                    <Table.Body>
                        {points.map((point, i) => (
                            <Table.Row key={point.key}>
                                <Table.Cell className="p-1">
                                    <Button
                                        variant="plain"
                                        size="sm"
                                        className="h-auto min-h-8 max-w-full justify-start gap-2 whitespace-normal px-1 text-left text-sm aria-pressed:bg-muted"
                                        aria-pressed={point.key === selected}
                                        onClick={() => select(i)}
                                    >
                                        {donut && !invalidDonut && (
                                            <span
                                                className="size-2.5 shrink-0 rounded-full"
                                                style={{
                                                    backgroundColor:
                                                        data[i].fill,
                                                }}
                                            />
                                        )}
                                        <span className="[overflow-wrap:anywhere]">
                                            {point.label}
                                        </span>
                                        <span className="sr-only">
                                            {' '}
                                            – Prikaži zapise
                                        </span>
                                    </Button>
                                </Table.Cell>
                                <Table.Cell className="px-2 py-1 text-right text-sm tabular-nums">
                                    {formatChartValue(point.value, chart)}
                                </Table.Cell>
                            </Table.Row>
                        ))}
                    </Table.Body>
                </Table>
            </div>
        </details>
    );
    return (
        <figure className="@container min-w-0 space-y-3">
            <figcaption className="flex flex-wrap items-baseline gap-2 text-sm">
                <span className="text-muted-foreground [overflow-wrap:anywhere]">
                    {metric}
                </span>
                <strong className="text-xl tabular-nums">
                    {formatChartValue(total, chart)}
                </strong>
            </figcaption>
            {omitted > 0 && (
                <p className="text-sm text-muted-foreground">
                    Izostavljeni zapisi bez valjanog datuma ili broja ·{' '}
                    {omitted}
                </p>
            )}

            {invalidDonut && (
                <p className="text-sm text-muted-foreground">
                    Prstenasti grafikon traži barem jednu pozitivnu vrijednost i
                    ne podržava negativne vrijednosti.
                </p>
            )}
            <div
                className={cx(
                    'grid min-w-0 items-center gap-2',
                    donut && !invalidDonut && '@xl:grid-cols-2',
                )}
            >
                {!invalidDonut && (
                    <Plot
                        chart={chart}
                        metric={metric}
                        data={data}
                        select={select}
                    />
                )}
                {table}
            </div>
            {current && (
                <section
                    aria-label={`Zapisi · ${current.label}`}
                    data-record-order={JSON.stringify(
                        current.rows.map((row) => row.id),
                    )}
                >
                    <div className="flex items-center justify-between gap-2 text-sm">
                        <span role="status" className="break-all">
                            {current.label} ·{' '}
                            {formatChartValue(current.value, chart)} · Zapisi (
                            {current.rows.length})
                        </span>
                        <Button
                            size="sm"
                            variant="plain"
                            onClick={() => setSelected(undefined)}
                        >
                            Sakrij zapise
                        </Button>
                    </div>
                    <DatabaseList
                        rows={current.rows}
                        columns={columns}
                        base={base}
                    />
                </section>
            )}
        </figure>
    );
}
