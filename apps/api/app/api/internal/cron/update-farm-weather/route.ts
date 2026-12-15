import {
    applyFarmSnow,
    getWeatherForecastFarms,
    insertWeatherHistory,
} from '@gredice/storage';
import type { NextRequest } from 'next/server';
import { notifyWeatherRiskAlerts } from '../../../../../lib/weather/alertNotifications';
import { getFarmWeatherForecastEntry } from '../../../../../lib/weather/farmWeatherForecast';
import { populateWeatherFromSymbol } from '../../../../../lib/weather/populateWeatherFromSymbol';

export const dynamic = 'force-dynamic';

/**
 * Calculate snow accumulation change based on weather conditions and temperature
 * @param currentSnow Current snow accumulation in cm
 * @param temperature Current temperature in °C
 * @param snowy Snow intensity (0-1)
 * @returns New snow accumulation in cm
 */
function calculateSnowChange(
    currentSnow: number,
    temperature: number,
    snowy: number,
): number {
    let snowChange = 0;

    // Add snow if it's snowing and temperature is below freezing
    if (snowy > 0 && temperature <= 0) {
        // Light snow (0.33): ~0.5 cm/hour
        // Medium snow (0.66): ~1 cm/hour
        // Heavy snow (1.0): ~2 cm/hour
        snowChange += snowy * 2;
    }

    // Melt snow based on temperature
    if (currentSnow > 0 && temperature > 0) {
        // Realistic snow melting rates:
        // 0-5°C: slow melting (~0.2 cm/hour)
        // 5-10°C: moderate melting (~0.5 cm/hour)
        // 10-15°C: faster melting (~1 cm/hour)
        // 15+°C: rapid melting (~2 cm/hour)
        if (temperature <= 5) {
            snowChange -= 0.2;
        } else if (temperature <= 10) {
            snowChange -= 0.5;
        } else if (temperature <= 15) {
            snowChange -= 1.0;
        } else {
            snowChange -= 2.0;
        }
    }

    const newSnow = Math.max(0, currentSnow + snowChange);
    return Math.round(newSnow * 10) / 10; // Round to 1 decimal place
}

async function updateSnow(now: Date, temperature: number, snowy: number) {
    const farms = await getWeatherForecastFarms();
    const changes = farms.flatMap((farm) => {
        const newSnow = calculateSnowChange(
            farm.snowAccumulation,
            temperature,
            snowy,
        );
        return newSnow === farm.snowAccumulation
            ? []
            : [
                  {
                      farmId: farm.id,
                      previousSnow: farm.snowAccumulation,
                      newSnow,
                  },
              ];
    });
    const updates = await applyFarmSnow(now, changes);
    if (updates.length) {
        // Warm the new revision at minute zero, after the write fence
        // closes. Never publish the pre-update array as a fresh result.
        await getWeatherForecastFarms({ warmOnly: true }).catch(() => {
            console.warn('Weather farm cache refresh unavailable');
        });
    }
    return updates;
}

export async function GET(request: NextRequest) {
    const authHeader = request.headers.get('authorization');
    const secret = process.env.CRON_SECRET?.trim();
    if (!secret || authHeader !== `Bearer ${secret}`) {
        return new Response('Unauthorized', {
            status: 401,
        });
    }

    const now = new Date();
    const weatherAlertNotifications = notifyWeatherRiskAlerts().catch(
        (error) => {
            console.warn('Failed to create weather alert notifications', {
                error,
            });
            return null;
        },
    );

    try {
        const { entry: closestEntry, source: forecastSource } =
            await getFarmWeatherForecastEntry(now);
        const weather = populateWeatherFromSymbol(closestEntry.symbol);
        const temperature = closestEntry.temperature;

        // The farm state and notifications must progress even during an
        // Azure outage. Return an error so this hour can be replayed.
        const [history, snow] = await Promise.allSettled([
            insertWeatherHistory(
                {
                    symbol: closestEntry.symbol,
                    temperature,
                    rain: closestEntry.rain,
                    windDirection: closestEntry.windDirection,
                    windSpeed: closestEntry.windStrength,
                    rainy: weather.rainy,
                    snowy: weather.snowy,
                    cloudy: weather.cloudy,
                    foggy: weather.foggy,
                    thundery: weather.thundery,
                },
                now,
            ),
            updateSnow(now, temperature, weather.snowy),
        ]);

        if (snow.status === 'rejected') throw snow.reason;
        if (history.status === 'rejected') throw history.reason;
        const updates = snow.value;

        return Response.json({
            success: true,
            updatedFarms: updates.length,
            updates,
            weatherAlertNotifications: await weatherAlertNotifications,
            forecastSource,
            weather: {
                temperature,
                snowy: weather.snowy,
            },
            timestamp: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Failed to update farm weather:', error);
        await weatherAlertNotifications;
        return Response.json(
            {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                timestamp: new Date().toISOString(),
            },
            { status: 500 },
        );
    }
}
