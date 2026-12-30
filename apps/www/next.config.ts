import type { NextConfig } from 'next';
import {
    getAppAllowedDevOrigins,
    getAppByName,
    getAppDevPort,
    localAppHostnameUrl,
} from '../../scripts/app-registry.ts';
import { getBlockImageAssetVersion } from '../../scripts/block-image-version.ts';
import { getOperationCoverAssets } from '../../scripts/operation-cover-assets.ts';
import { homepageMarkdownPath } from './src/landingContent.ts';

const app = getAppByName('www');
const apiApp = getAppByName('api');
const newsApp = getAppByName('news');
const blockImageAssetVersion = getBlockImageAssetVersion([
    new URL('./public/assets/blocks/', import.meta.url),
]);
const operationCoverAssets = getOperationCoverAssets();
// Use the Vercel deployment ID (or git commit SHA) as a cache-busting tag.
// Assets are not truly immutable – they change when game models or sprites are updated.
// CDN (s-maxage) is purged automatically by Vercel on each deployment.
// Browsers cache for 1 day (max-age) so users pick up changes shortly after a new release.
// The Surrogate-Key header enables targeted CDN cache purging by deployment ID if needed.
const deploymentId =
    process.env.VERCEL_DEPLOYMENT_ID ??
    process.env.VERCEL_GIT_COMMIT_SHA ??
    'local';

const assetCacheHeaders = [
    {
        key: 'Cache-Control',
        value: 'public, s-maxage=31536000, max-age=86400',
    },
    {
        key: 'Surrogate-Key',
        value: `game-assets game-assets-${deploymentId}`,
    },
];

const nonIndexableFrameworkAssetHeaders = [
    {
        // Crawlers may fetch these files to render pages, but should not index them.
        key: 'X-Robots-Tag',
        value: 'noindex',
    },
];

const nextConfig: NextConfig = {
    reactStrictMode: true,
    typedRoutes: true,
    reactCompiler: true,
    env: {
        NEXT_PUBLIC_BLOCK_IMAGE_VERSION: blockImageAssetVersion,
        NEXT_PUBLIC_LOCAL_OPERATION_COVERS: 'true',
        ...operationCoverAssets.env,
    },
    logging: {
        browserToTerminal: true,
    },
    async headers() {
        return [
            {
                source: '/',
                headers: [
                    {
                        key: 'Link',
                        value: `<${homepageMarkdownPath}>; rel="alternate"; type="text/markdown"`,
                    },
                ],
            },
            {
                source: '/_next/static/:path*',
                headers: nonIndexableFrameworkAssetHeaders,
            },
            {
                source: '/assets/models/:path*',
                headers: assetCacheHeaders,
            },
            {
                source: '/assets/plants/:path*',
                headers: assetCacheHeaders,
            },
            {
                source: '/assets/sprites/:path*',
                headers: assetCacheHeaders,
            },
            {
                source: '/assets/textures/:path*',
                headers: assetCacheHeaders,
            },
            {
                source: '/assets/blocks/:path*',
                headers: assetCacheHeaders,
            },
            {
                // Other apps fetch covers from WWW. Only the current content
                // version may be cached long term, never a bare or stale URL.
                source: '/assets/operation-icons/:style(illustrated)?/:file.webp',
                has: [
                    {
                        type: 'query',
                        key: 'v',
                        value: operationCoverAssets.env
                            .NEXT_PUBLIC_OPERATION_COVER_VERSION,
                    },
                ],
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=2678400, immutable',
                    },
                ],
            },
        ];
    },
    async redirects() {
        return [
            {
                source: '/.well-known/llms.txt',
                destination: '/llms.txt',
                permanent: true,
            },
            {
                source: '/blokovi/kamene-polustube',
                destination: '/blokovi/kutne-kamene-stube',
                permanent: true,
            },
            {
                // The previous generator published a sitemap index plus
                // `/sitemap-0.xml`. Search Console still knows that URL, so
                // point it at the single canonical sitemap instead of a 404.
                source: '/sitemap-0.xml',
                destination: '/sitemap.xml',
                permanent: true,
            },
        ];
    },
    async rewrites() {
        const isDev =
            process.env.NODE_ENV === 'development' ||
            process.env.NEXT_PUBLIC_VERCEL_ENV === 'development';
        const apiHost =
            process.env.GREDICE_API_HOST ??
            (isDev
                ? localAppHostnameUrl(
                      apiApp,
                      'localhost',
                      getAppDevPort(apiApp),
                  )
                : 'https://api.gredice.com');
        const newsHost =
            process.env.GREDICE_NEWS_HOST ??
            (isDev
                ? localAppHostnameUrl(
                      newsApp,
                      'localhost',
                      getAppDevPort(newsApp),
                  )
                : 'https://novosti.gredice.com');

        return {
            // Forward the original path and Flight headers before Vercel
            // resolves them to WWW's .rsc or .segments paths. News owns both.
            beforeFiles: [
                // Avoid a second CDN cache lifetime through News. The sky
                // snapshot expires at an absolute time shared by both apps.
                {
                    source: '/novosti/api/gredice/api/data/weather/sky',
                    destination: `${apiHost}/api/data/weather/sky`,
                },
                {
                    source: '/novosti',
                    destination: `${newsHost}/novosti`,
                },
                {
                    source: '/novosti/:path*',
                    destination: `${newsHost}/novosti/:path*`,
                },
            ],
            afterFiles: [
                {
                    source: '/api/gredice/:path*',
                    destination: `${apiHost}/:path*`,
                },
            ],
        };
    },
    experimental: {
        turbopackRustReactCompiler: true,
        typedEnv: true,
        useTypeScriptCli: true,
    },
    // Preserve a 3-hour stale-while-revalidate window after the longest
    // 24-hour catalogue revalidation interval.
    expireTime: 97200,
    images: {
        localPatterns: [
            {
                pathname: '**',
                search: '',
            },
            {
                // Block thumbnails carry a content hash so optimized images can
                // be cached without serving a stale asset after a replacement.
                pathname: '/assets/blocks/**',
                search: `?v=${blockImageAssetVersion}`,
            },
            ...operationCoverAssets.localPatterns,
        ],
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'www.gredice.com',
                port: '',
                pathname: '/assets/**',
            },
            {
                protocol: 'https',
                hostname: 'cdn.gredice.com',
                port: '',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: 'vrt.gredice.com',
                port: '',
                pathname: '/assets/**',
            },
            {
                protocol: 'https',
                hostname: '*.public.blob.vercel-storage.com',
                port: '',
                pathname: '/**',
            },
        ],
    },
    productionBrowserSourceMaps: !process.env.CI,
    allowedDevOrigins: getAppAllowedDevOrigins(app),
};

export default nextConfig;
