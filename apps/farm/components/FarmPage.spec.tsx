import { expect, test } from '@playwright/experimental-ct-react';
import { FarmHandbook } from '../app/FarmHandbook';
import { FarmPage } from './FarmPage';
import { FarmPageHeader } from './FarmPageHeader';
import { FarmViewPicker } from './FarmViewPicker';
import { HomeButton } from './HomeButton';

for (const width of [320, 390, 768, 1280]) {
    test(`keeps Farm header actions, page gutters and handbook results aligned at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 844 });
        const view = await mount(
            <FarmPage>
                <FarmPageHeader
                    title="Gredice"
                    subtitle="22 aktivne gredice"
                    actions={
                        <FarmViewPicker
                            value="map"
                            options={[
                                { value: 'map', label: 'Karta', icon: 'grid' },
                                {
                                    value: 'requests',
                                    label: 'Zahtjevi za promjenu',
                                    icon: 'clipboard',
                                },
                            ]}
                            onValueChange={() => {}}
                        />
                    }
                />
                <FarmHandbook
                    kind="plants"
                    items={[
                        { id: 8, information: { name: 'Paprika' } },
                        {
                            id: 9,
                            information: {
                                name: 'Rajčica iznimno dugačkog naziva za uske zaslone',
                            },
                        },
                    ]}
                />
            </FarmPage>,
        );
        const title = view.getByRole('heading', { name: 'Gredice' });
        const action = view.getByRole('button', { name: /Karta/ });
        const input = view.getByRole('searchbox', { name: 'Pretraži biljke' });
        const [heading, button, search, result] = await Promise.all([
            title.boundingBox(),
            action.boundingBox(),
            input.locator('..').boundingBox(),
            view.getByRole('link').first().boundingBox(),
        ]);
        if (!heading || !button || !search || !result)
            throw new Error('Missing Farm layout');
        expect(heading.x).toBeCloseTo(search.x, 0);
        expect(search.x).toBeCloseTo(result.x, 0);
        expect(button.x + button.width).toBeCloseTo(search.x + search.width, 0);
        expect(button.y).toBeLessThan(heading.y + heading.height);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(search.height).toBeGreaterThanOrEqual(44);
        expect(
            await view.evaluate((node) => node.scrollWidth <= node.clientWidth),
        ).toBe(true);
        await input.fill('xyz');
        await expect(view.getByRole('status')).toContainText('Nema biljaka');
        await view.getByRole('button', { name: 'Prikaži sve' }).click();
        await expect(input).toHaveValue('');
        await expect(view.getByRole('link')).toHaveCount(2);
    });
}

test('keeps the full title and navigation usable when a secondary header wraps', async ({
    page,
    mount,
}) => {
    await page.setViewportSize({ width: 320, height: 568 });
    const title = 'RajčicaDugačkogNazivaBezRazmakaZaProvjeruPrijeloma';
    const view = await mount(
        <FarmPage>
            <FarmPageHeader
                title={title}
                back={
                    <HomeButton
                        href="/plants"
                        title="Povratak na biljke"
                        className="-ml-2"
                    />
                }
                actions={
                    <button type="button" className="farm-action">
                        Javna stranica
                    </button>
                }
            />
        </FarmPage>,
    );
    await expect(view.getByRole('heading', { name: title })).toBeVisible();
    await expect(view.getByRole('link')).toHaveAttribute('href', '/plants');
    expect(await view.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
        true,
    );
    for (const control of await view.locator('a,button').all()) {
        const bounds = await control.boundingBox();
        expect(bounds?.width).toBeGreaterThanOrEqual(44);
        expect(bounds?.height).toBeGreaterThanOrEqual(44);
    }
});
