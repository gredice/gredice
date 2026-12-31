// Playwright CT 1.62 builds a separate browser bundle for mounted components.
// Next.js handles client boundaries and tree shaking in the application build.
export const componentViteConfig = {
    // Preserve default imports of Next's CommonJS entry points in Vite 8.
    legacy: { inconsistentCjsInterop: true },
    build: {
        rolldownOptions: {
            onLog(level, log, forward) {
                if (
                    level === 'warn' &&
                    log.code === 'MODULE_LEVEL_DIRECTIVE' &&
                    /directive "(use client|use turbopack: no side effects)"/.test(
                        log.message,
                    )
                ) {
                    return;
                }
                forward(level, log);
            },
        },
    },
    plugins: [
        {
            name: 'playwright-ct-css-sourcemaps',
            config(config) {
                // Playwright CT 1.62 still supplies Vite's old CSS option.
                if (config.css?.devSourcemap !== undefined) {
                    const css = config.css.devSourcemap;
                    delete config.css.devSourcemap;
                    return { dev: { sourcemap: { css } } };
                }
            },
        },
    ],
};
