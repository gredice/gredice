import { accessSync } from 'node:fs';
import { registerHooks } from 'node:module';

// Node has no image bundler. Give component imports the URL-shaped asset export
// used by Vite; the Storybook and Playwright checks verify actual image decoding.
// CSS modules resolve every class name to itself; plain CSS is side-effect only.
registerHooks({
    load(url, context, nextLoad) {
        if (url.startsWith('file:') && /\.module\.css$/.test(url)) {
            accessSync(new URL(url));
            return {
                format: 'module',
                source: 'export default new Proxy({}, { get: (_, key) => (typeof key === "string" ? key : undefined) });',
                shortCircuit: true,
            };
        }
        if (url.startsWith('file:') && /\.css$/.test(url)) {
            accessSync(new URL(url));
            return { format: 'module', source: '', shortCircuit: true };
        }
        if (url.startsWith('file:') && /\.(webp|svg)$/.test(url)) {
            // Missing artwork must still fail the test run.
            accessSync(new URL(url));
            return {
                format: 'module',
                source: `export default ${JSON.stringify(url)};`,
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});
