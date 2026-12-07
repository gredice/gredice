'use client';

import { cx } from '@gredice/ui/utils';
import dynamic from 'next/dynamic';
import { useWeatherNow } from '../../../hooks/useWeatherNow';
import { TimeOfDayDetails } from '../TimeOfDayDetails';
import { WeatherForecastDetails } from './WeatherForecastDetails';
import { WeatherDataSources, WeatherNowDetails } from './WeatherNowDetails';
import { WeatherSuncokretButton } from './WeatherSuncokretButton';
import {
    type WeatherPopoverView,
    WeatherViewToggle,
} from './WeatherViewToggle';

const WeatherHistoryPanel = dynamic(
    () =>
        import('./WeatherHistoryModal').then(
            (module) => module.WeatherHistoryPanel,
        ),
    {
        loading: () => (
            <p className="p-3 text-sm text-muted-foreground" role="status">
                Učitavanje vremenskog grafa…
            </p>
        ),
    },
);

function preloadWeatherHistoryPanel() {
    void import('./WeatherHistoryModal').catch(() => undefined);
}

/**
 * The one weather panel of the HUD. Its header tabs switch between the
 * weather now, the forecast and the graph in place; the time of day sits
 * under the header on every view.
 */
export function WeatherDetails({
    farmId,
    view,
    onViewChange,
}: {
    farmId?: number | null;
    view: WeatherPopoverView;
    onViewChange: (view: WeatherPopoverView) => void;
}) {
    const { data: weatherNow } = useWeatherNow(true, farmId);
    const hasCurrent = Boolean(weatherNow);
    // Without the weather now, the panel can only show the forecast.
    const shownView = view === 'current' && !hasCurrent ? 'forecast' : view;
    const isForecast = shownView === 'forecast';

    return (
        <div
            className={cx(
                'flex max-h-[min(calc(100vh-6rem),44rem)] min-h-0 flex-col overflow-hidden',
                shownView === 'graph'
                    ? 'w-[min(calc(100vw-2rem),44rem)]'
                    : 'w-[min(calc(100vw-2rem),26rem)]',
            )}
            data-weather-details="true"
            data-weather-view={shownView}
        >
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-2">
                <WeatherViewToggle
                    hasCurrent={hasCurrent}
                    value={shownView}
                    onValueChange={onViewChange}
                    onGraphIntent={preloadWeatherHistoryPanel}
                />
                <WeatherSuncokretButton
                    label={
                        isForecast
                            ? 'Pitaj Suncokreta o vremenskoj prognozi'
                            : 'Pitaj Suncokreta o trenutnom vremenu'
                    }
                    view={isForecast ? 'forecast' : 'current'}
                />
            </div>
            <TimeOfDayDetails compact className="shrink-0" />
            <div
                className="min-h-0 overflow-y-auto overscroll-contain"
                data-weather-details-scroll="true"
            >
                {shownView === 'graph' && (
                    <WeatherHistoryPanel className="p-3" />
                )}
                {shownView === 'forecast' && <WeatherForecastDetails />}
                {shownView === 'current' && (
                    <WeatherNowDetails farmId={farmId} />
                )}
            </div>
            <WeatherDataSources
                showMeteoAlarm={
                    shownView === 'current' &&
                    (weatherNow?.alerts?.length ?? 0) > 0
                }
                showSignalco={shownView === 'current'}
            />
        </div>
    );
}
