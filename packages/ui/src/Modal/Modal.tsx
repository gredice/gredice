'use client';

import { Dialog as DialogPrimitive } from '@base-ui/react/dialog';
import { Drawer as DrawerPrimitive } from '@base-ui/react/drawer';
import {
    type HTMLAttributes,
    type ReactNode,
    useSyncExternalStore,
} from 'react';
import { Close } from '../icons';
import {
    backdropMotionClassName,
    dialogMotionClassName,
} from '../lib/popupMotion';
import { getTriggerRender } from '../lib/triggerRender';
import { cx } from '../utils';

export type ModalProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
    trigger?: ReactNode;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
    modal?: boolean;
    title: string;
    description?: ReactNode;
    hideClose?: boolean;
    disableMobile?: boolean;
    mobileOverride?: boolean;
    dismissible?: boolean;
    /** Keep the modal open while an adjacent control receives a press or focus. */
    disablePointerDismissal?: boolean;
    /** Keep the content, with what was typed into it, while it is closed. */
    keepMounted?: boolean;
    overlayClassName?: string;
    /**
     * The element to focus when the modal opens, passed to the Base UI
     * dialog and drawer popups (both take the same type). A ref focuses
     * that element, `true` the first tabbable element (or the popup when
     * there is none), and `false` leaves focus where it is. A function
     * gets the interaction that opened the modal (`mouse`, `touch`, `pen`,
     * `keyboard` or `''`) and returns an element to focus, `true` or `null`
     * for the first tabbable element, or `false` or `undefined` to leave
     * focus alone.
     *
     * Left out, the desktop dialog focuses its first tabbable element, or
     * itself when opened by touch, and the phone sheet focuses itself, so
     * no on-screen keyboard opens.
     */
    initialFocus?: DialogPrimitive.Popup.Props['initialFocus'];
};

export function Modal({
    children,
    className,
    description,
    dismissible = true,
    disablePointerDismissal,
    hideClose,
    keepMounted,
    modal,
    mobileOverride,
    disableMobile,
    onOpenChange,
    overlayClassName,
    open,
    title,
    trigger,
    ...rest
}: ModalProps) {
    const isMobile = useSyncExternalStore(
        subscribeToMobileViewport,
        isMobileViewport,
        isServerMobileViewport,
    );

    if (mobileOverride || (isMobile && !disableMobile)) {
        return (
            <MobileModal
                className={className}
                description={description}
                disablePointerDismissal={disablePointerDismissal}
                dismissible={dismissible}
                keepMounted={keepMounted}
                modal={modal}
                onOpenChange={onOpenChange}
                overlayClassName={overlayClassName}
                open={open}
                title={title}
                trigger={trigger}
                {...rest}
            >
                {children}
            </MobileModal>
        );
    }

    return (
        <DesktopModal
            className={className}
            description={description}
            disablePointerDismissal={disablePointerDismissal}
            dismissible={dismissible}
            hideClose={hideClose}
            keepMounted={keepMounted}
            modal={modal}
            onOpenChange={onOpenChange}
            overlayClassName={overlayClassName}
            open={open}
            title={title}
            trigger={trigger}
            {...rest}
        >
            {children}
        </DesktopModal>
    );
}

function DesktopModal({
    children,
    className,
    description,
    dismissible = true,
    disablePointerDismissal,
    hideClose,
    initialFocus,
    keepMounted,
    modal,
    onOpenChange,
    overlayClassName,
    open,
    title,
    trigger,
    ...rest
}: Omit<ModalProps, 'disableMobile' | 'mobileOverride'>) {
    const hasDescription = hasAccessibleDescription(description);
    const triggerRender = getTriggerRender(trigger);

    function handleOpenChange(
        nextOpen: boolean,
        eventDetails: DialogPrimitive.Root.ChangeEventDetails,
    ) {
        if (!dismissible && !nextOpen) {
            eventDetails.cancel();
            return;
        }

        onOpenChange?.(nextOpen);
    }

    return (
        <DialogPrimitive.Root
            disablePointerDismissal={!dismissible || disablePointerDismissal}
            modal={modal}
            onOpenChange={handleOpenChange}
            open={open}
        >
            {trigger ? (
                <DialogPrimitive.Trigger render={triggerRender}>
                    {triggerRender ? undefined : trigger}
                </DialogPrimitive.Trigger>
            ) : null}
            <DialogPrimitive.Portal keepMounted={keepMounted}>
                <DialogPrimitive.Backdrop
                    data-modal-backdrop="desktop"
                    className={cx(
                        'fixed inset-0 z-50 min-h-dvh bg-background/80 backdrop-blur-xs supports-[-webkit-touch-callout:none]:absolute',
                        backdropMotionClassName,
                        overlayClassName,
                    )}
                />
                <DialogPrimitive.Viewport className="pointer-events-none fixed inset-0 z-50">
                    <DialogPrimitive.Popup
                        {...(hasDescription
                            ? {}
                            : { 'aria-describedby': undefined })}
                        initialFocus={initialFocus}
                        data-modal-surface="dialog"
                        className={cx(
                            'pointer-events-auto fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg min-w-0 -translate-x-1/2 -translate-y-1/2 gap-4 overflow-x-auto overflow-y-auto overscroll-contain border bg-background p-6 shadow-lg [overflow-wrap:anywhere] sm:rounded-lg',
                            dialogMotionClassName,
                            className,
                        )}
                        {...rest}
                    >
                        <DialogPrimitive.Title className="sr-only">
                            {title}
                        </DialogPrimitive.Title>
                        {hasDescription ? (
                            <DialogPrimitive.Description className="sr-only">
                                {description}
                            </DialogPrimitive.Description>
                        ) : null}
                        {children}
                        {dismissible && !hideClose ? (
                            <DialogPrimitive.Close className="absolute right-1 top-1 inline-flex size-11 items-center justify-center rounded-xs bg-transparent text-muted-foreground opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none motion-reduce:transition-none">
                                <Close aria-hidden className="size-4" />
                                <span className="sr-only">Zatvori</span>
                            </DialogPrimitive.Close>
                        ) : null}
                    </DialogPrimitive.Popup>
                </DialogPrimitive.Viewport>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}

function MobileModal({
    children,
    className,
    description,
    dismissible = true,
    disablePointerDismissal,
    initialFocus,
    keepMounted,
    modal,
    onOpenChange,
    overlayClassName,
    open,
    title,
    trigger,
    ...rest
}: Omit<ModalProps, 'disableMobile' | 'hideClose' | 'mobileOverride'>) {
    const hasDescription = hasAccessibleDescription(description);
    const triggerRender = getTriggerRender(trigger);

    function handleOpenChange(
        nextOpen: boolean,
        eventDetails: DrawerPrimitive.Root.ChangeEventDetails,
    ) {
        if (!dismissible && !nextOpen) {
            eventDetails.cancel();
            return;
        }

        onOpenChange?.(nextOpen);
    }

    return (
        <DrawerPrimitive.Root
            disablePointerDismissal={!dismissible || disablePointerDismissal}
            modal={modal}
            onOpenChange={handleOpenChange}
            open={open}
            swipeDirection="down"
        >
            {trigger ? (
                <DrawerPrimitive.Trigger render={triggerRender}>
                    {triggerRender ? undefined : trigger}
                </DrawerPrimitive.Trigger>
            ) : null}
            <DrawerPrimitive.VirtualKeyboardProvider>
                <DrawerPrimitive.Portal keepMounted={keepMounted}>
                    <DrawerPrimitive.Backdrop
                        data-modal-backdrop="mobile"
                        className={cx(
                            'fixed inset-0 z-50 min-h-dvh bg-black/50 [opacity:calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-300 ease-out data-[swiping]:duration-0 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 data-[ending-style]:duration-[calc(var(--drawer-swipe-strength,1)*300ms)] motion-reduce:!animate-none motion-reduce:!transition-none motion-reduce:!duration-0 supports-[-webkit-touch-callout:none]:absolute',
                            overlayClassName,
                        )}
                    />
                    <DrawerPrimitive.Viewport
                        className="fixed inset-0 z-50 flex touch-none items-end justify-center"
                        data-modal-drawer-viewport
                    >
                        <DrawerPrimitive.Popup
                            {...(hasDescription
                                ? {}
                                : { 'aria-describedby': undefined })}
                            initialFocus={initialFocus}
                            data-modal-surface="sheet"
                            className={cx(
                                'fixed inset-x-0 bottom-0 z-50 mt-4 flex max-h-[calc(100dvh-1rem)] w-full max-w-full min-w-0 touch-none flex-col overflow-hidden rounded-t-[10px] border bg-background outline-hidden [transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-300 ease-out data-[swiping]:select-none data-[swiping]:duration-0 data-[starting-style]:[transform:translateY(calc(100%+2px))] data-[ending-style]:[transform:translateY(calc(100%+2px))] data-[ending-style]:duration-[calc(var(--drawer-swipe-strength,1)*300ms)] motion-reduce:!animate-none motion-reduce:!transition-none motion-reduce:!duration-0',
                                className,
                            )}
                            {...rest}
                        >
                            <DrawerPrimitive.Title className="sr-only">
                                {title}
                            </DrawerPrimitive.Title>
                            {hasDescription ? (
                                <DrawerPrimitive.Description className="sr-only">
                                    {description}
                                </DrawerPrimitive.Description>
                            ) : null}
                            <div
                                aria-hidden
                                className="mx-auto mt-4 h-2 w-[100px] shrink-0 rounded-full bg-muted"
                                data-modal-drawer-handle
                            />
                            <DrawerPrimitive.Content
                                className="min-h-0 min-w-0 max-w-full flex-1 touch-auto overflow-x-auto overflow-y-auto overscroll-contain p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] [overflow-wrap:anywhere]"
                                data-modal-scroll-content
                            >
                                {children}
                            </DrawerPrimitive.Content>
                        </DrawerPrimitive.Popup>
                    </DrawerPrimitive.Viewport>
                </DrawerPrimitive.Portal>
            </DrawerPrimitive.VirtualKeyboardProvider>
        </DrawerPrimitive.Root>
    );
}

const mobileViewportQuery = '(max-width: 767px)';

function subscribeToMobileViewport(onChange: () => void) {
    const query = window.matchMedia(mobileViewportQuery);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

function isMobileViewport() {
    return window.matchMedia(mobileViewportQuery).matches;
}

function isServerMobileViewport() {
    return false;
}

function hasAccessibleDescription(description: ReactNode) {
    return (
        description !== undefined &&
        description !== null &&
        description !== false &&
        description !== ''
    );
}
