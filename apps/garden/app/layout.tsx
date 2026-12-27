import { shouldInjectVercelAnalytics } from '@gredice/js/observability';
import { ImpersonationBanner } from '@gredice/ui/ImpersonationBanner';
import { UiApplicationRoot } from '@gredice/ui/PortalRoot';
import { UierReview } from '@gredice/ui/UierReview';
import { PostHogPageView, PostHogProvider } from '@posthog/next';
import { Analytics } from '@vercel/analytics/react';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Montserrat } from 'next/font/google';
import { type ReactNode, Suspense } from 'react';
import {
    ClientAppProvider,
    GardenObservability,
} from '../components/providers/ClientAppProvider';
import { getGardenThemeBootstrapScript } from '../lib/theme/gardenThemeBootstrap';

const montserrat = Montserrat({
    subsets: ['latin'],
    variable: '--font-montserrat',
});

export function generateMetadata(): Metadata {
    return {
        title: 'Vrt | Gredice',
        description: 'Gredice vrt - vrt po tvom',
        other: {
            'apple-mobile-web-app-title': 'Gredice',
        },
    };
}

export const viewport: Viewport = {
    maximumScale: 1,
    initialScale: 1,
    themeColor: '#2e6f40',
    userScalable: false,
    width: 'device-width',
};

export default function RootLayout({
    children,
}: Readonly<{
    children: ReactNode;
}>) {
    const injectVercelAnalytics = shouldInjectVercelAnalytics(
        process.env.VERCEL,
    );
    const postHogApiKey =
        process.env.NODE_ENV === 'development'
            ? undefined
            : (process.env.NEXT_PUBLIC_POSTHOG_KEY ??
              process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN);
    const postHogApiHost = '/ingest';
    const postHogUiHost =
        process.env.NEXT_PUBLIC_POSTHOG_UI_HOST ??
        process.env.NEXT_PUBLIC_POSTHOG_HOST;
    const application = (
        <ClientAppProvider>
            <ImpersonationBanner />
            {children}
        </ClientAppProvider>
    );
    const content = (
        <>
            {application}
            {injectVercelAnalytics && <Analytics />}
            <UierReview project="garden" />
        </>
    );

    return (
        <html lang="hr" translate="no" suppressHydrationWarning={true}>
            <head>
                <script
                    // biome-ignore lint/security/noDangerouslySetInnerHtml: The inline script contains only source code and constants from this repo.
                    dangerouslySetInnerHTML={{
                        __html: getGardenThemeBootstrapScript(),
                    }}
                />
            </head>
            <body
                className={`${montserrat.variable} antialiased bg-muted`}
                data-gredice-ui-portal-root=""
            >
                <UiApplicationRoot>
                    <Suspense fallback={null}>
                        <GardenObservability application={application}>
                            {postHogApiKey ? (
                                <PostHogProvider
                                    apiKey={postHogApiKey}
                                    clientOptions={{
                                        api_host: postHogApiHost,
                                        capture_exceptions: true,
                                        debug:
                                            process.env.NODE_ENV ===
                                            'development',
                                        defaults: '2026-01-30',
                                        // Replays leave the 3D garden out. Pictures of a
                                        // full garden added about 3 MB a minute, and the
                                        // recorder made the canvas keep its drawing
                                        // buffer. Without `false`, the setting of the
                                        // PostHog project applies.
                                        session_recording: {
                                            captureCanvas: {
                                                recordCanvas: false,
                                            },
                                        },
                                        ui_host: postHogUiHost ?? null,
                                    }}
                                >
                                    <PostHogPageView />
                                    {content}
                                </PostHogProvider>
                            ) : (
                                content
                            )}
                        </GardenObservability>
                    </Suspense>
                </UiApplicationRoot>
            </body>
        </html>
    );
}
