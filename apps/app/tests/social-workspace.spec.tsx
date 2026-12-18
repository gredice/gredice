import { expect, test } from '@playwright/experimental-ct-react';
import { SocialWorkspaceHeader } from '../app/admin/social-planner/SocialWorkspaceHeader';
import { SocialWorkspaceStory } from './SocialWorkspaceStory';

for (const width of [1152, 768, 390, 320]) {
    test(`calendar, queue, history and browser navigation at ${width}px`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height: 840 });
        await mount(<SocialWorkspaceStory />);
        const tabs = page.getByRole('navigation', { name: 'Planer objava' });
        async function expectTab(name: RegExp) {
            await expect(tabs.getByRole('link')).toHaveCount(3);
            await expect(tabs.getByRole('link', { name })).toHaveAttribute(
                'aria-current',
                'page',
            );
            await expect(tabs.locator('[aria-current]')).toHaveCount(1);
            await expect(
                page.getByRole('button', { name: 'Nova objava' }),
            ).toHaveCount(1);
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBeLessThanOrEqual(width);
        }
        await expectTab(/^Kalendar/);
        await page.getByRole('tab', { name: 'Popis' }).click();
        await tabs.getByRole('link', { name: /Red objava 2/ }).press('Enter');
        await expectTab(/^Red objava/);
        await expect(
            page.getByRole('button', { name: 'Obradi red' }),
        ).toBeVisible();
        const story = page
            .getByRole('listitem')
            .filter({ hasText: 'Zimska berba' });
        const center = (name: string) =>
            story.getByRole('button', { name }).evaluate((button) => {
                const { y, height } = button.getBoundingClientRect();
                return Math.round(y + height / 2);
            });
        expect(await center('Kopiraj')).toBe(await center('Opcije objave'));
        const kinds = page.getByRole('navigation', { name: 'Vrsta objave' });
        await kinds.getByRole('link', { name: 'Story' }).click();
        await tabs.getByRole('link', { name: /Povijest/ }).click();
        await expectTab(/^Povijest/);
        await expect(page).toHaveURL(/view=history&kind=story/);
        await expect(page.getByText('Zalijevanje')).toBeVisible();
        await expect(page.getByText('Zimska berba')).toHaveCount(0);
        const statuses = page.getByRole('navigation', {
            name: 'Status objava',
        });
        await statuses.getByRole('link', { name: /Neuspjelo 1/ }).click();
        await expect(page).toHaveURL(/view=failed&kind=story/);
        await page.goBack();
        await expect(
            statuses.getByRole('link', { name: 'Sve 1', exact: true }),
        ).toHaveAttribute('aria-current', 'page');
        await page.goBack();
        await expectTab(/^Red objava 1/);
        await expect(page.getByText('Zimska berba')).toBeVisible();
        await page.goForward();
        await expectTab(/^Povijest/);
        await tabs.getByRole('link', { name: 'Kalendar' }).click();
        await expectTab(/^Kalendar/);
        await expect(page.getByRole('tab', { name: 'Popis' })).toHaveAttribute(
            'aria-selected',
            'true',
        );
        await page.getByRole('link', { name: /Jutarnja berba/ }).click();
        await expect(page).toHaveURL(/view=all&post=3#post-3/);
        await expectTab(/^Povijest/);
        await expect(
            page
                .locator('#post-3')
                .getByRole('link', { name: 'Otvori objavu' }),
        ).toHaveAttribute('href', 'https://example.com/berba');
    });
}

test('large queue and failure counts keep every tab reachable on a phone', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await mount(
        <div className="p-4">
            <SocialWorkspaceHeader
                active="calendar"
                counts={{ queue: 1200, failed: 250 }}
                onCompose={() => {}}
            />
        </div>,
    );
    const tabs = page.getByRole('navigation', { name: 'Planer objava' });
    await expect(
        tabs.getByRole('link', { name: /Red objava 1200/ }),
    ).toBeInViewport({ ratio: 1 });
    await expect(
        tabs.getByRole('link', { name: /Povijest.*Neuspjelo 250/ }),
    ).toBeInViewport({ ratio: 1 });
    expect(
        await tabs.evaluate((nav) => nav.scrollWidth - nav.clientWidth),
    ).toBe(0);
});
