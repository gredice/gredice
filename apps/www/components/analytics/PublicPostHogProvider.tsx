'use client';

// Use the SDK's client provider to configure the transport before init.
// Page views still use the App Router integration in RootLayout.
import { PostHogProvider } from '@posthog/next/pages';
import type { ReactNode } from 'react';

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
                // Exclude the 3D gardens from replays regardless of project settings.
                session_recording: {
                    captureCanvas: { recordCanvas: false },
                },
                ui_host: uiHost ?? null,
            }}
        >
            {children}
        </PostHogProvider>
    );
}
