import {
    createWinterGarden,
    winterGardens,
} from '../../../packages/game/src/arrangements/winterGardens';
import { WinterGardenFixture } from '../../../packages/game/tests/WinterGardenFixture';
import { expect, test } from './webglSnapshotTest';

for (const { id } of winterGardens) {
    for (const light of [
        'dawn',
        'day',
        'dusk',
        'night',
        'snow',
        'mobile',
    ] as const) {
        const small = light === 'mobile';
        test(`${id} ${light}`, async ({ page, mount }, info) => {
            const errors: string[] = [];
            page.on('pageerror', (e) => errors.push(e.message));
            page.on('console', (message) => {
                if (message.type() === 'error') errors.push(message.text());
            });
            if (small) await page.setViewportSize({ width: 390, height: 700 });
            await page.emulateMedia({
                reducedMotion: small ? 'reduce' : 'no-preference',
            });
            await page.route('**/*', (route) => {
                const request = route.request();
                if (
                    ['localhost', '127.0.0.1'].includes(
                        new URL(request.url()).hostname,
                    ) &&
                    ['GET', 'HEAD'].includes(request.method())
                )
                    return route.continue();
                errors.push(`Unexpected request ${request.url()}`);
                return route.abort();
            });
            const expected = createWinterGarden(id)
                .flatMap((stack) => stack.blocks.map((b) => b.name))
                .filter((name) => name.startsWith('Winter'))
                .sort();
            const fixture = await mount(
                <WinterGardenFixture id={id} light={light} small={small} />,
            );
            await expect(fixture).toHaveAttribute(
                'data-ready',
                JSON.stringify(expected),
            );
            const canvas = fixture.locator('canvas');
            const buffer = await canvas.screenshot({
                path: info.outputPath(`${id}-${light}.png`),
            });
            expect(buffer.byteLength).toBeGreaterThan(8000);
            expect(errors).toEqual([]);
        });
    }
}

for (const [id, light] of [
    ['slope', 'day'],
    ['woodland', 'day'],
    ['woodland', 'night'],
    ['woodland', 'dawn'],
] as const) {
    test(`${id} ${light} moves in the garden of a player with its shadow, prints and guest`, async ({
        page,
        mount,
    }, info) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const fixture = await mount(
            <WinterGardenFixture id={id} light={light} small={false} live />,
        );
        await expect(fixture).toHaveAttribute('data-motion', 'true');
        await fixture
            .locator('canvas')
            .screenshot({ path: info.outputPath(`motion-${id}-${light}.png`) });
        expect(errors).toEqual([]);
    });
}
