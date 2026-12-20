import { useCallback, useRef, useState } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { type FlyToTarget, reportFlyToLanding } from './flyToLanding';

export type AnimationOptions = {
    duration?: number;
    bounceScale?: number;
    shrinkScale?: number;
};

export type FlyToPoint = { x: number; y: number };

export type FlyToFlight = {
    id: number;
    /** The flying copy's box when it took off, in viewport pixels. */
    from: { x: number; y: number; width: number; height: number };
    getTarget: () => FlyToPoint;
};

let nextFlightId = 0;

/**
 * Flies a copy of the wrapped element into a HUD target and reports the
 * landing, so the target can react. `getTarget` returns the target's
 * centre in viewport pixels; it is read when the flight starts and again
 * when it leaves its lift, so a target that is still arriving is met.
 * Under reduced motion nothing flies and the landing is reported at once.
 */
export function useAnimateFlyTo(
    target: FlyToTarget,
    getTarget: () => FlyToPoint,
    options: AnimationOptions = {},
) {
    const { duration = 800, bounceScale = 1.3, shrinkScale = 0.3 } = options;
    const [flights, setFlights] = useState<FlyToFlight[]>([]);
    const elementRef = useRef<HTMLDivElement | null>(null);

    const run = useCallback(() => {
        const element = elementRef.current;
        if (!element || readReducedMotion()) {
            reportFlyToLanding(target);
            return;
        }

        const rect = element.getBoundingClientRect();
        nextFlightId += 1;
        const flight: FlyToFlight = {
            id: nextFlightId,
            from: {
                x: rect.left,
                y: rect.top,
                width: rect.width,
                height: rect.height,
            },
            getTarget,
        };
        setFlights((current) => [...current, flight]);
    }, [getTarget, target]);

    const reset = useCallback(() => {
        setFlights([]);
    }, []);

    const handleLanded = useCallback(
        (id: number) => {
            setFlights((current) =>
                current.filter((flight) => flight.id !== id),
            );
            reportFlyToLanding(target);
        },
        [target],
    );

    return {
        run,
        reset,
        isAnimating: flights.length > 0,
        props: {
            ref: elementRef,
            flights,
            onLanded: handleLanded,
            flightOptions: { duration, bounceScale, shrinkScale },
        },
    };
}
