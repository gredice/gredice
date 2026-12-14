'use client';

import { useEffect } from 'react';
import { KnownPages } from '../../../../src/KnownPages';

export function isEmailPath(path: string) {
    return (
        path === KnownPages.CommunicationInbox ||
        path === KnownPages.CommunicationEmails ||
        path.startsWith(`${KnownPages.CommunicationEmails}/`)
    );
}

const warning =
    'Email nije poslan. Želite li napustiti stranicu i odbaciti poruku i priloge?';

export function useEmailDraftGuard(hasDraft: boolean, keepWithinMail = false) {
    useEffect(() => {
        if (!hasDraft) return;

        let confirmedLink = false;
        function beforeUnload(event: BeforeUnloadEvent) {
            if (confirmedLink) return;
            event.preventDefault();
            event.returnValue = true;
        }

        function onLink(event: MouseEvent) {
            if (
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
                (keepWithinMail && isEmailPath(link.pathname)) ||
                (link.pathname === location.pathname &&
                    link.search === location.search)
            )
                return;

            if (!window.confirm(warning)) {
                event.preventDefault();
                event.stopPropagation();
                return;
            }

            // A plain link in the breadcrumb menu also triggers beforeunload.
            // Avoid a second prompt for that click, then rearm if we stayed.
            confirmedLink = true;
            window.setTimeout(() => {
                confirmedLink = false;
            }, 0);
        }

        // Same-document back/forward navigation does not fire beforeunload.
        const navigation =
            'navigation' in window && window.navigation instanceof EventTarget
                ? window.navigation
                : undefined;
        function onHistory(event: Event) {
            if (
                event.cancelable &&
                'navigationType' in event &&
                event.navigationType === 'traverse' &&
                'destination' in event &&
                event.destination &&
                typeof event.destination === 'object' &&
                'sameDocument' in event.destination &&
                event.destination.sameDocument &&
                !(
                    keepWithinMail &&
                    'url' in event.destination &&
                    typeof event.destination.url === 'string' &&
                    isEmailPath(new URL(event.destination.url).pathname)
                ) &&
                !window.confirm(warning)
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
    }, [hasDraft, keepWithinMail]);
}
