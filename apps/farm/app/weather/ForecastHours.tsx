import { weatherIcons } from '@gredice/game/weather-icons';
import { type ForecastDay, night, numberLabel } from './weatherData';

export function ForecastHours({
    entries,
}: {
    entries: ForecastDay['entries'];
}) {
    return (
        <ul className="farm-panel flex overflow-x-auto p-2 text-center text-xs">
            {entries.map((entry) => {
                const Icon =
                    weatherIcons[entry.symbol]?.[
                        night(entry.time) ? 'night' : 'day'
                    ];
                return (
                    <li
                        key={entry.time}
                        className="flex min-w-11 max-[359px]:min-w-10 flex-1 flex-col items-center gap-1 py-1"
                    >
                        <span className="text-muted-foreground">
                            {String(entry.time).padStart(2, '0')} h
                        </span>
                        {Icon && <Icon className="size-9" />}
                        <strong>{numberLabel(entry.temperature)}°</strong>
                        {entry.rain > 0 && (
                            <span className="text-[0.65rem] text-sky-800 dark:text-sky-200">
                                {numberLabel(entry.rain)} mm
                            </span>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
