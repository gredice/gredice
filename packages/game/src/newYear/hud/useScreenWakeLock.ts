import { useEffect } from 'react';

/**
 * Keeps the screen on while `active`. Phones dim and lock after half a
 * minute without a touch, long before the show ends. The browser drops the
 * lock when the page is hidden, so it is asked for again on return.
 */
export function useScreenWakeLock(active: boolean) {
    useEffect(() => {
        if (!active || !('wakeLock' in navigator)) return;
        let lock: WakeLockSentinel | null = null;
        let stopped = false;

        const request = async () => {
            if (document.visibilityState !== 'visible') return;
            try {
                const next = await navigator.wakeLock.request('screen');
                if (stopped) void next.release();
                else lock = next;
            } catch {
                // A phone saving its battery may refuse. The show still runs.
            }
        };
        const handleVisibility = () => void request();

        void request();
        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            stopped = true;
            document.removeEventListener('visibilitychange', handleVisibility);
            void lock?.release().catch(() => undefined);
        };
    }, [active]);
}
