'use client';

import { Graph, Sun } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { gameChipTabClassName } from '../../../shared-ui/game-pieces/GamePieces';

export type WeatherPopoverView = 'weather' | 'graph';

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

export function WeatherViewToggle({
    value,
    onValueChange,
}: {
    value: WeatherPopoverView;
    onValueChange: (value: WeatherPopoverView) => void;
}) {
    return (
        <WeatherChipGroup legend="Prikaz vremena">
            <button
                type="button"
                aria-label="Vrijeme"
                aria-pressed={value === 'weather'}
                title="Vrijeme"
                className={cx(gameChipTabClassName, 'justify-center')}
                onClick={() => onValueChange('weather')}
            >
                <Sun className="size-4" />
            </button>
            <button
                type="button"
                aria-label="Graf"
                aria-pressed={value === 'graph'}
                title="Graf"
                className={cx(gameChipTabClassName, 'justify-center')}
                onClick={() => onValueChange('graph')}
            >
                <Graph className="size-4" />
            </button>
        </WeatherChipGroup>
    );
}
