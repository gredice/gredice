import { cx } from '@gredice/ui/utils';
import {
    Children,
    type CSSProperties,
    isValidElement,
    type MouseEvent as ReactMouseEvent,
    type ReactNode,
    type PointerEvent as ReactPointerEvent,
    useEffect,
    useRef,
    useState,
} from 'react';

const iconSize = 32;
const iconSpread = 24;
const stackOffsetXStep = 4;
const stackOffsetYStep = 1;

export function RaisedBedFieldIconStack({ children }: { children: ReactNode }) {
    const [isTouchExpanded, setIsTouchExpanded] = useState(false);
    const stackRef = useRef<HTMLFieldSetElement>(null);
    const swallowNextClickRef = useRef(false);
    const swallowClickTimeoutRef = useRef<number | null>(null);
    const items = Children.toArray(children).filter(Boolean);

    useEffect(() => {
        if (!isTouchExpanded) {
            return;
        }

        function handleDocumentPointerDown(event: PointerEvent) {
            if (event.pointerType !== 'touch') {
                return;
            }

            const target = event.target;
            if (target instanceof Node && stackRef.current?.contains(target)) {
                return;
            }

            setIsTouchExpanded(false);
        }

        document.addEventListener(
            'pointerdown',
            handleDocumentPointerDown,
            true,
        );
        return () => {
            document.removeEventListener(
                'pointerdown',
                handleDocumentPointerDown,
                true,
            );
        };
    }, [isTouchExpanded]);

    useEffect(() => {
        return () => {
            if (swallowClickTimeoutRef.current) {
                window.clearTimeout(swallowClickTimeoutRef.current);
            }
        };
    }, []);

    function clearSwallowedClick() {
        swallowNextClickRef.current = false;
        if (swallowClickTimeoutRef.current) {
            window.clearTimeout(swallowClickTimeoutRef.current);
            swallowClickTimeoutRef.current = null;
        }
    }

    // React's event delegation walks the component tree, so capture-phase
    // handlers on the fieldset also fire for React children rendered through
    // a portal. Treating overlay events as taps inside the stack would expand
    // it again and stop the dismissal event. Guard every capture-phase handler
    // with a DOM `contains` check.
    function isEventInsideStack(
        event:
            | ReactPointerEvent<HTMLFieldSetElement>
            | ReactMouseEvent<HTMLFieldSetElement>,
    ) {
        const target = event.target;
        return (
            target instanceof Node &&
            stackRef.current !== null &&
            stackRef.current.contains(target)
        );
    }

    function handlePointerDownCapture(
        event: ReactPointerEvent<HTMLFieldSetElement>,
    ) {
        if (
            items.length < 2 ||
            event.pointerType !== 'touch' ||
            isTouchExpanded ||
            !isEventInsideStack(event)
        ) {
            return;
        }

        setIsTouchExpanded(true);
        swallowNextClickRef.current = true;
        if (swallowClickTimeoutRef.current) {
            window.clearTimeout(swallowClickTimeoutRef.current);
        }
        swallowClickTimeoutRef.current = window.setTimeout(
            clearSwallowedClick,
            700,
        );
        event.stopPropagation();
    }

    function handleClickCapture(event: ReactMouseEvent<HTMLFieldSetElement>) {
        if (!isEventInsideStack(event)) {
            return;
        }

        if (swallowNextClickRef.current) {
            clearSwallowedClick();
            event.preventDefault();
            event.stopPropagation();
            return;
        }

        // A click that survived the swallow guard is activating a child icon
        // (typically opening a modal/drawer). Collapse the stack now so the
        // document-level pointerdown listener detaches before the child's
        // drawer starts handling swipe-to-dismiss and backdrop-tap gestures.
        if (isTouchExpanded) {
            setIsTouchExpanded(false);
        }
    }

    if (items.length === 0) {
        return null;
    }

    // The box only anchors the medallions to the field's corner. It and the
    // medallion wrappers never take the pointer: only the medallion buttons
    // do, so the empty space around them, collapsed or spread out, passes
    // clicks and hovers through to the field tile and its neighbours. Spread
    // medallions overlap a little, so moving along them never leaves the
    // stack's hover.
    const collapsedWidth = iconSize + (items.length - 1) * stackOffsetXStep;
    const collapsedHeight = iconSize + (items.length - 1) * stackOffsetYStep;

    return (
        <fieldset
            ref={stackRef}
            aria-label="Pokazatelji polja"
            className="group pointer-events-none absolute -right-1.5 -top-1.5 z-30 m-0 min-w-0 border-0 p-0"
            data-field-icon-stack
            data-touch-expanded={isTouchExpanded ? 'true' : 'false'}
            onClickCapture={handleClickCapture}
            onPointerDownCapture={handlePointerDownCapture}
            style={{
                height: `${collapsedHeight}px`,
                width: `${collapsedWidth}px`,
            }}
        >
            {items.map((item, index) => {
                const spreadIndex = items.length - index - 1;
                const stackOffsetX = spreadIndex * stackOffsetXStep;
                const stackOffsetY = spreadIndex * stackOffsetYStep;
                const spreadOffset = spreadIndex * iconSpread;

                return (
                    <div
                        key={
                            isValidElement(item)
                                ? (item.key ?? String(item))
                                : String(item)
                        }
                        // Tailwind moves and scales with the `translate` and
                        // `scale` properties, so those are what ease. Under
                        // reduced motion the stack still spreads, at once.
                        className={cx(
                            'absolute origin-top-right transition-[filter,translate,scale] duration-160 ease-out motion-reduce:transition-none',
                            '[&_button]:pointer-events-auto',
                            'group-hover:translate-x-[calc(var(--field-icon-spread)*-1)]',
                            'motion-safe:group-hover:scale-108 group-hover:drop-shadow-lg',
                            'group-focus-within:translate-x-[calc(var(--field-icon-spread)*-1)]',
                            'motion-safe:group-focus-within:scale-108 group-focus-within:drop-shadow-lg',
                            isTouchExpanded &&
                                'translate-x-[calc(var(--field-icon-spread)*-1)] motion-safe:scale-108 drop-shadow-lg',
                        )}
                        style={
                            {
                                '--field-icon-spread': `${spreadOffset}px`,
                                right: `${stackOffsetX}px`,
                                top: `${stackOffsetY}px`,
                                zIndex: index + 1,
                            } as CSSProperties
                        }
                    >
                        {item}
                    </div>
                );
            })}
        </fieldset>
    );
}
