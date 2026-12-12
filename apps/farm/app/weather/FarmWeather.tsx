'use client';

import {
    weatherConditionLabels,
    weatherIcons,
} from '@gredice/game/weather-icons';
import {
    ArrowLeft,
    Cloud,
    Droplet,
    Navigate,
    Reset,
    Snowflake,
    Wind,
} from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FarmTodayFarmInput } from '../farmTodayModel';
import { getFarmScheduleDateKey } from '../schedule/scheduleShared';
import { FarmForecast } from './FarmForecast';
import {
    fetchWeatherForecast,
    fetchWeatherNow,
    night,
    numberLabel,
    weatherTime,
    windLabel,
} from './weatherData';

const refreshInterval = 5 * 60 * 1000;

export function FarmWeather({ farms }: { farms: FarmTodayFarmInput[] }) {
    const [open, setOpen] = useState(false);
    const [selection, setSelection] = useState<number>();
    const farm = farms.find((item) => item.id === selection) ?? farms[0];
    const current = useQuery({
        queryKey: ['farm', 'weather', farm?.id],
        queryFn: ({ signal }) => fetchWeatherNow(farm.id, signal),
        enabled: Boolean(farm),
        retry: false,
        staleTime: refreshInterval,
        refetchInterval: refreshInterval,
    });
    const forecast = useQuery({
        queryKey: ['farm', 'forecast'],
        queryFn: ({ signal }) => fetchWeatherForecast(signal),
        enabled: open,
        refetchInterval: open ? refreshInterval : false,
        retry: false,
        staleTime: refreshInterval,
    });
    if (!farm) return null;
    const data = current.data;
    const temperature = data?.measuredTemperature ?? data?.temperature;
    const symbol = data?.symbol;
    const updated = new Date(current.dataUpdatedAt || forecast.dataUpdatedAt);
    const forecastTime = new Date(
        Math.max(current.dataUpdatedAt, forecast.dataUpdatedAt),
    );
    const hour = Number(weatherTime.format(updated).split(':')[0]);
    const Icon =
        (symbol != null
            ? weatherIcons[symbol]?.[night(hour) ? 'night' : 'day']
            : null) ?? Cloud;
    const stale = data?.isStale || current.isError || current.isPaused;
    const caption =
        temperature != null ? `${numberLabel(temperature)} °C` : 'Vrijeme';
    const stats = data
        ? [
              {
                  icon: Droplet,
                  title: 'Padaline',
                  value: `${numberLabel(data.rain)} mm`,
              },
              {
                  icon: Snowflake,
                  title: 'Snijeg',
                  value: `${numberLabel(data.snowAccumulation)} cm`,
              },
              { icon: Wind, title: 'Vjetar', value: windLabel(data.windSpeed) },
          ]
        : [];
    return (
        <Modal
            title="Vrijeme"
            hideClose
            open={open}
            onOpenChange={setOpen}
            className="bg-background md:max-w-lg md:rounded-2xl"
            trigger={
                <button
                    type="button"
                    aria-label={`Vrijeme – ${farm.name}${temperature != null ? `, ${caption}` : ''}${stale ? ', zadnji dostupni podaci' : ''}`}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-2xl border bg-card py-0.5 pl-1 pr-2 text-[0.875rem] font-bold hover:bg-muted"
                >
                    <Icon aria-hidden className="size-10 max-[359px]:size-8" />
                    {caption}
                    <Navigate
                        aria-hidden
                        className="size-3.5 text-muted-foreground"
                    />
                </button>
            }
        >
            <div className="min-w-0 space-y-4">
                <div className="flex items-center gap-2">
                    <button
                        className="farm-icon-action -ml-2"
                        aria-label="Natrag"
                        type="button"
                        onClick={() => setOpen(false)}
                    >
                        <ArrowLeft aria-hidden className="size-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <h2 className="farm-dialog-title">Vrijeme</h2>
                        <p className="text-xs text-muted-foreground">
                            Bjelovar
                            {updated.getTime() > 0 && (
                                <>
                                    {' '}
                                    ·{' '}
                                    {updated.toLocaleDateString('hr-HR', {
                                        day: 'numeric',
                                        month: 'long',
                                        timeZone: 'Europe/Zagreb',
                                    })}
                                </>
                            )}
                        </p>
                    </div>
                    <button
                        className="farm-icon-action"
                        aria-label="Osvježi vrijeme"
                        type="button"
                        disabled={current.isFetching || forecast.isFetching}
                        onClick={() => {
                            void current.refetch();
                            void forecast.refetch();
                        }}
                    >
                        <Reset aria-hidden className="size-5" />
                    </button>
                </div>
                {farms.length > 1 && (
                    <select
                        aria-label="Farma"
                        value={farm.id}
                        onChange={(event) =>
                            setSelection(Number(event.target.value))
                        }
                        className="farm-field"
                    >
                        {farms.map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.name}
                            </option>
                        ))}
                    </select>
                )}
                {temperature != null ? (
                    <div className="rounded-2xl border border-sky-900/10 bg-linear-to-br from-sky-100 to-stone-100 p-3 text-sky-950 dark:border-sky-300/15 dark:from-sky-950 dark:to-slate-900 dark:text-sky-50">
                        <div className="flex min-h-32 items-center justify-between gap-1 px-2">
                            <div className="min-w-0">
                                <p className="text-[0.6875rem] font-bold uppercase tracking-widest">
                                    {stale ? 'Zadnji podaci' : 'Sada'}
                                </p>
                                <p className="text-4xl font-bold tracking-tight max-[359px]:text-3xl">
                                    {caption}
                                </p>
                                {symbol != null && (
                                    <p className="text-sm font-semibold">
                                        {weatherConditionLabels[symbol]}
                                    </p>
                                )}
                            </div>
                            <Icon
                                aria-hidden
                                className="size-28 shrink-0 max-[359px]:size-20"
                            />
                        </div>
                        <dl className="mt-3 grid grid-cols-3 gap-1.5">
                            {stats.map(({ icon: StatIcon, title, value }) => (
                                <div
                                    key={title}
                                    className="flex flex-col items-center gap-1 rounded-xl bg-white/75 py-2 text-center dark:bg-white/10"
                                >
                                    <dt className="text-xs">
                                        <StatIcon
                                            className="mx-auto mb-1 size-4"
                                            aria-hidden
                                        />
                                        {title}
                                    </dt>
                                    <dd className="text-sm font-bold">
                                        {value}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                ) : (
                    <p className="farm-empty" role="status">
                        {current.isFetching
                            ? 'Učitavanje vremena…'
                            : 'Trenutačno vrijeme nije dostupno.'}
                    </p>
                )}
                {forecast.data ? (
                    <FarmForecast
                        days={forecast.data}
                        hour={Number(
                            weatherTime.format(forecastTime).split(':')[0],
                        )}
                        today={getFarmScheduleDateKey(forecastTime)}
                    />
                ) : (
                    <p className="text-sm" role="status">
                        {forecast.isFetching
                            ? 'Učitavanje prognoze…'
                            : 'Prognoza nije dostupna.'}
                    </p>
                )}
                {current.isRefetchError || forecast.isRefetchError ? (
                    <p
                        className="text-xs text-amber-900 dark:text-amber-200"
                        role="status"
                    >
                        Osvježavanje nije uspjelo.
                    </p>
                ) : null}
                {temperature != null && (
                    <div className="flex justify-between gap-2 text-[0.6875rem] text-muted-foreground">
                        <span>
                            {data?.measuredTemperature != null
                                ? 'Mjerenje na farmi'
                                : 'DHMZ · Prema prognozi'}
                        </span>
                        <span>
                            {stale ? 'Snimka' : 'Ažurirano'} u{' '}
                            {weatherTime.format(updated)}
                        </span>
                    </div>
                )}
            </div>
        </Modal>
    );
}
