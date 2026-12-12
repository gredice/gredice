import { test as componentTest } from '@playwright/experimental-ct-react';
import { snapshotLaunchOptions } from '../playwright/webgl';

export { expect } from '@playwright/experimental-ct-react';

// Documentation captures use their own lifecycle and write reviewed images.
export const test = componentTest.extend({
    launchOptions: snapshotLaunchOptions,
});
