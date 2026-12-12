'use client';

import { useSyncExternalStore } from 'react';

function observeConnection(onChange: () => void) {
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    return () => {
        window.removeEventListener('online', onChange);
        window.removeEventListener('offline', onChange);
    };
}
const noSubscription = () => () => {};
const online = () => false;
const isOffline = () => !navigator.onLine;

export function useSubmissionOffline(open: boolean) {
    return useSyncExternalStore(
        open ? observeConnection : noSubscription,
        open ? isOffline : online,
        online,
    );
}
