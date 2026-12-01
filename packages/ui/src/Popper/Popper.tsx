'use client';

import { Popover as PopoverPrimitive } from '@base-ui/react/popover';
import type { HTMLAttributes, ReactElement, ReactNode } from 'react';
import { useCallback, useState } from 'react';
import type {
    UiAlign,
    UiCollisionPadding,
    UiSide,
    UiVirtualElementRef,
} from '../lib/primitiveTypes';
import { getTriggerRender } from '../lib/triggerRender';
import { cx } from '../utils';

function getCollisionBoundary(
    boundary: Element | null | Array<Element | null> | undefined,
) {
    if (!Array.isArray(boundary)) {
        return boundary ?? undefined;
    }

    const elements = boundary.filter(
        (candidate): candidate is Element => candidate !== null,
    );
    return elements.length > 0 ? elements : undefined;
}

function getFocusBehavior(handler: ((event: Event) => void) | undefined) {
    if (!handler) {
        return undefined;
    }

    return () => {
        const event = new Event('auto-focus', { cancelable: true });
        handler(event);
        return !event.defaultPrevented;
    };
}

export type PopperProps = Omit<HTMLAttributes<HTMLDivElement>, 'onSelect'> & {
    trigger?: ReactNode;
    virtualRef?: UiVirtualElementRef;
    open?: boolean;
    defaultOpen?: boolean;
    modal?: boolean;
    side?: UiSide;
    sideOffset?: number;
    align?: UiAlign;
    alignOffset?: PopoverPrimitive.Positioner.Props['alignOffset'];
    arrow?: ReactElement;
    /** `event` is what asked for the change, e.g. an outside press. */
    onOpenChange?: (open: boolean, event: Event) => void;
    onOpenAutoFocus?(event: Event): void;
    onCloseAutoFocus?(event: Event): void;
    onEscapeKeyDown?(event: Event): void;
    container?: HTMLElement;
    positionerClassName?: string;
    arrowPadding?: number;
    avoidCollisions?: boolean;
    collisionBoundary?: Element | null | Array<Element | null>;
    collisionPadding?: UiCollisionPadding;
    forceMount?: true;
    hideWhenDetached?: boolean;
    sticky?: 'partial' | 'always';
    updatePositionStrategy?: 'optimized' | 'always';
};

export function Popper({
    align,
    alignOffset,
    arrow,
    arrowPadding,
    avoidCollisions,
    children,
    className,
    collisionBoundary,
    collisionPadding,
    container,
    defaultOpen,
    forceMount,
    hideWhenDetached,
    modal,
    onCloseAutoFocus,
    onEscapeKeyDown,
    onOpenAutoFocus,
    onOpenChange,
    open,
    positionerClassName,
    side,
    sideOffset,
    sticky,
    trigger,
    updatePositionStrategy,
    virtualRef,
    onKeyDown,
    ...props
}: PopperProps) {
    const resolvedSideOffset = sideOffset ?? 4;
    const resolvedAlignOffset =
        alignOffset ?? (align === 'center' ? 0 : align === 'start' ? -4 : 4);
    const triggerRender = getTriggerRender(trigger);
    const [modalPortalContainer, setModalPortalContainer] =
        useState<HTMLElement>();
    const registerTriggerElement = useCallback(
        (element: HTMLElement | null) => {
            setModalPortalContainer(
                element?.closest<HTMLElement>(
                    '[role="dialog"], [role="alertdialog"]',
                ) ?? undefined,
            );
        },
        [],
    );
    const handleOpenChange = useCallback(
        (
            nextOpen: boolean,
            eventDetails: PopoverPrimitive.Root.ChangeEventDetails,
        ) => {
            if (!nextOpen && eventDetails.reason === 'escape-key') {
                onEscapeKeyDown?.(eventDetails.event);

                if (eventDetails.event.defaultPrevented) {
                    eventDetails.cancel();
                    return;
                }
            }

            onOpenChange?.(nextOpen, eventDetails.event);
        },
        [onEscapeKeyDown, onOpenChange],
    );

    return (
        <PopoverPrimitive.Root
            defaultOpen={defaultOpen}
            modal={modal}
            onOpenChange={handleOpenChange}
            open={open}
        >
            {trigger ? (
                <PopoverPrimitive.Trigger
                    ref={registerTriggerElement}
                    render={triggerRender}
                >
                    {triggerRender ? undefined : trigger}
                </PopoverPrimitive.Trigger>
            ) : null}
            <PopoverPrimitive.Portal
                container={container ?? modalPortalContainer}
                keepMounted={forceMount}
            >
                <PopoverPrimitive.Positioner
                    align={align ?? 'center'}
                    alignOffset={resolvedAlignOffset}
                    anchor={virtualRef ? () => virtualRef.current : undefined}
                    arrowPadding={arrowPadding}
                    className={cx(
                        hideWhenDetached && 'data-[anchor-hidden]:hidden',
                        positionerClassName,
                    )}
                    collisionAvoidance={
                        avoidCollisions === false
                            ? { align: 'none', side: 'none' }
                            : undefined
                    }
                    collisionBoundary={getCollisionBoundary(collisionBoundary)}
                    collisionPadding={
                        collisionPadding ??
                        Math.max(
                            Math.abs(resolvedSideOffset),
                            typeof resolvedAlignOffset === 'number'
                                ? Math.abs(resolvedAlignOffset)
                                : 0,
                        )
                    }
                    data-base-ui-swipe-ignore
                    disableAnchorTracking={
                        updatePositionStrategy === 'optimized'
                    }
                    side={side}
                    sideOffset={resolvedSideOffset}
                    sticky={sticky === 'always'}
                >
                    <PopoverPrimitive.Popup
                        className={cx(
                            'z-50 w-72 rounded-lg border bg-popover text-popover-foreground shadow-md outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[starting-style]:animate-in data-[starting-style]:fade-in-0 data-[starting-style]:zoom-in-95 data-[ending-style]:animate-out data-[ending-style]:fade-out-0 data-[ending-style]:zoom-out-95 motion-reduce:animate-none motion-reduce:transition-none',
                            className,
                        )}
                        finalFocus={getFocusBehavior(onCloseAutoFocus)}
                        initialFocus={getFocusBehavior(onOpenAutoFocus)}
                        onKeyDown={onKeyDown}
                        {...props}
                    >
                        {modal ? (
                            <PopoverPrimitive.Close className="sr-only">
                                Zatvori
                            </PopoverPrimitive.Close>
                        ) : null}
                        {children}
                        {arrow ? (
                            <PopoverPrimitive.Arrow render={arrow} />
                        ) : null}
                    </PopoverPrimitive.Popup>
                </PopoverPrimitive.Positioner>
            </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>
    );
}
