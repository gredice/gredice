import { dragWithMouse } from './blockOptionsTestSupport';
import { DetailedInspectionFarmerFixture } from './DetailedInspectionFarmerFixture';
import { expect, test } from './webglComponentTest';

test('keeps the inspection farmer grounded while patrolling around the bed', async ({
    mount,
}) => {
    const fixture = await mount(<DetailedInspectionFarmerFixture />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');

    const initialX = Number(await fixture.getAttribute('data-actor-x'));
    const initialZ = Number(await fixture.getAttribute('data-actor-z'));
    await expect
        .poll(async () => {
            const x = Number(await fixture.getAttribute('data-actor-x'));
            const z = Number(await fixture.getAttribute('data-actor-z'));
            return Math.hypot(x - initialX, z - initialZ);
        })
        .toBeGreaterThan(0.2);

    const actorY = Number(await fixture.getAttribute('data-actor-y'));
    expect(actorY).toBeCloseTo(0.4, 2);
});

test('renders wider advice that still opens the inspection review', async ({
    mount,
}) => {
    const fixture = await mount(<DetailedInspectionFarmerFixture />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');

    const bubble = fixture.getByRole('button', {
        name: 'Otvori bilješke detaljnog pregleda gredica',
    });
    const bubbleBox = await bubble.boundingBox();
    expect(bubbleBox?.width).toBeGreaterThan(240);
    await bubble.evaluate((element) => {
        element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await expect(fixture).toHaveAttribute('data-opened', 'true');
});

test('opens the review on a click on the farmer, not at the end of a drag', async ({
    mount,
    page,
}) => {
    const fixture = await mount(<DetailedInspectionFarmerFixture />);
    await expect(fixture).toHaveAttribute('data-render-ready', 'true');
    const box = await fixture.boundingBox();
    if (!box) throw new Error('The fixture has no bounds.');
    // The scene's camera looks at the origin from (4, 4, 4) at zoom 70.
    const readFarmer = async () => {
        const [x, y, z] = await Promise.all(
            ['x', 'y', 'z'].map(async (axis) =>
                Number(await fixture.getAttribute(`data-actor-${axis}`)),
            ),
        );
        return {
            x: box.x + box.width / 2 + ((x - z) * 70) / Math.SQRT2,
            y:
                box.y +
                box.height / 2 -
                ((2 * (y + 0.6) - x - z) * 70) / Math.sqrt(6),
        };
    };

    // This scene does not pan, so the drag stays within the farmer.
    const from = await readFarmer();
    await dragWithMouse(
        page,
        { x: from.x - 10, y: from.y },
        { x: from.x + 10, y: from.y },
    );
    await page.waitForTimeout(500);
    await expect(fixture).toHaveAttribute('data-opened', 'false');

    const point = await readFarmer();
    await dragWithMouse(page, point, { x: point.x + 5, y: point.y });
    await expect(fixture).toHaveAttribute('data-opened', 'true');
});
