import { expect, test } from '@playwright/experimental-ct-react';
import {
    GardenAvatarFixture,
    type GardenAvatarShot,
} from '../../../packages/game/tests/GardenAvatarFixture';

const shots: { name: string; night?: boolean; shot: GardenAvatarShot }[] = [
    { name: 'turnaround', shot: 'turnaround' },
    { name: 'turnaround-night', night: true, shot: 'turnaround' },
    { name: 'action', shot: 'action' },
    { name: 'closeup', shot: 'closeup' },
    { name: 'garden', shot: 'garden' },
];

for (const { name, night, shot } of shots) {
    test(`farmer avatar: ${name}`, async ({ mount, page }) => {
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
            <GardenAvatarFixture night={night} shot={shot} />,
        );
        await expect(fixture).toHaveAttribute('data-ready', 'true');
        await expect(fixture).toHaveScreenshot(`${name}.png`, {
            maxDiffPixels: 50,
        });
        expect(errors).toEqual([]);
    });
}
