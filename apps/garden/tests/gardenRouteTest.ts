import { test as base } from '@playwright/test';
import { installCiOptimizerFixtures } from '../../../scripts/blob-test-fixtures.mjs';

export * from '@playwright/test';

// Next's image optimizer resolves remote hosts before calling the CI fetch
// fixture. Serve the same local assets at the browser boundary instead.
export const test = base.extend({
    context: async ({ context }, use) => {
        await installCiOptimizerFixtures(context);
        await use(context);
    },
});
