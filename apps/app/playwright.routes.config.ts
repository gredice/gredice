import components from './playwright.components.config';
import { config } from './playwright.config';

// Keep every test outside the mount-only suite on the built Next.js server.
export default {
    ...config,
    testIgnore: components.testMatch,
};
