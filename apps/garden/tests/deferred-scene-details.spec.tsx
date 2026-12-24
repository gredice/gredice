import { expect, test } from '@playwright/experimental-ct-react';
import { DeferredSceneDetailsFixture } from './DeferredSceneDetailsFixture';
import { HiddenPageFixture } from './HiddenPageFixture';

test('drawn details stay when a hidden garden is shown again', async ({
    mount,
}) => {
    const garden = (
        <HiddenPageFixture>
            <DeferredSceneDetailsFixture />
        </HiddenPageFixture>
    );
    const component = await mount(garden);
    const details = component.getByTestId('details');
    await expect(details).toBeVisible();
    const drawn = await details.elementHandle();

    await component.update(
        <HiddenPageFixture hidden>
            <DeferredSceneDetailsFixture />
        </HiddenPageFixture>,
    );
    await expect(details).toBeHidden();
    await component.update(garden);

    await expect(details).toBeVisible();
    expect(await drawn?.evaluate((element) => element.isConnected)).toBe(true);
});
