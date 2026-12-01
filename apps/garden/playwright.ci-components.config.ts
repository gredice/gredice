import { defineConfig } from '@playwright/experimental-ct-react';
import config from './playwright.config';

const componentProjects = new Set([
    'chromium-webgl',
    'chromium-webgl-block-options',
]);

export default defineConfig({
    ...config,
    projects: config.projects?.filter((project) =>
        componentProjects.has(project.name ?? ''),
    ),
    webServer: undefined,
});
