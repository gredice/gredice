import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/nextjs-vite';

const storybookConfigDir = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(storybookConfigDir, '..');
const repoRoot = resolve(appRoot, '../..');
const nextImageMockPath = resolve(storybookConfigDir, 'next-image.mock.tsx');
const localDomain = 'storybook.dev.gredice.test';

const config: StorybookConfig = {
    stories: ['../stories/**/*.mdx', '../stories/**/*.stories.@(ts|tsx)'],
    staticDirs: [
        '../public',
        // Generated HUD artwork the game components load by URL (the
        // backpack, the basket, the block options medallions).
        { from: '../../garden/public/assets/hud', to: '/assets/hud' },
        // The 3D models of the scene stories.
        { from: '../../garden/public/assets/models', to: '/assets/models' },
        { from: '../../www/public/assets/plants', to: '/assets/plants' },
        {
            from: '../../www/public/assets/faq-categories',
            to: '/assets/faq-categories',
        },
    ],
    addons: [
        '@storybook/addon-docs',
        '@storybook/addon-a11y',
        '@storybook/addon-mcp',
    ],
    framework: {
        name: '@storybook/nextjs-vite',
        options: {
            nextConfigPath: resolve(appRoot, 'next.config.ts'),
        },
    },
    docs: {
        defaultName: 'Documentation',
    },
    // Sidebar order. Shared packages come first, from primitives to product
    // pieces, then apps from public to internal; anything not listed sorts
    // alphabetically. Storybook 11 reads this here, not from preview
    // parameters. stories/Introduction.mdx explains the layout.
    storySorts: [
        {
            method: 'alphabetical',
            order: [
                'Overview',
                'packages',
                [
                    'ui',
                    [
                        'Showcases',
                        'Typography',
                        'Layout',
                        'Surfaces',
                        'Actions',
                        'Inputs',
                        'Dates',
                        'Navigation',
                        'Overlays',
                        'Feedback',
                        'Data Display',
                        'Media',
                        'Motion',
                        'Icons',
                        '*',
                    ],
                    'game',
                    [
                        'Game Pieces',
                        'HUD',
                        ['*', 'Raised Beds'],
                        'Block Options',
                        'Modals',
                        '*',
                    ],
                    '*',
                ],
                'apps',
                ['www', 'news', 'garden', 'farm', 'app', '*'],
            ],
        },
    ],
    core: {
        allowedHosts: [localDomain],
    },
    viteFinal: async (viteConfig) => {
        viteConfig.plugins = [
            {
                name: 'gredice-storybook-next-image-mock',
                enforce: 'pre',
                resolveId(source) {
                    if (source === 'next/image') {
                        return nextImageMockPath;
                    }

                    return null;
                },
            },
            ...(viteConfig.plugins ?? []),
        ];

        viteConfig.server = viteConfig.server ?? {};
        if (viteConfig.server.allowedHosts !== true) {
            viteConfig.server.allowedHosts = [
                ...new Set([
                    ...(viteConfig.server.allowedHosts ?? []),
                    localDomain,
                ]),
            ];
        }

        viteConfig.server.fs = viteConfig.server.fs ?? {};
        viteConfig.server.fs.allow = [
            ...(viteConfig.server.fs.allow ?? []),
            repoRoot,
        ];

        return viteConfig;
    },
};

export default config;
