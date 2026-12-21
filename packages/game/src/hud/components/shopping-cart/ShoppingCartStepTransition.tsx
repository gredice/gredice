import { cx } from '@gredice/ui/utils';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
    gameSwapClassName,
    gameSwapFrameClassName,
    useStepFrameHeight,
} from '../../../shared-ui/game-motion';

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
            className={shouldAnimate ? gameSwapClassName : undefined}
            data-shopping-cart-step={step}
            data-motion-direction={resolvedDirection}
            ref={contentRef}
            tabIndex={step === 'harvest' ? -1 : undefined}
        >
            {children}
        </section>
    );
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
            className={cx(
                gameSwapFrameClassName,
                // Leave room for the cart scroller's gutter and focus rings.
                '[overflow-clip-margin:0.75rem]',
                frame.className,
            )}
            data-shopping-cart-step-frame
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
