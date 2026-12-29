'use client';

// Use the SDK's client provider to configure the transport before init.
// Page views still use the App Router integration in RootLayout.
import { usePostHog } from '@posthog/next';
import { PostHogProvider } from '@posthog/next/pages';
import { type ReactNode, useEffect } from 'react';

function WebKitLogDelivery() {
    const posthog = usePostHog();
    useEffect(() => {
        // With gzip off, PostHog sends base64 beacons, which the logs endpoint
        // rejects. Drain just the log queue via the SDK's keepalive JSON fetch
        // before its normal pagehide handler sends the other event batches.
        const flush = () => posthog.logs?.flushLogs('fetch');
        window.addEventListener('pagehide', flush, true);
        return () => window.removeEventListener('pagehide', flush, true);
    }, [posthog]);

    return null;
}

export function PublicPostHogProvider({
    apiKey,
    children,
    uiHost,
}: {
    apiKey: string;
    children: ReactNode;
    uiHost?: string;
}) {
    // WebKit can reject the SDK's async gzip Blob read during a document
    // navigation. Keep event delivery enabled without that step there.
    const disableCompression =
        typeof window !== 'undefined' &&
        typeof CompressionStream !== 'undefined' &&
        navigator.vendor === 'Apple Computer, Inc.';

    return (
        <PostHogProvider
            apiKey={apiKey}
            clientOptions={{
                api_host: '/ingest',
                capture_exceptions: true,
                debug: process.env.NODE_ENV === 'development',
                defaults: '2026-01-30',
                disable_compression: disableCompression,
                // On short visits let pagehide drain the batch once instead
                // of racing the SDK's three-second background log flush.
                ...(disableCompression && {
                    logs: { flushIntervalMs: 10_000 },
                }),
                // Exclude the 3D gardens from replays regardless of project settings.
                session_recording: {
                    captureCanvas: { recordCanvas: false },
                },
                ui_host: uiHost ?? null,
            }}
        >
            {disableCompression && <WebKitLogDelivery />}
            {children}
        </PostHogProvider>
    );
}
