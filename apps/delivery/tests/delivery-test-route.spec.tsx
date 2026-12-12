import { expect, test } from '@playwright/experimental-ct-react';
import { DeliveryTestRoute } from '../components/DeliveryTestRoute';
import '../app/globals.css';

for (const width of [320, 768, 1280]) {
    test(`test route is read-only at ${width}px`, async ({ page, mount }) => {
        await page.setViewportSize({ width, height: 800 });
        const component = await mount(
            <DeliveryTestRoute
                userId="delivery-test-example"
                stops={[
                    {
                        sequence: 1,
                        address: 'Zagrebački velesajam',
                        minutes: 6,
                    },
                    { sequence: 2, address: 'Park Maksimir', minutes: 15 },
                ]}
            />,
        );
        await expect(component.getByRole('listitem')).toHaveCount(2);
        await expect(component.getByText('Trenutačna stanica')).toHaveCount(1);
        await expect(component.getByText('Park Maksimir')).toBeVisible();
        await expect(component.getByTitle('Odjavi se')).toBeVisible();
        await expect(component.getByRole('button')).toHaveCount(1);
        expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
    });
}
test('missing test assignment never shows dispatch or navigation controls', async ({
    mount,
}) => {
    const component = await mount(
        <DeliveryTestRoute userId="delivery-test-example" stops={[]} />,
    );
    await expect(
        component.getByText('Trenutačno nema dostupne probne rute.'),
    ).toBeVisible();
    await expect(component.getByRole('listitem')).toHaveCount(0);
    await expect(component.getByRole('button')).toHaveCount(1);
});
