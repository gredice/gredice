import { shouldInjectVercelAnalytics } from '@gredice/js/observability';
import { ImpersonationBanner } from '@gredice/ui/ImpersonationBanner';
import { UiApplicationRoot } from '@gredice/ui/PortalRoot';
import { Analytics } from '@vercel/analytics/react';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PublicFooter, PublicHeader } from '@gredice/ui/PublicChrome';
import { mainContentId, SkipLink } from '@gredice/ui/SkipLink';
import { Stack } from '@gredice/ui/Stack';
import { UierReview } from '@gredice/ui/UierReview';
import { PostHogPageView, PostHogProvider } from '@posthog/next';
import { Montserrat } from 'next/font/google';
import Head from 'next/head';
import type { ReactNode } from 'react';
import { AcquisitionTracker } from '../components/analytics/AcquisitionTracker';
import { PageViewTracker } from '../components/analytics/PageViewTracker';
import { ClientAppProvider } from '../components/providers/ClientAppProvider';
import { createPublicMetadata } from '../lib/seo/publicMetadata';
import { LayoutContainer } from './LayoutContainer';

const montserrat = Montserrat({
    subsets: ['latin'],
    variable: '--font-montserrat',
});

const gardenModelPreloadUrls = [
    'BlockGround',
    'BlockGroundAngle',
    'BlockGrass',
    'BlockGrassAngle',
    'BlockSand',
    'BlockSandAngle',
    'BlockTerrainCorner',
    'BlockTerrainReverseCorner',
    'BlockStone',
    'BlockStoneAngle',
    'BlockGravel',
    'BlockGravelAngle',
    'BlockStoneStairs',
    'BlockStoneStairsCorner',
    'BlockPolishedStone',
    'BlockPolishedStoneAngle',
    'BlockPolishedStoneStairs',
    'BlockPolishedStoneStairsCorner',
].map((assetName) => `https://vrt.gredice.com/assets/models/${assetName}.glb`);

const homepageTitle = 'Gredice vrt – tvoja gredica na pravom OPG-u';
const homepageDescription =
    'Gredice je tvoj digitalni vrt. Odaberi povrće za svoju gredicu na partnerskom OPG-u, prati rast u aplikaciji i naruči dostavu svježe ubranih plodova.';

export function generateMetadata(): Metadata {
    const publicMetadata = createPublicMetadata({
        title: homepageTitle,
        description: homepageDescription,
        path: '/',
        eyebrow: 'Tvoj digitalni vrt',
        imageUrl: 'https://www.gredice.com/seo-fallback.png',
        imageAlt: 'Digitalni vrt Gredice s podignutom gredicom',
    });

    return {
        ...publicMetadata,
        metadataBase: new URL('https://www.gredice.com'),
        title: {
            template: '%s | Gredice',
            default: homepageTitle,
        },
        description: homepageDescription,
        keywords: [
            'gredice',
            'gredica',
            'digitalni',
            'vrt',
            'dostava',
            'besplatna dostava',
            'sadnja',
            'sijanje',
            'berba',
            'najam',
            'iznajmljivanje',
            'opg',
            'mali proizvođači',
            'vrtlarstvo',
            'vrtovi',
            'vrtlar',
            'vrtlarica',
            'vrtlarstvo',
            'vrtne gredice',
            'povrce',
            'povrće',
            'biljke',
            'biljka',
            'virtualni vrt',
            'virtualno',
        ],
    };
}

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    themeColor: '#2e6f40',
    viewportFit: 'cover',
};

export default async function RootLayout({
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
    const content = (
        <ClientAppProvider>
            <SkipLink />
            <ImpersonationBanner />
            <Stack className="[padding-bottom:env(safe-area-inset-bottom,0px)] [padding-left:env(safe-area-inset-left,0px)] [padding-right:env(safe-area-inset-right,0px)]">
                <PublicHeader />
                <main
                    className="relative mt-[calc(4rem+env(safe-area-inset-top,0px))]"
                    id={mainContentId}
                    tabIndex={-1}
                >
                    <LayoutContainer>{children}</LayoutContainer>
                </main>
                <PublicFooter />
            </Stack>
            {injectVercelAnalytics && <Analytics />}
            <PageViewTracker />
            <UierReview project="www" />
        </ClientAppProvider>
    );

    return (
        <html lang="hr" translate="no" suppressHydrationWarning>
            <Head>
                <title>Gredice</title>
                <meta name="apple-mobile-web-app-title" content="Gredice" />
                <link rel="preconnect" href="https://vrt.gredice.com" />
                {gardenModelPreloadUrls.map((href) => (
                    <link
                        key={href}
                        rel="preload"
                        href={href}
                        as="fetch"
                        type="model/gltf-binary"
                        crossOrigin="anonymous"
                    />
                ))}
            </Head>
            <body
                className={`${montserrat.variable} antialiased`}
                data-gredice-ui-portal-root=""
            >
                <UiApplicationRoot>
                    {postHogApiKey ? (
                        <PostHogProvider
                            apiKey={postHogApiKey}
                            clientOptions={{
                                api_host: postHogApiHost,
                                capture_exceptions: true,
                                debug: process.env.NODE_ENV === 'development',
                                defaults: '2026-01-30',
                                // Replays leave the 3D gardens out, as in the
                                // garden app. Without `false`, the setting of
                                // the PostHog project applies.
                                session_recording: {
                                    captureCanvas: { recordCanvas: false },
                                },
                                ui_host: postHogUiHost ?? null,
                            }}
                        >
                            <PostHogPageView />
                            <AcquisitionTracker />
                            {content}
                        </PostHogProvider>
                    ) : (
                        content
                    )}
                </UiApplicationRoot>
            </body>
        </html>
    );
}
