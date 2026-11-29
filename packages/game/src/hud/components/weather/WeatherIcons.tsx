import type { FC, SVGProps } from 'react';
import { WeatherIcon } from './icons/WeatherIcon';
import { weatherDefinitions } from './icons/weatherDefinitions';

export const weatherIcons: Record<
    number,
    { day: FC<SVGProps<SVGSVGElement>>; night: FC<SVGProps<SVGSVGElement>> }
> = Object.fromEntries(
    Object.entries(weatherDefinitions).map(([code, definition]) => [
        code,
        {
            day: (props: SVGProps<SVGSVGElement>) => (
                <WeatherIcon definition={definition} period="day" {...props} />
            ),
            night: (props: SVGProps<SVGSVGElement>) => (
                <WeatherIcon
                    definition={definition}
                    period="night"
                    {...props}
                />
            ),
        },
    ]),
);

/** Croatian condition names by provider symbol, e.g. "Vedro". */
export const weatherConditionLabels: Record<number, string | undefined> =
    Object.fromEntries(
        Object.entries(weatherDefinitions).map(([code, definition]) => [
            code,
            definition.label,
        ]),
    );

export type WeatherIconType = keyof typeof weatherIcons;
