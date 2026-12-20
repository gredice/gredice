import {
    type AnimationEvent,
    type CSSProperties,
    type ReactNode,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';
import { readReducedMotion } from '../../../hooks/usePrefersReducedMotion';
import styles from './ShoppingCartStepTransition.module.css';

interface ShoppingCartStepTransitionProps {
    children: ReactNode;
    direction?: 'forward' | 'backward';
    step: 'cart' | 'delivery' | 'harvest';
}

interface ShoppingCartStepContentProps extends ShoppingCartStepTransitionProps {
    animate: boolean;
}

function ShoppingCartStepContent({
    animate,
    children,
    direction,
    step,
}: ShoppingCartStepContentProps) {
    const [shouldAnimate] = useState(animate);
    const contentRef = useRef<HTMLElement>(null);
    const resolvedDirection =
        direction ?? (step === 'cart' ? 'backward' : 'forward');
    const accessibleStepLabel =
        step === 'cart'
            ? 'Košarica'
            : step === 'delivery'
              ? 'Dostava'
              : 'Branje';

    useEffect(() => {
        if (step === 'harvest') {
            contentRef.current?.focus();
        }
    }, [step]);

    return (
        <section
            aria-label={accessibleStepLabel}
            className={shouldAnimate ? styles.step : undefined}
            data-shopping-cart-step={step}
            data-step-direction={resolvedDirection}
            ref={contentRef}
            tabIndex={step === 'harvest' ? -1 : undefined}
        >
            {children}
        </section>
    );
}

/**
 * The checkout dialog takes the next step's height smoothly instead of
 * jumping to it: the frame remembers its last height and, when the step
 * changes, eases from it to the new step's own height (CSS, `height` to
 * `auto`; browsers that cannot interpolate `auto` simply snap).
 */
function useStepFrameHeight(step: ShoppingCartStepTransitionProps['step']) {
    const frameRef = useRef<HTMLDivElement>(null);
    const lastHeight = useRef<number | null>(null);
    const lastStep = useRef(step);
    const [fromHeight, setFromHeight] = useState<number | null>(null);

    useEffect(() => {
        const frame = frameRef.current;
        if (!frame || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => {
            const height = entry?.borderBoxSize[0]?.blockSize;
            if (typeof height === 'number') lastHeight.current = height;
        });
        observer.observe(frame);
        return () => observer.disconnect();
    }, []);

    useLayoutEffect(() => {
        if (lastStep.current === step) return;
        lastStep.current = step;
        if (
            readReducedMotion() ||
            typeof CSS === 'undefined' ||
            !CSS.supports('interpolate-size', 'allow-keywords')
        ) {
            return;
        }
        setFromHeight(lastHeight.current);
    }, [step]);

    const style:
        | (CSSProperties & { '--step-from-height': string })
        | undefined =
        fromHeight === null
            ? undefined
            : { '--step-from-height': `${fromHeight}px` };

    return {
        className: fromHeight === null ? undefined : styles.frameResizing,
        onAnimationEnd: (event: AnimationEvent<HTMLDivElement>) => {
            if (event.target === event.currentTarget) setFromHeight(null);
        },
        ref: frameRef,
        style,
    };
}

export function ShoppingCartStepTransition({
    children,
    direction,
    step,
}: ShoppingCartStepTransitionProps) {
    const [hasMounted, setHasMounted] = useState(false);
    const frame = useStepFrameHeight(step);

    useEffect(() => {
        setHasMounted(true);
    }, []);

    return (
        <div
            className={frame.className}
            data-shopping-cart-step-frame
            onAnimationEnd={frame.onAnimationEnd}
            ref={frame.ref}
            style={frame.style}
        >
            <ShoppingCartStepContent
                animate={hasMounted}
                direction={direction}
                key={step}
                step={step}
            >
                {children}
            </ShoppingCartStepContent>
        </div>
    );
}
