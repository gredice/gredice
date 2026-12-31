import components from './playwright.components.config';
import { config } from './playwright.config';

// Temporary #6506 probe to select Admin CI on a fresh pull request.
// Keep every test outside the mount-only suite on the built Next.js server.
export default {
    ...config,
    testIgnore: components.testMatch,
};
