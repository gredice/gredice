import { defineConfig } from '@playwright/experimental-ct-react';
import { nativeWebGpuLaunchArgs } from './playwright.config';
import webglConfig from './playwright.webgl-ci.config';

// Native hardware checks. Keep the WebGL CI project on SwiftShader.
export default defineConfig({
    ...webglConfig,
    projects: webglConfig.projects?.map((project) => ({
        ...project,
        name: 'chromium-webgpu',
        testMatch: [
            /garden-effects-webgpu\.spec\.tsx$/,
            /garden-preview-capture\.spec\.tsx$/,
            /hover-outline-visual\.spec\.tsx$/,
            /rigid-fauna-batches\.spec\.tsx$/,
        ],
        use: {
            ...project.use,
            launchOptions: { args: nativeWebGpuLaunchArgs },
        },
    })),
});
