'use client';

import { DirectionProvider } from '@base-ui/react/direction-provider';
import { Slider as SliderPrimitive } from '@base-ui/react/slider';
import type {
    HTMLAttributes,
    ReactNode,
    PointerEvent as ReactPointerEvent,
    TouchEvent as ReactTouchEvent,
} from 'react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { UiDirection, UiOrientation } from '../lib/primitiveTypes';
import { cx } from '../utils';

export type SliderProps = Omit<
    HTMLAttributes<HTMLDivElement>,
    'defaultValue' | 'onChange'
> & {
    defaultValue?: number[];
    dir?: UiDirection;
    disabled?: boolean;
    form?: string;
    inverted?: boolean;
    label?: ReactNode;
    max?: number;
    min?: number;
    minStepsBetweenThumbs?: number;
    name?: string;
    onValueChange?(value: number[]): void;
    onValueCommit?(value: number[]): void;
    orientation?: UiOrientation;
    rangeClassName?: string;
    step?: number;
    thumbClassName?: string;
    trackClassName?: string;
    value?: number[];
};

function invertValues(values: number[] | undefined, min: number, max: number) {
    if (!values) {
        return undefined;
    }

    return values.map((value) => min + max - value).reverse();
}

/**
 * Keeps a drag with the pointer that started it. Base UI's pointer drag
 * follows every pointer on the page, so another finger moved the thumb and
 * ended the drag when it lifted. A finger drags through Base UI's touch drag
 * instead, which keeps to the touch that started it, and a held slider
 * ignores presses from other pointers until it is released. While a
 * pointer holds the slider, the control has `data-pressed`, because Base UI
 * marks a finger's drag `data-dragging` only after a few moves.
 */
type HeldPointer = {
    pointerId: number;
    pointerType: string;
    /** The touch of a finger's hold, known from its touchstart. */
    touchId?: number;
};

function useHeldPointerDrag(disabled: boolean | undefined) {
    const heldRef = useRef<HeldPointer | null>(null);
    const controlRef = useRef<HTMLDivElement>(null);
    const [pressed, setPressed] = useState(false);

    useEffect(() => {
        const control = controlRef.current;
        if (!control) {
            return;
        }

        // Chromium holds back a finger's moves within its touch slop (about
        // 15 px) unless the touchstart is cancelled, and Base UI's touchstart
        // listener is passive. Other fingers never get here while one holds.
        function claimHeldTouch(event: TouchEvent) {
            if (heldRef.current?.pointerType === 'touch' && event.cancelable) {
                event.preventDefault();
            }
        }
        control.addEventListener('touchstart', claimHeldTouch, {
            passive: false,
        });
        return () => control.removeEventListener('touchstart', claimHeldTouch);
    }, []);

    return {
        // A phone sheet (Base UI Drawer) stops the document touchmoves it
        // may swipe on before a finger drag hears them, so a slider is never
        // a place to swipe the sheet from. Any value but the cross axis 'x'
        // ignores the swipe outright.
        'data-base-ui-swipe-ignore': '',
        'data-pressed': pressed ? '' : undefined,
        ref: controlRef,
        onPointerDownCapture(event: ReactPointerEvent<HTMLDivElement>) {
            const held = heldRef.current;
            if (held && held.pointerId !== event.pointerId) {
                event.stopPropagation();
                return;
            }

            // Base UI drags only a primary press on an enabled slider.
            if (disabled || event.button !== 0) {
                return;
            }

            const { pointerId, pointerType } = event;
            const doc = event.currentTarget.ownerDocument;
            const hold: HeldPointer = { pointerId, pointerType };
            heldRef.current = hold;
            setPressed(true);
            function release() {
                if (heldRef.current === hold) {
                    heldRef.current = null;
                    setPressed(false);
                }
                doc.removeEventListener('pointerup', onPointerEnd, true);
                doc.removeEventListener('pointercancel', onPointerEnd, true);
                doc.removeEventListener('pointermove', onPointerMove, true);
                doc.removeEventListener('touchend', onTouchEnd, true);
                doc.removeEventListener('touchcancel', onTouchEnd, true);
            }
            function onPointerEnd(endEvent: PointerEvent) {
                if (endEvent.pointerId === pointerId) {
                    release();
                }
            }
            // Base UI also ends its drag when the page never saw the
            // pointerup: on a move with no button held, or on the touchend
            // of the finger that drags. The hold ends with it.
            function onPointerMove(moveEvent: PointerEvent) {
                if (
                    moveEvent.pointerId === pointerId &&
                    moveEvent.buttons === 0
                ) {
                    release();
                }
            }
            function onTouchEnd(touchEvent: TouchEvent) {
                const touches = Array.from(touchEvent.changedTouches);
                if (
                    touches.some((touch) => touch.identifier === hold.touchId)
                ) {
                    release();
                }
            }
            doc.addEventListener('pointerup', onPointerEnd, true);
            doc.addEventListener('pointercancel', onPointerEnd, true);
            doc.addEventListener('pointermove', onPointerMove, true);
            doc.addEventListener('touchend', onTouchEnd, true);
            doc.addEventListener('touchcancel', onTouchEnd, true);
        },
        onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
            // Base UI skips its pointer drag for a press with its default
            // prevented and starts its touch drag on the touchstart that
            // follows. Without touch events, fingers keep the pointer drag.
            if (event.pointerType === 'touch' && 'ontouchstart' in window) {
                event.preventDefault();
            }
        },
        onTouchStartCapture(event: ReactTouchEvent<HTMLDivElement>) {
            const held = heldRef.current;
            // A pen press can be followed by its own touchstart (Apple Pencil).
            if (!held || held.pointerType === 'pen') {
                return;
            }

            const touches = Array.from(event.changedTouches);
            if (held.pointerType === 'touch' && held.touchId === undefined) {
                held.touchId = touches[0]?.identifier;
                return;
            }

            if (!touches.some((touch) => touch.identifier === held.touchId)) {
                event.stopPropagation();
            }
        },
    };
}

export function Slider({
    className,
    defaultValue,
    dir,
    disabled,
    form,
    id,
    inverted = false,
    label,
    max = 100,
    min = 0,
    minStepsBetweenThumbs,
    name,
    onValueChange,
    onValueCommit,
    orientation = 'horizontal',
    rangeClassName,
    step,
    thumbClassName,
    trackClassName,
    value,
    ...rootAttributes
}: SliderProps) {
    const generatedId = useId();
    const sliderId = id ?? name ?? generatedId;
    const {
        'aria-label': ariaLabel,
        'aria-labelledby': ariaLabelledBy,
        ...restRootAttributes
    } = rootAttributes;
    const verticalInverted = inverted && orientation === 'vertical';
    const resolvedDirection =
        inverted && orientation === 'horizontal'
            ? dir === 'rtl'
                ? 'ltr'
                : 'rtl'
            : dir;
    const [uncontrolledValue, setUncontrolledValue] = useState(
        defaultValue ?? [min],
    );
    const publicValue = value ?? uncontrolledValue;
    const internalDefaultValue = verticalInverted
        ? invertValues(defaultValue ?? [min], min, max)
        : defaultValue;
    const internalValue = verticalInverted
        ? invertValues(value, min, max)
        : value;
    const thumbInputRefs = useRef<Array<HTMLInputElement | null>>([]);
    const thumbCount = value?.length ?? defaultValue?.length ?? 1;
    const heldPointerDrag = useHeldPointerDrag(disabled);

    function toPublicValue(nextValue: number | number[]) {
        // Base UI sends a number for single-thumb pointer input, even with array values.
        const values = Array.isArray(nextValue) ? nextValue : [nextValue];
        return verticalInverted
            ? (invertValues(values, min, max) ?? [])
            : [...values];
    }

    function handleValueChange(nextValue: number | number[]) {
        const nextPublicValue = toPublicValue(nextValue);

        if (value === undefined) {
            setUncontrolledValue(nextPublicValue);
        }

        onValueChange?.(nextPublicValue);
    }

    useLayoutEffect(() => {
        if (!verticalInverted) {
            return;
        }

        const publicThumbValues = [...publicValue].reverse();
        for (const [index, input] of thumbInputRefs.current.entries()) {
            const thumbValue = publicThumbValues[index];

            if (!input || thumbValue === undefined) {
                continue;
            }

            input.setAttribute('aria-valuenow', String(thumbValue));
            input.setAttribute('aria-valuetext', String(thumbValue));
        }
    }, [publicValue, verticalInverted]);

    return (
        <DirectionProvider direction={resolvedDirection}>
            <SliderPrimitive.Root
                className={cx(
                    'w-full data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto',
                    label && 'space-y-2',
                    className,
                )}
                defaultValue={internalDefaultValue}
                dir={resolvedDirection}
                disabled={disabled}
                form={verticalInverted ? undefined : form}
                id={sliderId}
                max={max}
                min={min}
                minStepsBetweenValues={minStepsBetweenThumbs}
                name={verticalInverted ? undefined : name}
                onValueChange={handleValueChange}
                onValueCommitted={(nextValue) =>
                    onValueCommit?.(toPublicValue(nextValue))
                }
                orientation={orientation}
                step={step}
                value={internalValue}
                {...restRootAttributes}
            >
                {label ? (
                    <SliderPrimitive.Label className="block text-sm font-medium">
                        {label}
                    </SliderPrimitive.Label>
                ) : null}
                <SliderPrimitive.Control
                    className={cx(
                        'relative flex w-full touch-none select-none items-center data-[orientation=vertical]:h-full data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col',
                    )}
                    {...heldPointerDrag}
                >
                    <SliderPrimitive.Track
                        className={cx(
                            'relative h-2 w-full grow rounded-full bg-secondary data-[orientation=vertical]:h-full data-[orientation=vertical]:w-2',
                            trackClassName,
                        )}
                    >
                        <SliderPrimitive.Indicator
                            className={cx(
                                'rounded-full bg-primary',
                                rangeClassName,
                            )}
                        />
                        {Array.from({ length: thumbCount }, (_, index) => (
                            <SliderPrimitive.Thumb
                                aria-label={ariaLabel}
                                aria-labelledby={
                                    ariaLabel ? undefined : ariaLabelledBy
                                }
                                className={cx(
                                    'block size-5 rounded-full border-2 border-primary bg-background ring-offset-background transition-colors has-[:focus-visible]:outline-hidden has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
                                    thumbClassName,
                                )}
                                index={index}
                                inputRef={(input) => {
                                    thumbInputRefs.current[index] = input;
                                }}
                                // biome-ignore lint/suspicious/noArrayIndexKey: Thumb slots have stable positional identity.
                                key={`thumb-${index}`}
                            />
                        ))}
                    </SliderPrimitive.Track>
                </SliderPrimitive.Control>
            </SliderPrimitive.Root>
            {verticalInverted && name
                ? publicValue.map((currentValue, index) => (
                      <input
                          disabled={disabled}
                          form={form}
                          // biome-ignore lint/suspicious/noArrayIndexKey: Slider values have stable positional identity.
                          key={`${sliderId}-value-${index}`}
                          name={name}
                          type="hidden"
                          value={currentValue}
                      />
                  ))
                : null}
        </DirectionProvider>
    );
}
