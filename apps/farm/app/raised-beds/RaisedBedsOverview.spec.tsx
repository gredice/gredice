import { expect, test } from '@playwright/experimental-ct-react';
import { RaisedBedsOverview } from './RaisedBedsOverview';
import { getRaisedBedPositionIndexesDescending } from './raisedBedPositionOrder';

const raisedBeds = [6, 5, 3, 2, 1].map((position) => ({
    id: position + 100,
    taskCount: position === 3 ? 1 : 0,
    physicalId: String(position),
    name:
        position === 5
            ? 'Ljupki Vjetar s vrlo dugim nazivom'
            : `Gredica ${position}`,
    fields: getRaisedBedPositionIndexesDescending([]).map((index) => ({
        position: index + 1,
        missing: position === 5 && index > 8,
        plants:
            position !== 2 && (position !== 5 || index < 9)
                ? [
                      {
                          key: String(index + 1),
                          crop: 'Mrkva',
                          name: 'Mrkva rana',
                          coverUrl: undefined,
                          positionNumbers: [index + 1],
                          inGreenhouse: false,
                          status: 'sowed',
                          requestedStatus:
                              position === 5 && index === 2
                                  ? 'sprouted'
                                  : undefined,
                      },
                  ]
                : [],
    })),
}));

for (const width of [320, 375, 768, 1280]) {
    test(`physical bed positions remain aligned at ${width}px`, async ({
        mount,
        page,
    }, testInfo) => {
        await page.setViewportSize({ width, height: 1000 });
        const component = await mount(
            <RaisedBedsOverview raisedBeds={raisedBeds} />,
        );
        const header = component.locator('header');
        await expect(
            header.getByRole('heading', { name: 'Gredice' }),
        ).toBeVisible();
        const picker = header.getByRole('button', { name: 'Prikaz – Karta' });
        expect((await picker.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        const rect = (physicalId: number) =>
            component
                .getByRole('link', {
                    name: new RegExp(`^Gredica ${physicalId}:`),
                })
                .boundingBox();
        const [six, five, three, two, one] = await Promise.all(
            [6, 5, 3, 2, 1].map(rect),
        );
        expect(six && five && three && two && one).toBeTruthy();
        if (!six || !five || !three || !two || !one)
            throw new Error('Missing bed');
        expect(six.y).toBe(five.y);
        expect(three.y).toBe(one.y);
        expect(three.y).toBeGreaterThan(six.y + six.height);
        expect(three.x).toBe(six.x);
        expect(two.x).toBe(five.x);
        expect(one.x).toBeGreaterThan(two.x + two.width);
        expect(six.height).toBeLessThan(330);
        expect(five.height).toBe(six.height);
        const sparseBed = component.getByRole('link', { name: /^Gredica 5:/ });
        for (let field = 10; field <= 18; field++) {
            await expect(
                sparseBed.getByTitle(`Polje ${field} bez zapisa`, {
                    exact: true,
                }),
            ).toBeVisible();
        }
        const [topLeft, middleRight, bottomHalf, bottomRight] =
            await Promise.all(
                [
                    'Polje 18 bez zapisa',
                    'Polje 10 bez zapisa',
                    'Polje 9 · Mrkva rana · Posijana',
                    'Polje 1 · Mrkva rana · Posijana',
                ].map((title) =>
                    sparseBed.getByTitle(title, { exact: true }).boundingBox(),
                ),
            );
        if (!topLeft || !middleRight || !bottomHalf || !bottomRight)
            throw new Error('Missing field');
        expect(bottomHalf.y).toBeGreaterThan(
            middleRight.y + middleRight.height,
        );
        expect(bottomHalf.x).toBe(topLeft.x);
        expect(bottomRight.x).toBe(middleRight.x);
        expect(bottomRight.y).toBeGreaterThan(bottomHalf.y + bottomHalf.height);
        await expect(
            component
                .getByRole('link', { name: /^Gredica 2:/ })
                .getByTitle(/^Polje \d+ prazno$/),
        ).toHaveCount(18);
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
            ),
        ).toBe(true);
        await page.screenshot({
            path: testInfo.outputPath(`overview-${width}.png`),
            fullPage: true,
        });
    });
}

test('defaults to the map and searches physical numbers, bed names and crops, with requests separate', async ({
    mount,
    page,
}) => {
    await mount(<RaisedBedsOverview raisedBeds={raisedBeds} />);
    await expect(
        page.getByRole('button', { name: 'Prikaz – Karta' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Gredica 5:/ })).toContainText(
        '9',
    );
    await expect(page.getByText('/18')).toHaveCount(0);
    await expect(page.getByTitle('Zadaci · 1')).toBeVisible();
    const input = page.getByRole('searchbox');
    await input.fill('Gredica 5');
    await expect(page.getByRole('link')).toHaveCount(1);
    await input.fill('Vjetar');
    await expect(page.getByRole('link')).toHaveCount(1);
    await input.fill('Mrkva');
    await expect(page.getByRole('link')).toHaveCount(4);
    await page.getByRole('button', { name: 'Prikaz – Karta' }).click();
    await page.getByRole('menuitemradio', { name: 'Zahtjevi' }).click();
    const summary = page.locator('summary');
    expect((await summary.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await summary.click();
    await expect(page.getByRole('link')).toHaveCount(1);
    await expect(page.getByRole('link')).toContainText('Posijana → Proklijala');
    await expect(page.getByRole('link')).toHaveAttribute('href', /plant=3/);
});
