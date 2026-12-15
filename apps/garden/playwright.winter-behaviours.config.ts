import { defineConfig } from '@playwright/experimental-ct-react';
import config from './playwright.winter-fox-sleep.config';

// Every act of every winter animal at six moments, posed by the real engine.
const testMatch = 'tests/winter-behaviours.capture.tsx';
export default defineConfig({
    ...config,
    testMatch,
    projects: config.projects?.map((project) => ({ ...project, testMatch })),
});
