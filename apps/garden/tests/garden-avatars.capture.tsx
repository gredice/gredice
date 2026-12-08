import { expect, test } from '@playwright/experimental-ct-react';
import { gardenAvatarAssetsById } from '../../../packages/game/src/entities/avatar/gardenAvatarAssets';
import { GardenAvatarFixture } from '../../../packages/game/tests/GardenAvatarFixture';
import { builtInAvatars } from '../../../packages/ui/src/Avatar/avatarCatalog';

// Every profile avatar's garden figure next to its portrait, in the game
// renderer (GAME_ART.md, "Avatar"). Run one with --grep "<avatar id>".
for (const avatar of builtInAvatars) {
    const asset = gardenAvatarAssetsById.get(avatar.id);
    test(`garden avatar: ${avatar.id}`, async ({ mount, page }) => {
        expect(asset, `${avatar.id} has no garden avatar`).toBeDefined();
        const errors: string[] = [];
        page.on('pageerror', (error) => {
            errors.push(error.message);
            console.error(error.message);
        });
        await page.route('**/*', (route) => {
            const request = route.request();
            const url = new URL(request.url());
            if (
                !['localhost', '127.0.0.1'].includes(url.hostname) ||
                !['GET', 'HEAD'].includes(request.method())
            ) {
                errors.push(
                    `Unexpected request: ${request.method()} ${url.origin}${url.pathname}`,
                );
                return route.abort();
            }
            return route.continue();
        });
        const fixture = await mount(
            <GardenAvatarFixture
                asset={asset}
                avatarUrl={avatar.avatarUrl}
                shot="review"
            />,
        );
        await expect(fixture).toHaveAttribute('data-ready', 'true');
        await expect(fixture).toHaveScreenshot(`${avatar.id}.png`, {
            maxDiffPixels: 50,
        });
        expect(errors).toEqual([]);
    });
}
