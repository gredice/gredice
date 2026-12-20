import { cx } from '@gredice/ui/utils';
import { animated, easings, to, useSpring } from '@react-spring/web';
import { type ReactNode, useEffect } from 'react';
import type { FlyToFlight } from './useAnimateFlyTo';

export type AnimateFlyToFlightOptions = {
    duration: number;
    bounceScale: number;
    shrinkScale: number;
};

/**
 * One copy in flight: it lifts and swells where it was, arcs to the
 * target (fast up, easing sideways, so the path curves), and sinks into
 * it. Each leg eases; the curve comes from the axes easing differently.
 */
export function AnimateFlyToFlight({
    children,
    className,
    flight,
    onLanded,
    options,
}: {
    children: ReactNode;
    className?: string;
    flight: FlyToFlight;
    onLanded: (id: number) => void;
    options: AnimateFlyToFlightOptions;
}) {
    const { from, getTarget, id } = flight;
    const { bounceScale, duration, shrinkScale } = options;
    const [spring, api] = useSpring(() => ({
        from: { x: from.x, y: from.y, scale: 1, opacity: 1 },
    }));

    useEffect(() => {
        let cancelled = false;
        // `start` answers with one promise per spring, so they are awaited
        // together; awaiting the list itself would not wait at all.
        const runLeg = (leg: Parameters<typeof api.start>[0]) =>
            Promise.all(api.start(leg));
        const travel = async () => {
            await runLeg({
                to: { y: from.y - 10, scale: bounceScale },
                config: {
                    duration: duration * 0.2,
                    easing: easings.easeOutBack,
                },
            });
            if (cancelled) return;
            const target = getTarget();
            await runLeg({
                to: {
                    x: target.x - from.width / 2,
                    y: target.y - from.height / 2,
                    scale: 1,
                },
                config: (key) => ({
                    duration: duration * 0.65,
                    easing:
                        key === 'y'
                            ? easings.easeOutQuad
                            : easings.easeInOutCubic,
                }),
            });
            if (cancelled) return;
            await runLeg({
                to: { scale: shrinkScale, opacity: 0 },
                config: {
                    duration: Math.max(duration * 0.15, 90),
                    easing: easings.easeInCubic,
                },
            });
            if (cancelled) return;
            onLanded(id);
        };
        void travel();
        return () => {
            cancelled = true;
            api.stop();
        };
    }, [
        api,
        bounceScale,
        duration,
        from,
        getTarget,
        id,
        onLanded,
        shrinkScale,
    ]);

    return (
        <animated.div
            aria-hidden
            className={cx(
                'pointer-events-none fixed left-0 top-0 inline-block',
                className,
            )}
            style={{
                willChange: 'transform, opacity',
                transform: to(
                    [spring.x, spring.y, spring.scale],
                    (x, y, scale) =>
                        `translate(${x}px, ${y}px) scale(${scale})`,
                ),
                opacity: spring.opacity,
                zIndex: 1000,
            }}
        >
            {children}
        </animated.div>
    );
}
