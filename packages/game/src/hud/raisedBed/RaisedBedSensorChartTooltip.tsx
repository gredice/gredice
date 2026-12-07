import { cx } from '@gredice/ui/utils';
import { gameCardClassName } from '../../shared-ui/game-pieces/GamePieces';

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

interface RaisedBedSensorChartTooltipProps {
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
export function RaisedBedSensorChartTooltip({
    active,
    payload,
    header,
    textColor,
    label,
    unit,
}: RaisedBedSensorChartTooltipProps) {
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
