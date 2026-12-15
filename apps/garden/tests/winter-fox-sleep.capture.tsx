import { WinterFoxSleepFixture } from '../../../packages/game/tests/WinterFoxSleepFixture';
import { expect, test } from './webglSnapshotTest';

const asleep = /"eye":0\.06,/;

// The fox sleeps facing each quarter turn in front of each camera quarter
// turn. Asleep, its face points at the camera from all of them.
for (const yaw of [0, 1, 2, 3]) {
    test(`a fox facing quarter turn ${yaw} sleeps with its face to every camera`, async ({
        page,
        mount,
    }, info) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        for (const worldRotation of [0, 1, 2, 3]) {
            // A fresh fox falls asleep in front of this camera.
            const fixture = await mount(
                <WinterFoxSleepFixture
                    yaw={yaw}
                    worldRotation={worldRotation}
                />,
            );
            await expect(fixture).toHaveAttribute('data-pose', asleep);
            await page.waitForTimeout(600);
            const pose = JSON.parse(
                (await fixture.getAttribute('data-pose')) ?? '{}',
            );
            console.log(`yaw ${yaw} camera ${worldRotation}`, pose);
            await fixture.locator('canvas').screenshot({
                path: info.outputPath(
                    `fox-yaw${yaw}-camera${worldRotation}.png`,
                ),
            });
            expect(pose.facing).toBeGreaterThan(0.7);
            await fixture.unmount();
        }
        expect(errors).toEqual([]);
    });
}

test('a sleeping fox keeps its face to the camera when the camera turns', async ({
    page,
    mount,
}, info) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Quarter turns 1 and 2 look at this fox from its right and its left.
    const fixture = await mount(<WinterFoxSleepFixture worldRotation={1} />);
    await expect(fixture).toHaveAttribute('data-pose', asleep);
    await page.waitForTimeout(600);
    const before = JSON.parse(
        (await fixture.getAttribute('data-pose')) ?? '{}',
    );
    for (const worldRotation of [2, 3, 4, 5]) {
        await fixture.update(
            <WinterFoxSleepFixture worldRotation={worldRotation} />,
        );
        await page.waitForTimeout(300);
        const pose = JSON.parse(
            (await fixture.getAttribute('data-pose')) ?? '{}',
        );
        console.log('turn', worldRotation, JSON.stringify(pose));
        await fixture.locator('canvas').screenshot({
            path: info.outputPath(`fox-turn-${worldRotation}.png`),
        });
        expect(pose.camera).not.toBe(before.camera);
        before.camera = pose.camera;
        expect(pose.facing).toBeGreaterThan(0.7);
        // The animals pose before the camera moves, so the fox answers a
        // cut in the next frame.
        expect(pose.away).toBeLessThanOrEqual(1);
    }
});

test('a fox falls asleep to its right with its brush swept over its back', async ({
    page,
    mount,
}, info) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Quarter turn 0 looks at this fox from its right.
    const fixture = await mount(<WinterFoxSleepFixture worldRotation={0} />);
    let frame = 0;
    await expect(async () => {
        const pose = JSON.parse(
            (await fixture.getAttribute('data-pose')) || '{"eye":1}',
        );
        if (pose.eye < 0.99)
            await fixture.locator('canvas').screenshot({
                path: info.outputPath(
                    `fox-settle-${String(frame++).padStart(2, '0')}.png`,
                ),
            });
        expect(pose.eye).toBe(0.06);
        expect(pose.head).toBe(-1.45);
        expect(pose.facing).toBeGreaterThan(0.2);
    }).toPass({ intervals: [20] });
});
