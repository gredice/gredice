import type { NextConfig } from 'next';
import {
    getAppAllowedDevOrigins,
    getAppByName,
} from '../../scripts/app-registry.ts';

const app = getAppByName('api');
const nativeGardenScene = {
    source: '/api/gardens/:gardenId/public',
    destination: '/api/internal/garden/native-public?gardenId=:gardenId',
};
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
                ...(process.env.TEST_ENV === '1'
                    ? [
                          {
                              source: '/api/gardens/public',
                              destination:
                                  '/api/internal/garden/native-directory',
                              has: [
                                  {
                                      type: 'header' as const,
                                      key: 'x-gredice-garden-directory-mode',
                                      value: 'go',
                                  },
                              ],
                          },
                          {
                              source: '/api/gardens/public/featured/summaries',
                              destination:
                                  '/api/internal/garden/native-featured-summaries',
                              has: [
                                  {
                                      type: 'header' as const,
                                      key: 'x-gredice-featured-benchmark-mode',
                                      value: 'go',
                                  },
                              ],
                          },
                          {
                              source: '/api/data/weather/now',
                              destination: '/api/internal/weather/native-now',
                              has: [
                                  {
                                      type: 'header' as const,
                                      key: 'x-gredice-weather-now-mode',
                                      value: 'go',
                                  },
                              ],
                          },
                          {
                              source: '/api/data/statistics/plants',
                              destination:
                                  '/api/internal/data/native-plant-statistics',
                              has: [
                                  {
                                      type: 'header' as const,
                                      key: 'x-gredice-plant-statistics-mode',
                                      value: 'go',
                                  },
                              ],
                          },
                      ]
                    : []),
                ...(process.env.GREDICE_PUBLIC_GARDEN_NATIVE === '1'
                    ? [nativeGardenScene]
                    : process.env.TEST_ENV === '1' ||
                        process.env.VERCEL_ENV === 'preview'
                      ? [
                            {
                                ...nativeGardenScene,
                                has: [
                                    {
                                        type: 'header' as const,
                                        key: 'x-gredice-garden-beds-benchmark-mode',
                                        value: 'native-direct',
                                    },
                                ],
                            },
                        ]
                      : []),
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
