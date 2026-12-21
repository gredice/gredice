import { expect, test } from '@playwright/experimental-ct-react';
import { settleMotion } from './motionTestSupport';
import { OverviewModalStory } from './OverviewModalStory';

test('opens billing from the settings modal navigation', async ({
    mount,
    page,
}) => {
    await mount(<OverviewModalStory />);

    const billingLink = page.getByRole('link', {
        name: 'Računi i plaćanja',
    });
    await expect(billingLink).toHaveAttribute('href', '/racun/naplata');
});

test('scrolls the desktop settings sidebar independently on short screens', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mount(<OverviewModalStory section="postignuca" />);

    const dialog = page.getByRole('dialog', { name: 'Profil' });
    const general = dialog.getByRole('button', { name: 'Generalno' });
    const sound = dialog.getByRole('button', { name: 'Zvuk' });
    const sectionHeading = dialog.getByRole('heading', { name: 'Postignuća' });

    await expect(sound).not.toBeInViewport();
    await expect(sectionHeading).toBeInViewport({ ratio: 1 });
    await general.hover();
    await page.mouse.wheel(0, 1000);

    await expect(sound).toBeInViewport({ ratio: 1 });
    await expect(sectionHeading).toBeInViewport({ ratio: 1 });
});

for (const { href, label, section } of [
    {
        href: 'https://www.gredice.com/iskustvo-i-razine',
        label: 'Vodič kroz XP i razine',
        section: 'generalno',
    },
    {
        href: 'https://www.gredice.com/postignuca',
        label: 'Vodič kroz sva postignuća',
        section: 'postignuca',
    },
    {
        href: 'https://www.gredice.com/preporuke',
        label: 'Vodič kroz preporuke',
        section: 'preporuke',
    },
]) {
    test(`the ${section} section opens its guide from the help medallion beside the close one`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await mount(<OverviewModalStory section={section} />);

        const dialog = page.getByRole('dialog', { name: 'Profil' });
        const help = dialog.getByRole('link', {
            name: `${label} (otvara se u novoj kartici)`,
        });
        await expect(help).toHaveAttribute('href', href);
        await expect(help).toHaveAttribute('target', '_blank');
        await expect(help).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(help).toHaveAttribute('title', label);
        // The guide is no longer an inline link in the section.
        await expect(
            dialog.locator(`a[href="${href}"]:not([data-game-modal-help])`),
        ).toHaveCount(0);

        // A matching pair of 44 px medallions in the top right corner,
        // read once the dialog has popped open.
        await settleMotion(dialog);
        const close = dialog.getByRole('button', { name: 'Zatvori' });
        const [helpBox, closeBox, dialogBox] = await Promise.all([
            help.boundingBox(),
            close.boundingBox(),
            dialog.boundingBox(),
        ]);
        if (!helpBox || !closeBox || !dialogBox) {
            throw new Error('Expected the help and close medallions');
        }
        expect(helpBox.width).toBe(44);
        expect(helpBox.height).toBe(44);
        expect(closeBox.width).toBe(44);
        expect(helpBox.y).toBe(closeBox.y);
        expect(closeBox.x - (helpBox.x + helpBox.width)).toBe(0);
        expect(
            dialogBox.x + dialogBox.width - (closeBox.x + closeBox.width),
        ).toBeLessThan(8);
        expect(closeBox.y - dialogBox.y).toBeLessThan(8);
    });
}

test('the help medallion sits in the corner of the phone bottom sheet', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mount(<OverviewModalStory section="postignuca" />);

    const dialog = page.getByRole('dialog', { name: 'Profil' });
    const help = dialog.getByRole('link', {
        name: 'Vodič kroz sva postignuća (otvara se u novoj kartici)',
    });
    await expect(help).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Zatvori' })).toHaveCount(
        0,
    );
    await settleMotion(dialog);
    const [helpBox, dialogBox, contentBox] = await Promise.all([
        help.boundingBox(),
        dialog.boundingBox(),
        dialog.locator('[data-modal-scroll-content] > *').first().boundingBox(),
    ]);
    if (!helpBox || !dialogBox || !contentBox) {
        throw new Error('Expected the help medallion and the sheet content');
    }
    expect(
        dialogBox.x + dialogBox.width - (helpBox.x + helpBox.width),
    ).toBeLessThan(8);
    expect(helpBox.y - dialogBox.y).toBeLessThan(8);
    // The content starts below it.
    expect(contentBox.y).toBeGreaterThanOrEqual(helpBox.y + helpBox.height);
});
