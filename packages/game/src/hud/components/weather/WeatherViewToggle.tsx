'use client';

import { Graph } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { gameChipTabClassName } from '../../../shared-ui/game-pieces/GamePieces';

/** The views of the weather panel: the weather now, the days ahead, the graph. */
export type WeatherPopoverView = 'current' | 'forecast' | 'graph';

/** A set of filter chips with a hidden legend naming the choice. */
export function WeatherChipGroup({
    children,
    legend,
}: {
    children: ReactNode;
    legend: string;
}) {
    return (
        <fieldset className="m-0 flex min-w-0 shrink-0 items-center gap-1 border-0 p-0">
            <legend className="sr-only">{legend}</legend>
            {children}
        </fieldset>
    );
}

/**
 * The tabs heading the weather panel. They switch its view in place, so
 * the weather now and the forecast share one panel. "Sada" is left out
 * while there is only a forecast.
 */
export function WeatherViewToggle({
    hasCurrent = true,
    value,
    onValueChange,
    onGraphIntent,
}: {
    hasCurrent?: boolean;
    value: WeatherPopoverView;
    onValueChange: (value: WeatherPopoverView) => void;
    onGraphIntent?: () => void;
}) {
    return (
        <WeatherChipGroup legend="Prikaz vremena">
            {hasCurrent && (
                <button
                    type="button"
                    aria-pressed={value === 'current'}
                    className={gameChipTabClassName}
                    onClick={() => onValueChange('current')}
                >
                    Sada
                </button>
            )}
            <button
                type="button"
                aria-pressed={value === 'forecast'}
                className={gameChipTabClassName}
                onClick={() => onValueChange('forecast')}
            >
                Prognoza
            </button>
            <button
                type="button"
                aria-label="Graf"
                aria-pressed={value === 'graph'}
                title="Graf"
                className={cx(gameChipTabClassName, 'justify-center')}
                onClick={() => onValueChange('graph')}
                onFocus={onGraphIntent}
                onPointerEnter={onGraphIntent}
            >
                <Graph className="size-4" />
            </button>
        </WeatherChipGroup>
    );
}
