import { globSync } from 'node:fs';
import { sep } from 'node:path';
import type { NextConfig } from 'next';
import {
    getAppAllowedDevOrigins,
    getAppByName,
} from '../../scripts/app-registry.ts';
import { getOperationCoverAssets } from '../../scripts/operation-cover-assets.ts';

const app = getAppByName('app');
// Static segments must win over dynamic siblings (e.g. /items/create).
const adminPages = globSync('**/page.tsx', {
    cwd: new URL('./app/admin/', import.meta.url),
})
    .map((file) => ['/admin', ...file.split(sep).slice(0, -1)].join('/'))
    .sort((a, b) => a.split('[').length - b.split('[').length);

const nextConfig: NextConfig = {
    // Preserve the RSC header in Proxy. Next hides it from Server Components.
    skipProxyUrlNormalize: true,
    reactStrictMode: true,
    typedRoutes: true,
    reactCompiler: true,
    env: {
        ...getOperationCoverAssets().env,
        ADMIN_PAGE_TEMPLATES: adminPages.join(','),
    },
    logging: {
        browserToTerminal: true,
    },
    experimental: {
        authInterrupts: true,
        typedEnv: true,
        turbopackRustReactCompiler: true,
        useTypeScriptCli: true,
        optimizePackageImports: [
            'three',
            '@react-three/drei',
            '@react-three/fiber',
        ],
        serverActions: {
            bodySizeLimit: '10mb',
        },
    },
    // Ignore TypeScript errors in the build process
    typescript: {
        ignoreBuildErrors: true,
    },
    expireTime: 10800, // CDN ISR expiration time: 3 hour in seconds
    images: {
        remotePatterns: [
            {
                hostname: 'cdn.gredice.com',
                protocol: 'https',
            },
            {
                hostname: 'www.gredice.com',
                protocol: 'https',
            },
            {
                protocol: 'https',
                hostname: '*.public.blob.vercel-storage.com',
            },
        ],
    },
    productionBrowserSourceMaps: !process.env.CI,
    allowedDevOrigins: getAppAllowedDevOrigins(app),
};

export default nextConfig;
