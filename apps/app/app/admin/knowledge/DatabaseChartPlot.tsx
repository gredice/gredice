import {
    Bar,
    CartesianGrid,
    ComposedChart,
    Line,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import {
    type Chart,
    chartLabels,
    formatChartValue,
} from './databaseChartModel';

const tick = { fontSize: 12, fill: 'hsl(var(--muted-foreground))' };
const axisFormat = new Intl.NumberFormat('hr-HR', { notation: 'compact' });

export function DatabaseChartPlot({
    chart,
    metric,
    data,
    select,
}: {
    chart: Chart;
    metric: string;
    data: { label: string; value: number; fill: string }[];
    select: (index: number) => void;
}) {
    const tooltip = (
        <Tooltip
            contentStyle={{
                maxWidth: '16rem',
                overflowWrap: 'anywhere',
                whiteSpace: 'normal',
                backgroundColor: 'hsl(var(--background))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
            }}
            itemStyle={{ color: 'hsl(var(--foreground))' }}
            cursor={{ fill: 'hsl(var(--primary) / 0.06)' }}
            formatter={(value) => formatChartValue(Number(value), chart)}
        />
    );
    return (
        <div
            className="h-64 min-w-0 cursor-pointer overflow-hidden"
            role="img"
            aria-label={`${chartLabels[chart.type]} · ${metric}`}
        >
            <ResponsiveContainer width="100%" height="100%">
                {chart.type === 'donut' ? (
                    <PieChart>
                        <Pie
                            data={data}
                            dataKey="value"
                            nameKey="label"
                            innerRadius="58%"
                            outerRadius="92%"
                            stroke="hsl(var(--background))"
                            isAnimationActive={false}
                            onClick={(_, index) => select(index)}
                        />
                        {tooltip}
                    </PieChart>
                ) : (
                    <ComposedChart
                        // A quick click must select the current point even before the next animation frame.
                        throttledEvents={[]}
                        data={data}
                        margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
                        onClick={({ activeIndex }) => {
                            if (activeIndex != null)
                                select(Number(activeIndex));
                        }}
                    >
                        <CartesianGrid
                            className="stroke-border"
                            strokeDasharray="3 3"
                            vertical={false}
                        />
                        <XAxis
                            dataKey="label"
                            interval="preserveStartEnd"
                            minTickGap={20}
                            tick={tick}
                            tickFormatter={(value: string) =>
                                value.length > 16
                                    ? `${value.slice(0, 15)}…`
                                    : value
                            }
                            tickLine={false}
                            axisLine={false}
                        />
                        <YAxis
                            width="auto"
                            allowDecimals={chart.aggregate !== 'count'}
                            tick={tick}
                            tickFormatter={(value: number) =>
                                axisFormat.format(value)
                            }
                            tickLine={false}
                            axisLine={false}
                        />
                        {tooltip}
                        {chart.type === 'bar' ? (
                            <Bar
                                dataKey="value"
                                name={metric}
                                fill={data[0]?.fill}
                                maxBarSize={56}
                                isAnimationActive={false}
                            />
                        ) : (
                            <Line
                                dataKey="value"
                                name={metric}
                                stroke={data[0]?.fill}
                                strokeWidth={2}
                                dot={data.length < 24}
                                isAnimationActive={false}
                            />
                        )}
                    </ComposedChart>
                )}
            </ResponsiveContainer>
        </div>
    );
}
