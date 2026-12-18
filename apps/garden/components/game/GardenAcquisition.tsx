'use client';
import { gardenTouch } from '@gredice/js/acquisition';
import {
    type AuthCurrentUser,
    authCurrentUserQueryKeys,
} from '@gredice/ui/auth/currentUser';
import { usePostHog } from '@posthog/next';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { gardenAcquisition } from '../../lib/analytics/firstTouch';

export function GardenAcquisition() {
    const posthog = usePostHog();
    const cache = useQueryClient();
    const submitted = useRef<string | null>(null);
    useEffect(() => {
        const arrived = gardenTouch(location.hash);
        const touch = gardenAcquisition(posthog);
        if (!touch) return;
        if (arrived) {
            void fetch('/api/acquisition', {
                method: 'POST',
                credentials: 'omit',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ touch }),
                referrerPolicy: 'origin',
                keepalive: true,
            }).catch(() => {});
        }
        // Observe normal claims resolution without starting another login or refresh.
        function attach() {
            const user = cache.getQueryData<AuthCurrentUser>(
                authCurrentUserQueryKeys,
            )?.user;
            if (
                !user ||
                submitted.current === user.id ||
                gardenAcquisition(posthog) !== touch
            )
                return;
            submitted.current = user.id;
            void fetch('/api/gredice/api/auth/acquisition', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ touch }),
                referrerPolicy: 'origin',
                keepalive: true,
            }).catch(() => {});
        }
        attach();
        return cache.getQueryCache().subscribe((event) => {
            if (
                event.type === 'updated' &&
                event.action.type === 'success' &&
                event.query.queryKey[0] === authCurrentUserQueryKeys[0]
            )
                attach();
        });
    }, [cache, posthog]);
    return null;
}
