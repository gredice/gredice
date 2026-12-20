import { cx } from '@gredice/ui/utils';
import type React from 'react';
import { createPortal } from 'react-dom';
import {
    AnimateFlyToFlight,
    type AnimateFlyToFlightOptions,
} from './AnimateFlyToFlight';
import type { FlyToFlight } from './useAnimateFlyTo';

export type AnimateFlyToItemProps = {
    children: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    ref?: React.Ref<HTMLDivElement>;
    flights?: FlyToFlight[];
    flightOptions?: AnimateFlyToFlightOptions;
    onLanded?: (id: number) => void;
};

const defaultFlightOptions: AnimateFlyToFlightOptions = {
    duration: 800,
    bounceScale: 1.3,
    shrinkScale: 0.3,
};

function ignoreLanding() {}

export const AnimateFlyToItem: React.FC<AnimateFlyToItemProps> = ({
    children,
    className,
    style,
    ref,
    flights = [],
    flightOptions = defaultFlightOptions,
    onLanded = ignoreLanding,
    ...props
}) => {
    return (
        <>
            {/* Original element */}
            <div
                ref={ref}
                className={cx('inline-block', className)}
                style={style}
                {...props}
            >
                {children}
            </div>

            {/* Copies in flight, above everything in document.body */}
            {typeof document !== 'undefined' && flights.length > 0
                ? createPortal(
                      flights.map((flight) => (
                          <AnimateFlyToFlight
                              className={className}
                              flight={flight}
                              key={flight.id}
                              onLanded={onLanded}
                              options={flightOptions}
                          >
                              {children}
                          </AnimateFlyToFlight>
                      )),
                      document.body,
                  )
                : null}
        </>
    );
};
