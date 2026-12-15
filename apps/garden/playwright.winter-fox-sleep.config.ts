import { defineConfig } from '@playwright/experimental-ct-react';
import config from './playwright.winter-gardens.config';

// The sleeping fox from all four camera quarter turns, in the live scene.
const testMatch = 'tests/winter-fox-sleep.capture.tsx';
export default defineConfig({
    ...config,
    testMatch,
    projects: config.projects?.map((project) => ({ ...project, testMatch })),
    use: {
        ...config.use,
        ...(process.env.GREDICE_GARDEN_CT_CACHE_DIR
            ? { ctCacheDir: process.env.GREDICE_GARDEN_CT_CACHE_DIR }
            : {}),
    },
});
