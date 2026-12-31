import assert from 'node:assert/strict';
import test from 'node:test';
import { componentViteConfig } from './playwright-ct-vite.mjs';

test('component builds only omit known Next.js directive warnings', () => {
    const { onLog } = componentViteConfig.build.rolldownOptions;
    const forwarded = [];
    const forward = (level, log) => forwarded.push([level, log]);
    function directive(value) {
        return {
            code: 'MODULE_LEVEL_DIRECTIVE',
            message: `The semantics of the module level directive "${value}" in "component.tsx" may not be preserved when bundling.`,
        };
    }

    onLog('warn', directive('use client'), forward);
    onLog('warn', directive('use turbopack: no side effects'), forward);
    assert.deepEqual(forwarded, []);

    const other = { ...directive('use client'), code: 'OTHER' };
    onLog('warn', other, forward);
    onLog('warn', directive('use server'), forward);
    onLog('info', directive('use client'), forward);
    assert.deepEqual(forwarded, [
        ['warn', other],
        ['warn', directive('use server')],
        ['info', directive('use client')],
    ]);
});

test('migrate the Playwright CSS setting without changing other options', () => {
    const [plugin] = componentViteConfig.plugins;
    for (const css of [true, false]) {
        const input = { css: { devSourcemap: css, postcss: '/app' } };
        assert.deepEqual(plugin.config(input), { dev: { sourcemap: { css } } });
        assert.deepEqual(input.css, { postcss: '/app' });
    }
    assert.equal(plugin.config({}), undefined);
});
