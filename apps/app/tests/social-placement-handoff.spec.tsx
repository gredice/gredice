import { expect, test } from '@playwright/experimental-ct-react';
import { SocialPublishingStory } from './SocialPublishingStory';

test('Story queue keeps its type across account and status links and starts a Story on mobile', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await mount(<SocialPublishingStory mode="storyQueue" />);
    const kinds = page.getByRole('navigation', { name: 'Vrsta objave' });
    await expect(kinds.getByRole('link', { name: 'Story' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await expect(kinds.getByRole('link', { name: 'Objave' })).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=2&view=queue&kind=feed',
    );
    await expect(
        kinds.getByRole('link', { name: 'Sve vrste' }),
    ).toHaveAttribute('href', '/admin/social-publishing?account=2&view=queue');
    await expect(
        page.getByRole('link', { name: /Red objava 1/ }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('link', { name: 'Povijest' })).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=2&view=history&kind=story',
    );
    await expect(page.getByText('Najava berbe')).toBeVisible();
    await expect(page.getByText('Kako beremo salatu')).toHaveCount(0);
    await expect(page.getByTitle('24 sata od objave')).toHaveCount(0);
    await page.getByRole('button', { name: /Gredice.*Instagram/ }).click();
    await expect(
        page.getByRole('menuitem', { name: /Facebook/ }),
    ).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=3&view=queue&kind=story',
    );
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Nova objava' }).click();
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('button', { name: 'Story', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByLabel('Sadržaj Storyja')).toHaveValue('');
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveCount(0);
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
});

test('feed queue excludes stories and links back to Story for the same account', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="feedQueue" />);
    const kinds = page.getByRole('navigation', { name: 'Vrsta objave' });
    await expect(kinds.getByRole('link', { name: 'Objave' })).toHaveAttribute(
        'aria-current',
        'page',
    );
    await expect(kinds.getByRole('link', { name: 'Story' })).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=2&view=queue&kind=story',
    );
    await expect(page.getByText('Kako beremo salatu')).toBeVisible();
    await expect(page.getByText('Najava berbe')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Povijest' })).toHaveAttribute(
        'href',
        '/admin/social-publishing?account=2&view=history&kind=feed',
    );
});

test('only a confirmed Story reaches estimated expiry 24 hours after publication', async ({
    mount,
    page,
}) => {
    await page.clock.install({ time: new Date('2026-12-14T12:29:00Z') });
    await mount(<SocialPublishingStory mode="storySent" />);
    const published = page
        .getByRole('listitem')
        .filter({ hasText: 'Jutarnja berba' });
    const submitted = page
        .getByRole('listitem')
        .filter({ hasText: 'Večernja berba' });
    await expect(published).toContainText('Objavljeno');
    await expect(published).toContainText('Procijenjeni istek');
    await expect(published.getByTitle('24 sata od objave')).toHaveAttribute(
        'datetime',
        '2026-12-14T12:30:00.000Z',
    );
    await expect(submitted).toContainText('Poslano');
    await expect(submitted).toContainText('Provjeri na platformi');
    await expect(submitted.getByTitle('24 sata od objave')).toHaveCount(0);
    await page.clock.fastForward(60_000);
    await expect(published).toContainText('Isteklo (procjena)');
    await expect(submitted).not.toContainText('Isteklo');
});

test('a reviewed Story opens the composer with only supported channels and the public caption', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="storyPlan" />);
    const dialog = page.getByRole('dialog');
    await expect(
        dialog.getByRole('button', { name: 'Story', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.getByLabel('Sadržaj Storyja')).toHaveValue(
        'Berba iz planera',
    );
    await expect(dialog.getByLabel('Sadržaj objave')).toHaveCount(0);
    const channels = dialog.getByRole('group', { name: 'Kanali', exact: true });
    await expect(
        channels.getByRole('button', { name: /^Instagram/ }),
    ).toBeVisible();
    await expect(
        channels.getByRole('button', { name: /^Facebook/ }),
    ).toBeVisible();
    await expect(channels.getByRole('button', { name: /^TikTok/ })).toHaveCount(
        0,
    );
    await expect(dialog).not.toContainText('Privatne bilješke');
    await expect(dialog).not.toContainText('private-photo');
    await expect(page.locator('html')).not.toHaveAttribute('data-post');
});

test('published direct Facebook Reels have a link in history even without a saved permalink', async ({
    mount,
    page,
}) => {
    await mount(<SocialPublishingStory mode="reelSent" />);
    const link = page.getByRole('link', { name: 'Otvori objavu' });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
        'href',
        'https://www.facebook.com/reel/1234567890123456/',
    );
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(
        page.getByRole('button', { name: /Pokušaj ponovno/ }),
    ).toHaveCount(0);
});
