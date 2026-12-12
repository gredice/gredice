export function DashboardChartTable<TKey extends string>({
    title,
    series,
    columns,
    formatValue,
}: {
    title: string;
    series: readonly { key: TKey; label: string }[];
    columns: {
        key: string;
        description: string;
        values?: Record<TKey, number>;
    }[];
    formatValue: (value: number) => string;
}) {
    return (
        <details className="mt-2 min-w-0 text-xs">
            <summary className="w-fit cursor-pointer rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                Prikaži podatke
            </summary>
            <div className="mt-2 max-h-64 overflow-auto">
                <table className="w-full text-left tabular-nums [&_th]:px-2 [&_th]:py-1 [&_td]:px-2 [&_td]:py-1">
                    <caption>{title}</caption>
                    <thead>
                        <tr>
                            <th scope="col">Period</th>
                            {series.map((item) => (
                                <th key={item.key} scope="col">
                                    {item.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {columns.map((column) => (
                            <tr key={column.key}>
                                <th scope="row">{column.description}</th>
                                {series.map((item) => (
                                    <td key={item.key}>
                                        {formatValue(
                                            column.values?.[item.key] ?? 0,
                                        )}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </details>
    );
}
