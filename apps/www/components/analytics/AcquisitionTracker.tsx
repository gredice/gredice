'use client';
import {
    allowsAcquisition,
    firstTouch,
    gardenDestination,
    initialAcquisition,
} from '@gredice/js/acquisition';
import { getGardenBaseUrl } from '@gredice/js/urls';
import { usePostHog } from '@posthog/next';
import { useEffect } from 'react';

export function AcquisitionTracker() {
    const posthog = usePostHog();
    useEffect(() => {
        const initial = initialAcquisition(
            new URL(window.location.href),
            document.referrer,
        );
        function current(incoming?: string) {
            const allowed = allowsAcquisition(posthog, navigator);
            try {
                return firstTouch(window.sessionStorage, incoming, allowed);
            } catch {
                return undefined;
            }
        }
        // Only a landing can seed a visit. A click must never restart an expired one.
        current(initial);
        function onClick(event: MouseEvent) {
            if (
                event.button > 1 ||
                event.defaultPrevented ||
                !(event.target instanceof Element)
            )
                return;
            const link = event.target.closest('a');
            if (!link || link.hasAttribute('download')) return;
            const touch = current();
            if (!touch) return;
            const href = link.href;
            const destination = gardenDestination(
                href,
                getGardenBaseUrl(),
                touch,
            );
            if (!destination) return;
            // Preserve browser handling of new tabs, downloads, modifier keys and app links.
            link.href = destination;
            setTimeout(() => {
                if (link.href === destination) link.href = href;
            }, 0);
            void fetch('/api/tracking', {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/json' },
                referrerPolicy: 'origin',
                body: JSON.stringify({
                    eventName: 'content_cta_clicked',
                    touch,
                }),
                keepalive: true,
            }).catch(() => {});
        }
        document.addEventListener('click', onClick, true);
        document.addEventListener('auxclick', onClick, true);
        return () => {
            document.removeEventListener('click', onClick, true);
            document.removeEventListener('auxclick', onClick, true);
        };
    }, [posthog]);
    return null;
}
