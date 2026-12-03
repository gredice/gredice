import type { NextConfig } from 'next';
import {
    getAppAllowedDevOrigins,
    getAppByName,
} from '../../scripts/app-registry.ts';

const app = getAppByName('api');
const nextConfig: NextConfig = {
    reactStrictMode: true,
    logging: {
        browserToTerminal: true,
    },
    experimental: {
        goRoutes: true,
        typedEnv: true,
        useTypeScriptCli: true,
    },
    async rewrites() {
        return {
            beforeFiles: [
                // Preserve the guarded transport probe when Go serves the public forecast.
                {
                    source: '/api/data/weather',
                    has: [{ type: 'query', key: 'weatherBenchmark' }],
                    destination: '/api/internal/weather/verify',
                },
            ],
        };
    },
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
        ],
        qualities: [80, 100],
    },
    productionBrowserSourceMaps: !process.env.CI,
    allowedDevOrigins: getAppAllowedDevOrigins(app),
    skipTrailingSlashRedirect: true,
};

export default nextConfig;
