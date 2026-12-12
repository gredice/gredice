import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import type { ActiveUsers } from './ActiveUsersCard';
import {
    formatDashboardDayMonth,
    formatDashboardLongDay,
    formatDashboardNumber,
    formatDashboardShortWeekday,
} from './dashboardFormat';

const tick = { fontSize: 12, fill: 'hsl(var(--muted-foreground))' };

export default function ActiveUsersChart({
    history,
    series,
}: {
    history: ActiveUsers['history'];
    series: readonly { key: string; label: string; stroke: string }[];
}) {
    return (
        <div className="h-32 w-full">
            <ResponsiveContainer>
                <LineChart
                    data={history}
                    aria-label="Aktivni korisnici po danu"
                    margin={{ top: 6, right: 16, bottom: 0, left: 0 }}
                >
                    <CartesianGrid vertical={false} className="stroke-border" />
                    <XAxis
                        dataKey="date"
                        tickFormatter={
                            history.length > 1 && history.length <= 7
                                ? formatDashboardShortWeekday
                                : formatDashboardDayMonth
                        }
                        tick={tick}
                        tickLine={false}
                        axisLine={false}
                        interval="preserveStartEnd"
                        minTickGap={18}
                        height={24}
                    />
                    <YAxis
                        allowDecimals={false}
                        tickFormatter={formatDashboardNumber}
                        tick={tick}
                        tickLine={false}
                        axisLine={false}
                        width="auto"
                        tickCount={4}
                    />
                    <Tooltip
                        isAnimationActive={false}
                        itemSorter="value"
                        separator="  "
                        labelFormatter={(value) =>
                            formatDashboardLongDay(String(value), true)
                        }
                        formatter={(value) =>
                            formatDashboardNumber(Number(value))
                        }
                        contentStyle={{
                            fontSize: 12,
                            padding: '4px 8px',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '0.5rem',
                            backgroundColor: 'hsl(var(--popover))',
                        }}
                        itemStyle={{ padding: 0 }}
                    />
                    {series.map(({ key, label, stroke }) => (
                        <Line
                            key={key}
                            dataKey={key}
                            name={label}
                            stroke={stroke}
                            strokeWidth={2}
                            dot={
                                history.length <= 7 && {
                                    r: 3,
                                    fill: 'hsl(var(--card))',
                                }
                            }
                            isAnimationActive={false}
                        />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
}
