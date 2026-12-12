import { weatherIcons } from '@gredice/game/weather-icons';
import { Down } from '@gredice/ui/icons';
import { useState } from 'react';
import { ForecastHours } from './ForecastHours';
import { type ForecastDay, numberLabel, windLabel } from './weatherData';

export function FarmForecast({
    days,
    today,
    hour,
}: {
    days: ForecastDay[];
    today: string;
    hour: number;
}) {
    const [expanded, setExpanded] = useState(false);
    const available = days.filter((day) => day.date >= today);
    const upcoming = available
        .flatMap((day) =>
            day.entries.filter(
                (entry) => day.date > today || entry.time > hour,
            ),
        )
        .slice(0, 6);
    if (!available.length)
        return (
            <p role="status" className="text-sm text-muted-foreground">
                Prognoza nije dostupna.
            </p>
        );
    return (
        <>
            {upcoming.length > 0 && (
                <section className="space-y-2">
                    <h3 className="farm-section-title">Sljedeći sati</h3>
                    <ForecastHours entries={upcoming} />
                </section>
            )}
            <section>
                <div className="flex min-h-11 items-center justify-between">
                    <h3 className="farm-section-title">Prognoza</h3>
                    {available.length > 3 && (
                        <button
                            type="button"
                            className="flex min-h-11 items-center gap-1 text-xs font-semibold text-primary"
                            aria-expanded={expanded}
                            onClick={() => setExpanded(!expanded)}
                        >
                            {expanded ? '3 dana' : 'Svi dani'}
                            <Down
                                className={
                                    expanded ? 'size-4 rotate-180' : 'size-4'
                                }
                                aria-hidden
                            />
                        </button>
                    )}
                </div>
                <div className="farm-list">
                    {(expanded ? available : available.slice(0, 3)).map(
                        (day) => {
                            const Icon = weatherIcons[day.symbol]?.day;
                            const name =
                                day.date === today
                                    ? 'Danas'
                                    : new Date(
                                          `${day.date}T12:00:00Z`,
                                      ).toLocaleDateString('hr-HR', {
                                          weekday: 'long',
                                          timeZone: 'Europe/Zagreb',
                                      });
                            return (
                                <details key={day.date} className="group">
                                    <summary className="flex min-h-16 cursor-pointer list-none items-center gap-2 p-2.5 text-sm tabular-nums hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                                        {Icon && (
                                            <Icon className="size-11 shrink-0 max-[359px]:size-8" />
                                        )}
                                        <span className="min-w-0 flex-1">
                                            <time
                                                dateTime={day.date}
                                                className="block font-semibold first-letter:uppercase"
                                            >
                                                {name}
                                            </time>
                                            <span className="text-[0.6875rem] text-muted-foreground">
                                                {day.rain > 0
                                                    ? numberLabel(day.rain) +
                                                      ' mm'
                                                    : 'Bez oborina'}{' '}
                                                ·{' '}
                                                {day.windStrength
                                                    ? `${windLabel(
                                                          day.windStrength,
                                                      ).toLocaleLowerCase(
                                                          'hr',
                                                      )} vjetar`
                                                    : 'bez vjetra'}
                                            </span>
                                        </span>
                                        <strong>
                                            {numberLabel(day.maxTemp)}°
                                        </strong>
                                        <span className="text-muted-foreground">
                                            {numberLabel(day.minTemp)}°
                                        </span>
                                        <Down
                                            className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                                            aria-hidden
                                        />
                                    </summary>
                                    <div className="px-2 pb-2">
                                        <ForecastHours entries={day.entries} />
                                    </div>
                                </details>
                            );
                        },
                    )}
                </div>
            </section>
        </>
    );
}
