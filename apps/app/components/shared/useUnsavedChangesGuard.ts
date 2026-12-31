'use client';

import { useEffect, useRef } from 'react';

const defaultMessage =
    'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?';

// Every guard on the page sees the same move. One "yes" answers for all.
let isLeaving = false;

function confirmLeaving(message: string) {
    if (!window.confirm(message)) return false;

    // A plain link in the breadcrumb menu also triggers beforeunload.
    // Avoid a second prompt for that click, then rearm if we stayed.
    isLeaving = true;
    window.setTimeout(() => {
        isLeaving = false;
    }, 0);
    return true;
}

/**
 * Asks before the admin leaves the page with unsaved changes: closing the tab,
 * following a link inside the admin, or going back.
 *
 * Moves made in code with `router.push` are not caught, so use a link for
 * "Odustani".
 */
export function useUnsavedChangesGuard(
    /** Pass a function when the answer is only worth working out on leaving. */
    hasChanges: boolean | (() => boolean),
    {
        isSafePath,
        message = defaultMessage,
    }: {
        /** Paths inside the admin where the text stays available. */
        isSafePath?: (path: string) => boolean;
        message?: string;
    } = {},
) {
    const latest = useRef({ hasChanges, isSafePath, message });
    useEffect(() => {
        latest.current = { hasChanges, isSafePath, message };
    });
    const isArmed = hasChanges !== false;

    useEffect(() => {
        if (!isArmed) return;

        function mustAsk() {
            const { hasChanges } = latest.current;
            return typeof hasChanges === 'function' ? hasChanges() : hasChanges;
        }

        function beforeUnload(event: BeforeUnloadEvent) {
            if (isLeaving || !mustAsk()) return;
            event.preventDefault();
            event.returnValue = true;
        }

        function onLink(event: MouseEvent) {
            if (
                isLeaving ||
                event.defaultPrevented ||
                event.button !== 0 ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                event.shiftKey ||
                !(event.target instanceof Element)
            )
                return;
            const link = event.target.closest('a[href]');
            if (
                !(link instanceof HTMLAnchorElement) ||
                link.hasAttribute('download') ||
                (link.target && link.target !== '_self') ||
                link.origin !== location.origin ||
                latest.current.isSafePath?.(link.pathname) ||
                (link.pathname === location.pathname &&
                    link.search === location.search) ||
                !mustAsk()
            )
                return;

            if (!confirmLeaving(latest.current.message)) {
                event.preventDefault();
                event.stopPropagation();
            }
        }

        // Same-document back/forward navigation does not fire beforeunload.
        const navigation =
            'navigation' in window && window.navigation instanceof EventTarget
                ? window.navigation
                : undefined;
        function onHistory(event: Event) {
            if (
                !isLeaving &&
                !event.defaultPrevented &&
                event.cancelable &&
                'navigationType' in event &&
                event.navigationType === 'traverse' &&
                'destination' in event &&
                event.destination &&
                typeof event.destination === 'object' &&
                'sameDocument' in event.destination &&
                event.destination.sameDocument &&
                !(
                    'url' in event.destination &&
                    typeof event.destination.url === 'string' &&
                    latest.current.isSafePath?.(
                        new URL(event.destination.url).pathname,
                    )
                ) &&
                mustAsk() &&
                !confirmLeaving(latest.current.message)
            )
                event.preventDefault();
        }

        window.addEventListener('beforeunload', beforeUnload);
        document.addEventListener('click', onLink, true);
        navigation?.addEventListener('navigate', onHistory);
        return () => {
            window.removeEventListener('beforeunload', beforeUnload);
            document.removeEventListener('click', onLink, true);
            navigation?.removeEventListener('navigate', onHistory);
        };
    }, [isArmed]);
}
