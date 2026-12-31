import { defineConfig } from '@playwright/experimental-ct-react';
import components from './playwright.components.config';
import { config } from './playwright.config';

// Co-located unit tests also need Playwright CT's import transforms.
export default defineConfig({
    ...config,
    testIgnore: components.testMatch,
});
