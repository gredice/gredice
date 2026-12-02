import { Button } from '@gredice/ui/Button';
import { Card, CardContent } from '@gredice/ui/Card';
import { GameThermometerIcon, GameWaterIcon } from '@gredice/ui/GameIcons';
import { Check, Down, ShoppingCart, Up, Warning } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Tabs, TabsList, TabsTrigger } from '@gredice/ui/Tabs';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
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
import { usePreviewWriteNotice } from '../../hooks/usePreviewWriteNotice';
import {
    RaisedBedSensorHistoryRequestError,
    useRaisedBedSensorHistory,
} from '../../hooks/useRaisedBedSensorHistory';
import { useRaisedBedSensors } from '../../hooks/useRaisedBedSensors';
import { useSetShoppingCartItem } from '../../hooks/useSetShoppingCartItem';
import { useShoppingCart } from '../../hooks/useShoppingCart';
import { useIsLocalHudPreview } from '../../localPreview';
import { ButtonGreen } from '../../shared-ui/ButtonGreen';
import { GameModal } from '../../shared-ui/game-modal';
import { gameCardClassName } from '../../shared-ui/game-pieces/GamePieces';
import { useNeighboringRaisedBeds } from './useNeighboringRaisedBeds';

/**
 * A sensor reading on the chart's hover card: at most one decimal, in
 * Croatian. Probes report in steps such as 1/16 °C, and four decimals
 * pushed the card out of the chart on a 320 px phone.
 */
const sensorReadingFormat = new Intl.NumberFormat('hr-HR', {
    maximumFractionDigits: 1,
});

interface TooltipPayload {
    value?: number | string;
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: TooltipPayload[];
    header: string;
    textColor?: string;
    label?: number | string;
    unit?: string;
}

/**
 * The hover card of a sensor chart: a small game card with the reading's
 * time and its value in the sensor's colour. `textColor` takes a shade for
 * each theme that keeps 4.5:1 on the card.
 */
function CustomTooltip({
    active,
    payload,
    header,
    textColor,
    label,
    unit,
}: CustomTooltipProps) {
    if (active && payload?.length) {
        // The time axis hands over the reading's timestamp as a number;
        // turned into a string first it parsed as "Invalid Date".
        const date = label === undefined ? undefined : new Date(label);
        const payloadFormatted =
            date && !Number.isNaN(date.getTime())
                ? date.toLocaleDateString('hr-HR', {
                      month: 'short',
                      day: 'numeric',
                  }) +
                  ' ' +
                  date.toLocaleTimeString('hr-HR', {
                      hour: '2-digit',
                      minute: '2-digit',
                  })
                : undefined;
        const value = payload[0]?.value;
        const reading =
            typeof value === 'number'
                ? sensorReadingFormat.format(value)
                : (value ?? '');
        return (
            <div
                className={cx(
                    gameCardClassName,
                    'whitespace-nowrap px-3 py-2 text-sm leading-snug',
                )}
                data-game-chart-tooltip=""
            >
                {payloadFormatted && (
                    <p className="text-xs tabular-nums">{payloadFormatted}</p>
                )}
                <p
                    className={cx('font-extrabold tabular-nums', textColor)}
                >{`${header}: ${reading}${unit}`}</p>
            </div>
        );
    }
    return null;
}

function Metric({
    label,
    value,
    icon,
    color,
}: {
    label: string;
    icon?: React.ReactNode;
    value: string;
    color?: string;
}) {
    return (
        <Card className="text-center">
            <Typography level="body3">{label}</Typography>
            <div className="flex items-center justify-center space-x-1">
                {icon}
                <Typography level="body1" bold className={color}>
                    {value}
                </Typography>
            </div>
        </Card>
    );
}

function SensorInfoModal({
    icon,
    header,
    unit,
    yDomain,
    colors,
    positiveTrend,
    references,
    trigger,
    gardenId,
    raisedBedId,
    status,
    sensorId,
    type,
}: {
    icon: React.ReactNode;
    header: string;
    unit: string;
    colors: {
        text: string;
        area: string;
        areaGradientStart: string;
        areaGradientEnd: string;
    };
    yDomain: [number, number];
    positiveTrend?: boolean;
    references?: {
        value: number;
        label: string;
        color: string;
        bgColor: string;
        strokeColor: string;
        refStrokeColor: string;
    }[];
    trigger: React.ReactNode;
    gardenId: number;
    raisedBedId: number;
    status: string | undefined;
    sensorId?: number;
    type: string;
}) {
    const setShoppingCartItem = useSetShoppingCartItem();
    const { blockPreviewWrite, notice } = usePreviewWriteNotice();
    const { data: shoppingCart } = useShoppingCart();
    const [duration, setDuration] = useState(3); // Default duration in days
    const {
        data: sensorDetails,
        error,
        isError,
        isPending,
    } = useRaisedBedSensorHistory(
        gardenId,
        raisedBedId,
        sensorId,
        type,
        duration,
    );

    const sensorNotFound =
        error instanceof RaisedBedSensorHistoryRequestError &&
        error.status === 404;
    const chartData = sensorNotFound
        ? []
        : (sensorDetails?.values ?? []).toSorted(
              (a, b) => a.timestamp - b.timestamp,
          );
    const showingLastAvailable = isError && chartData.length > 0;
    let historyMessage: string | undefined;
    if (isError) {
        historyMessage = showingLastAvailable
            ? 'Povijest očitanja nije moguće osvježiti. Prikazana su posljednja dostupna očitanja.'
            : 'Povijest očitanja senzora trenutačno nije dostupna.';
    } else if (isPending) {
        historyMessage = 'Učitavanje očitanja senzora…';
    } else if (chartData.length === 0) {
        historyMessage = 'Nema očitanja za odabrano razdoblje.';
    }

    const currentReading = chartData.at(-1)?.value;
    const previousReading = chartData.at(-2)?.value;
    const trend =
        currentReading === undefined || previousReading === undefined
            ? undefined
            : currentReading - previousReading;
    const trendIsRising = trend !== undefined && trend >= 0;
    const TrendIcon = trendIsRising ? Up : Down;
    const trendColor = (
        positiveTrend
            ? trendIsRising
            : trend !== undefined && trend <= 0
    )
        ? 'text-green-500'
        : 'text-red-500';
    const averageReading =
        chartData.length > 0
            ? Math.round(
                  chartData.reduce((sum, item) => sum + item.value, 0) /
                      chartData.length,
              )
            : undefined;

    // Determine moisture status
    const getStatus = (value: number | undefined) => {
        // Use references to determine status
        if (value === undefined || !references || references.length === 0) {
            return {
                status: 'Nepoznato',
                color: 'text-gray-600 dark:text-gray-200',
            };
        }
        const reference = references.find((ref) => value >= ref.value);
        if (reference) {
            return { status: reference.label, color: reference.color };
        }
        return {
            status: 'Nepoznato',
            color: 'text-gray-600 dark:text-gray-200',
        };
    };

    const currentStatus = getStatus(currentReading);
    const absoluteStatus = getStatus(averageReading);

    // Determine whether the sensor is in the shopping cart
    // If the sensor is in the cart for this raised bed or any neighboring raised bed, consider it in the cart
    const neighboringRaisedBeds = useNeighboringRaisedBeds(raisedBedId);
    const isSensorInShoppingCart = shoppingCart?.items.some(
        (item) =>
            (item.raisedBedId === raisedBedId ||
                (neighboringRaisedBeds?.some(
                    (bed) => bed.id === item.raisedBedId,
                ) ??
                    false)) &&
            item.gardenId === gardenId &&
            item.entityId === '180' &&
            item.entityTypeName === 'operation',
    );

    async function handleBuySensor() {
        if (blockPreviewWrite()) return;
        await setShoppingCartItem.mutateAsync({
            amount: 1,
            entityId: '180', // TODO: Replace with actual operation ID
            entityTypeName: 'operation',
            gardenId: gardenId,
            raisedBedId: raisedBedId,
        });
    }

    return (
        <GameModal
            trigger={trigger}
            title="Detalji senzora"
            className="max-w-3xl overflow-hidden"
        >
            <div className="relative w-full h-full">
                <div className="w-full space-y-1 overflow-hidden">
                    {/* Mobile-Responsive Header */}
                    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between space-y-1.5 sm:space-y-0">
                        <Stack spacing={2}>
                            <Row spacing={2}>
                                {icon}
                                <div>
                                    <Typography level="h5">{header}</Typography>
                                    <Typography level="body2">
                                        Očitanje senzora tvoje gredice
                                    </Typography>
                                </div>
                            </Row>
                            <div>
                                <Tabs value={duration.toString()}>
                                    <TabsList className="border">
                                        <TabsTrigger
                                            value="1"
                                            onClick={() => setDuration(1)}
                                        >
                                            1 dan
                                        </TabsTrigger>
                                        <TabsTrigger
                                            value="3"
                                            onClick={() => setDuration(3)}
                                        >
                                            3 dana
                                        </TabsTrigger>
                                        <TabsTrigger
                                            value="10"
                                            onClick={() => setDuration(10)}
                                        >
                                            10 dana
                                        </TabsTrigger>
                                        <TabsTrigger
                                            value="30"
                                            onClick={() => setDuration(30)}
                                        >
                                            30 dana
                                        </TabsTrigger>
                                    </TabsList>
                                </Tabs>
                            </div>
                        </Stack>

                        {/* Stats */}
                        <div
                            hidden={sensorNotFound}
                            className="grid grid-cols-3 gap-1"
                        >
                            <Metric
                                label={
                                    showingLastAvailable
                                        ? 'Posljednje dostupno'
                                        : 'Trenutno'
                                }
                                value={
                                    currentReading === undefined
                                        ? '–'
                                        : `${currentReading}${unit}`
                                }
                                color={currentStatus.color}
                            />
                            <Metric
                                label="Trend"
                                value={
                                    trend === undefined
                                        ? '–'
                                        : `${trend >= 0 ? '+' : ''}${trend}${unit}`
                                }
                                icon={
                                    trend !== undefined && (
                                        <TrendIcon
                                            className={cx(
                                                'size-5 shrink-0',
                                                trendColor,
                                            )}
                                        />
                                    )
                                }
                                color={
                                    trend === undefined ? undefined : trendColor
                                }
                            />
                            <Metric
                                label="Prosjek"
                                value={
                                    averageReading === undefined
                                        ? '–'
                                        : `${averageReading}${unit}`
                                }
                                color={absoluteStatus.color}
                            />
                        </div>
                    </div>

                    {Boolean(sensorId) && status === 'active' && (
                        <Typography
                            level="body2"
                            role="status"
                            aria-atomic="true"
                        >
                            {historyMessage}
                        </Typography>
                    )}

                    {/* Responsive Chart */}
                    <Card hidden={sensorNotFound}>
                        <CardContent>
                            <div className="h-[240px] sm:h-[280px] w-full">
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
                                                    stopColor={
                                                        colors.areaGradientStart
                                                    }
                                                    stopOpacity={0.6}
                                                />
                                                <stop
                                                    offset="100%"
                                                    stopColor={
                                                        colors.areaGradientEnd
                                                    }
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
                                                new Date(v).toLocaleDateString(
                                                    'hr-HR',
                                                    {
                                                        month: 'short',
                                                        day: 'numeric',
                                                    },
                                                ) +
                                                ' ' +
                                                new Date(v).toLocaleTimeString(
                                                    'hr-HR',
                                                    {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    },
                                                )
                                            }
                                            type="number"
                                            domain={[
                                                new Date(
                                                    Date.now() -
                                                        duration *
                                                            24 *
                                                            60 *
                                                            60 *
                                                            1000,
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
                                                <CustomTooltip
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
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Responsive Legend */}
                    {!sensorNotFound && references && (
                        <div className="grid grid-cols-2 sm:flex sm:justify-center sm:space-x-4 gap-2 sm:gap-0 text-xs">
                            {references?.map((ref) => (
                                <div
                                    key={ref.value}
                                    className="flex items-center space-x-1"
                                >
                                    <div
                                        className={`w-3 h-2 rounded shrink-0 ${ref.bgColor}`}
                                    ></div>
                                    <span className={ref.color}>
                                        {ref.label}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
                {(status !== 'active' || !sensorId) && (
                    <div className="absolute inset-0 bg-background/20 backdrop-blur-md -m-6">
                        {!status && !isSensorInShoppingCart && (
                            <div className="flex flex-col items-center justify-center h-full gap-4 p-6">
                                <Typography level="body1">
                                    Nemaš postavljen senzor za ovu gredicu.
                                </Typography>
                                <Stack spacing={2}>
                                    <Typography
                                        level="body2"
                                        className="max-w-md"
                                        center
                                    >
                                        Postavi senzor za praćenje vlažnosti i
                                        temperature tla.
                                    </Typography>
                                    <Typography
                                        level="body2"
                                        className="max-w-md"
                                        center
                                    >
                                        Senzor će ti pomoći da bolje razumiješ
                                        uvjete u tlu tvoje gredice i dovedeš
                                        brigu o svojim biljkama na višu razinu.
                                    </Typography>
                                </Stack>
                                <Button
                                    variant="solid"
                                    startDecorator={
                                        <ShoppingCart className="size-5 shrink-0" />
                                    }
                                    endDecorator={
                                        <Typography
                                            level="body1"
                                            className="ml-1 bg-background rounded-full px-2"
                                        >
                                            9.99 €
                                        </Typography>
                                    }
                                    onClick={handleBuySensor}
                                >
                                    Postavi
                                </Button>
                                {notice && (
                                    <Typography role="status" level="body2">
                                        {notice}
                                    </Typography>
                                )}
                            </div>
                        )}
                        {(status === 'new' || status === 'installed') && (
                            <div className="flex flex-col items-center justify-center h-full gap-4 p-6">
                                <Typography level="body1">
                                    Senzor je u procesu instalacije...
                                </Typography>
                                <Typography
                                    level="body2"
                                    className="max-w-md text-balance"
                                    center
                                >
                                    Javit ćemo ti kada bude spreman.
                                </Typography>
                                <Spinner
                                    loading
                                    loadingLabel={'Instalacija u tijeku...'}
                                />
                            </div>
                        )}
                        {!status && isSensorInShoppingCart && (
                            <div className="flex flex-col items-center justify-center h-full gap-4 p-6">
                                <Typography level="body1">
                                    Senzor je već u tvojoj košari.
                                </Typography>
                                <Typography
                                    level="body2"
                                    className="max-w-md text-balance"
                                    center
                                >
                                    Senzor za praćenje vlažnosti i temperature
                                    tla te čekaju u košari. Dovrši kupovinu i
                                    uskoro možeš početi pratiti uvjete u tlu
                                    svoje gredice!
                                </Typography>
                                <div className="relative flex flex-col items-center justify-center">
                                    <Row spacing={2}>
                                        <Check className="absolute -right-1 -top-1 size-5 shrink-0 rounded-full bg-green-500" />
                                        <ShoppingCart className="size-8 shrink-0" />
                                    </Row>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </GameModal>
    );
}

const STALE_THRESHOLD_MS = 48 * 60 * 60 * 1000; // 48 hours

/** A reading in the action bar: a 44 px touch target on phones. */
const sensorChipClassName = 'max-md:min-h-11';

function isSensorDataStale(updatedAt: string | null | undefined): boolean {
    if (!updatedAt) return true;
    const updatedTime = new Date(updatedAt).getTime();
    return Date.now() - updatedTime > STALE_THRESHOLD_MS;
}

export function RaisedBedSensorInfo({
    gardenId,
    raisedBedId,
}: {
    gardenId: number;
    raisedBedId: number;
}) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const {
        data: sensors,
        isLoading,
        error,
    } = useRaisedBedSensors(gardenId, raisedBedId);

    type SensorReading = {
        id: number;
        status: string;
        type: 'soil_moisture' | 'soil_temperature';
        value: string | null;
        updatedAt: string | null;
    };

    type SensorGroup = {
        id: number;
        status: string;
        soilMoisture?: SensorReading;
        soilTemperature?: SensorReading;
    };

    const sensorGroups: SensorGroup[] = Array.isArray(sensors)
        ? (() => {
              const groups = (sensors as SensorReading[]).reduce(
                  (acc: Map<number, SensorGroup>, sensor: SensorReading) => {
                      const existing = acc.get(sensor.id) ?? {
                          id: sensor.id,
                          status: sensor.status,
                      };
                      if (sensor.type === 'soil_moisture') {
                          existing.soilMoisture = sensor;
                      } else if (sensor.type === 'soil_temperature') {
                          existing.soilTemperature = sensor;
                      }
                      existing.status = sensor.status;
                      acc.set(sensor.id, existing);
                      return acc;
                  },
                  new Map<number, SensorGroup>(),
              );
              return Array.from(groups.values()).sort(
                  (a: SensorGroup, b: SensorGroup) => a.id - b.id,
              );
          })()
        : [];

    if (sensorGroups.length === 0) {
        const sensorUnavailable = Boolean(error) || isLocalHudPreview;
        return (
            <div className="flex w-full flex-row gap-1">
                <SensorInfoModal
                    icon={
                        <GameWaterIcon
                            className="size-7 shrink-0"
                            aria-hidden
                        />
                    }
                    header="Vlažnost tla"
                    unit="%"
                    yDomain={[0, 100]}
                    colors={{
                        text: 'text-blue-700 dark:text-blue-300',
                        area: '#93c5fd',
                        areaGradientStart: '#bfdbfe',
                        areaGradientEnd: '#60a5fa',
                    }}
                    positiveTrend
                    references={[
                        {
                            value: 61,
                            label: 'Visoka (61-100%)',
                            color: 'text-blue-500',
                            bgColor: 'bg-blue-500',
                            strokeColor: 'stroke-blue-500',
                            refStrokeColor: '#60a5fa',
                        },
                        {
                            value: 41,
                            label: 'Dobro (41-60%)',
                            color: 'text-green-600',
                            bgColor: 'bg-green-600',
                            strokeColor: 'stroke-green-600',
                            refStrokeColor: '#34d399',
                        },
                        {
                            value: 21,
                            label: 'Srednje (21-40%)',
                            color: 'text-orange-600',
                            bgColor: 'bg-orange-600',
                            strokeColor: 'stroke-orange-600',
                            refStrokeColor: '#f97316',
                        },
                        {
                            value: 0,
                            label: 'Nisko (0-20%)',
                            color: 'text-red-600',
                            bgColor: 'bg-red-600',
                            strokeColor: 'stroke-red-600',
                            refStrokeColor: '#ef4444',
                        },
                    ]}
                    trigger={
                        <ButtonGreen
                            size="sm"
                            className={cx(sensorChipClassName, 'px-2')}
                            shape="round-on-phones"
                            fullWidth
                        >
                            <Row spacing={1}>
                                <GameWaterIcon
                                    className="size-5 shrink-0"
                                    aria-hidden
                                />
                                <span className="sr-only">Vlažnost tla: </span>
                                {isLoading && <Skeleton className="w-6 h-4" />}
                                {!isLoading && sensorUnavailable && (
                                    <>
                                        <Warning
                                            aria-hidden
                                            className="size-5 shrink-0 text-red-500"
                                        />
                                        <span className="sr-only">
                                            Nema očitanja
                                        </span>
                                    </>
                                )}
                                {!isLoading && !sensorUnavailable && (
                                    <span className="whitespace-nowrap">
                                        -%
                                    </span>
                                )}
                            </Row>
                        </ButtonGreen>
                    }
                    gardenId={gardenId}
                    raisedBedId={raisedBedId}
                    status={undefined}
                    sensorId={undefined}
                    type="soil_moisture"
                />
                <SensorInfoModal
                    icon={
                        <GameThermometerIcon
                            className="size-7 shrink-0"
                            aria-hidden
                        />
                    }
                    header="Temperatura tla"
                    unit="°C"
                    yDomain={[-5, 40]}
                    colors={{
                        text: 'text-red-700 dark:text-red-300',
                        area: '#fca5a5',
                        areaGradientStart: '#f87171',
                        areaGradientEnd: '#fca5a5',
                    }}
                    trigger={
                        <ButtonGreen
                            size="sm"
                            className={cx(sensorChipClassName, 'px-2')}
                            shape="round-on-phones"
                            fullWidth
                        >
                            <Row spacing={1}>
                                <GameThermometerIcon
                                    className="size-5 shrink-0"
                                    aria-hidden
                                />
                                <span className="sr-only">
                                    Temperatura tla:{' '}
                                </span>
                                {isLoading && <Skeleton className="w-6 h-4" />}
                                {!isLoading && sensorUnavailable && (
                                    <>
                                        <Warning
                                            aria-hidden
                                            className="size-5 shrink-0 text-red-500"
                                        />
                                        <span className="sr-only">
                                            Nema očitanja
                                        </span>
                                    </>
                                )}
                                {!isLoading && !sensorUnavailable && (
                                    <span className="whitespace-nowrap">
                                        -°C
                                    </span>
                                )}
                            </Row>
                        </ButtonGreen>
                    }
                    gardenId={gardenId}
                    raisedBedId={raisedBedId}
                    status={undefined}
                    sensorId={undefined}
                    type="soil_temperature"
                />
            </div>
        );
    }

    return (
        <Stack spacing={1}>
            {sensorGroups.map((group) => {
                const moistureStatus =
                    group.soilMoisture?.status ?? group.status;
                const temperatureStatus =
                    group.soilTemperature?.status ?? group.status;
                return (
                    <div
                        className="flex flex-row gap-1 md:gap-0.5"
                        key={`sensor-${group.id}`}
                    >
                        <SensorInfoModal
                            icon={
                                <GameWaterIcon
                                    className="size-7 shrink-0"
                                    aria-hidden
                                />
                            }
                            header="Vlažnost tla"
                            unit="%"
                            yDomain={[0, 100]}
                            colors={{
                                text: 'text-blue-700 dark:text-blue-300',
                                area: '#93c5fd',
                                areaGradientStart: '#bfdbfe',
                                areaGradientEnd: '#60a5fa',
                            }}
                            positiveTrend
                            references={[
                                {
                                    value: 61,
                                    label: 'Visoka (61-100%)',
                                    color: 'text-blue-500',
                                    bgColor: 'bg-blue-500',
                                    strokeColor: 'stroke-blue-500',
                                    refStrokeColor: '#60a5fa',
                                },
                                {
                                    value: 41,
                                    label: 'Dobro (41-60%)',
                                    color: 'text-green-600',
                                    bgColor: 'bg-green-600',
                                    strokeColor: 'stroke-green-600',
                                    refStrokeColor: '#34d399',
                                },
                                {
                                    value: 21,
                                    label: 'Srednje (21-40%)',
                                    color: 'text-orange-600',
                                    bgColor: 'bg-orange-600',
                                    strokeColor: 'stroke-orange-600',
                                    refStrokeColor: '#f97316',
                                },
                                {
                                    value: 0,
                                    label: 'Nisko (0-20%)',
                                    color: 'text-red-600',
                                    bgColor: 'bg-red-600',
                                    strokeColor: 'stroke-red-600',
                                    refStrokeColor: '#ef4444',
                                },
                            ]}
                            trigger={
                                <ButtonGreen
                                    size="sm"
                                    className={sensorChipClassName}
                                    shape="round-on-phones"
                                >
                                    <Row spacing={1}>
                                        <GameWaterIcon
                                            className="size-5 shrink-0"
                                            aria-hidden
                                        />
                                        <span className="sr-only">
                                            Vlažnost tla:{' '}
                                        </span>
                                        {isLoading && (
                                            <Skeleton className="w-6 h-4" />
                                        )}
                                        {!isLoading && error && (
                                            <Warning className="size-5 shrink-0 text-red-500" />
                                        )}
                                        {!isLoading && !error && (
                                            <span>
                                                {isSensorDataStale(
                                                    group.soilMoisture
                                                        ?.updatedAt,
                                                )
                                                    ? '-'
                                                    : (group.soilMoisture
                                                          ?.value ?? '-')}
                                                %
                                            </span>
                                        )}
                                    </Row>
                                </ButtonGreen>
                            }
                            gardenId={gardenId}
                            raisedBedId={raisedBedId}
                            status={moistureStatus}
                            sensorId={group.soilMoisture?.id ?? group.id}
                            type="soil_moisture"
                        />
                        <SensorInfoModal
                            icon={
                                <GameThermometerIcon
                                    className="size-7 shrink-0"
                                    aria-hidden
                                />
                            }
                            header="Temperatura tla"
                            unit="°C"
                            yDomain={[-5, 40]} // Adjusted for soil temperature range
                            colors={{
                                text: 'text-red-700 dark:text-red-300',
                                area: '#fca5a5',
                                areaGradientStart: '#f87171',
                                areaGradientEnd: '#fca5a5',
                            }}
                            trigger={
                                <ButtonGreen
                                    size="sm"
                                    className={sensorChipClassName}
                                    shape="round-on-phones"
                                >
                                    <Row spacing={1}>
                                        <GameThermometerIcon
                                            className="size-5 shrink-0"
                                            aria-hidden
                                        />
                                        <span className="sr-only">
                                            Temperatura tla:{' '}
                                        </span>
                                        {isLoading && (
                                            <Skeleton className="w-6 h-4" />
                                        )}
                                        {!isLoading && error && (
                                            <Warning className="size-5 shrink-0 text-red-500" />
                                        )}
                                        {!isLoading && !error && (
                                            <span>
                                                {isSensorDataStale(
                                                    group.soilTemperature
                                                        ?.updatedAt,
                                                )
                                                    ? '-'
                                                    : (group.soilTemperature
                                                          ?.value ?? '-')}
                                                °C
                                            </span>
                                        )}
                                    </Row>
                                </ButtonGreen>
                            }
                            gardenId={gardenId}
                            raisedBedId={raisedBedId}
                            status={temperatureStatus}
                            sensorId={group.soilTemperature?.id ?? group.id}
                            type="soil_temperature"
                        />
                    </div>
                );
            })}
        </Stack>
    );
}
