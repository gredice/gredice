import {
    Area,
    AreaChart,
    CartesianGrid,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { RaisedBedSensorChartTooltip } from './RaisedBedSensorChartTooltip';

export function RaisedBedSensorHistoryChart({
    chartData,
    colors,
    duration,
    header,
    references,
    unit,
    yDomain,
}: {
    chartData: { timestamp: number; value: number }[];
    colors: {
        text: string;
        area: string;
        areaGradientStart: string;
        areaGradientEnd: string;
    };
    duration: number;
    header: string;
    references?: readonly { value: number; refStrokeColor: string }[];
    unit: string;
    yDomain: [number, number];
}) {
    return (
        <ResponsiveContainer width="100%" height="100%">
            <AreaChart
                data={chartData}
                margin={{
                    top: 8,
                    right: 4,
                    left: 20,
                    bottom: 0,
                }}
            >
                <defs>
                    <linearGradient
                        id="valueGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                    >
                        <stop
                            offset="0%"
                            stopColor={colors.areaGradientStart}
                            stopOpacity={0.6}
                        />
                        <stop
                            offset="100%"
                            stopColor={colors.areaGradientEnd}
                            stopOpacity={0.1}
                        />
                    </linearGradient>
                </defs>

                <CartesianGrid
                    strokeDasharray="3 3"
                    className="stroke-neutral-200 dark:stroke-neutral-800"
                />

                <XAxis
                    dataKey="timestamp"
                    tick={{ fontSize: 9 }}
                    tickFormatter={(v) =>
                        new Date(v).toLocaleDateString('hr-HR', {
                            month: 'short',
                            day: 'numeric',
                        }) +
                        ' ' +
                        new Date(v).toLocaleTimeString('hr-HR', {
                            hour: '2-digit',
                            minute: '2-digit',
                        })
                    }
                    type="number"
                    domain={[
                        new Date(
                            Date.now() - duration * 24 * 60 * 60 * 1000,
                        ).getTime(),
                        Date.now(),
                    ]}
                    angle={-35}
                    textAnchor="end"
                    height={50}
                    interval="preserveStartEnd"
                    minTickGap={10}
                />

                <YAxis
                    domain={yDomain}
                    tick={{ fontSize: 9 }}
                    width={30}
                    label={{
                        value: `${header} (${unit})`,
                        angle: -90,
                        position: 'insideLeft',
                        style: {
                            textAnchor: 'middle',
                            fontSize: '10px',
                        },
                    }}
                />

                {/* Reference lines - lighter on mobile */}
                {references?.map((ref) => (
                    <ReferenceLine
                        key={ref.value}
                        y={ref.value}
                        stroke={ref.refStrokeColor}
                        strokeDasharray="8 8"
                        opacity={0.5}
                    />
                ))}

                <Tooltip
                    content={
                        <RaisedBedSensorChartTooltip
                            header={header}
                            unit={unit}
                            textColor={colors.text}
                        />
                    }
                />

                <Area
                    type="monotone"
                    dataKey="value"
                    stroke={colors.area}
                    strokeWidth={2}
                    fill="url(#valueGradient)"
                    fillOpacity={1}
                    dot={false}
                    activeDot={false}
                    // Draw in within the interface's entrance time, not the
                    // default 1.5 s; Recharts skips it under reduced motion.
                    animationDuration={400}
                    animationEasing="ease-out"
                />
            </AreaChart>
        </ResponsiveContainer>
    );
}
