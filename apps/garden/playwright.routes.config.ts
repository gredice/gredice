import components from './playwright.components.config';
import { config } from './playwright.config';

// Chromium already excludes WebGL projects and standalone route servers.
// Keep those exclusions when moving mount-only tests off the Next.js server.
export default {
    ...config,
    projects: config.projects
        ?.filter((project) => project.name === 'chromium')
        .map((project) => ({
            ...project,
            testIgnore: [
                project.testIgnore ?? [],
                components.testMatch ?? [],
            ].flat(),
        })),
};
