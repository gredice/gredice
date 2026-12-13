import { expect, test } from '@playwright/experimental-ct-react';
import { KnowledgeDraftHarness } from '../../../playwright/KnowledgeDraftHarness';

test('a blank editor focuses the title and leaves the body ready for a template or text', async ({
    mount,
    page,
}) => {
    const saves: string[] = [];
    const component = await mount(
        <KnowledgeDraftHarness
            save={async (title) => {
                saves.push(title);
                return true;
            }}
        />,
    );
    const title = page.getByLabel('Naslov', { exact: true });
    await expect(title).toBeFocused();
    expect(saves).toEqual([]);
    await title.fill('Dogovor');
    await component.getByRole('button', { name: 'Sastanak' }).click();
    await expect(title).toHaveValue('Dogovor');
    await expect(
        component.getByRole('heading', { name: 'Sudionici' }),
    ).toBeVisible();
    await expect(
        component.getByRole('button', { name: 'Sastanak' }),
    ).toHaveCount(0);
    page.on('dialog', (dialog) => {
        throw new Error(dialog.message());
    });
    await component.getByRole('link', { name: 'Druga stranica' }).click();
    await expect(component.locator('output')).toHaveText('Otvoreno');
    expect(saves).toEqual(['Dogovor']);
});

test('failed navigation saves keep the draft, retry once, and pending comments block programmatic navigation', async ({
    mount,
    page,
}) => {
    let attempts = 0;
    const component = await mount(
        <KnowledgeDraftHarness save={async () => ++attempts > 1} />,
    );
    const title = page.getByLabel('Naslov', { exact: true });
    await title.fill('Nacrt');
    const link = component.getByRole('link', { name: 'Druga stranica' });
    await link.click();
    await expect(component.locator('output')).toHaveText('Greška');
    await expect(title).toHaveValue('Nacrt');
    await link.click();
    await expect(component.locator('output')).toHaveText('Otvoreno');
    expect(attempts).toBe(2);
    await component.getByRole('button', { name: 'Komentar' }).click();
    await component.getByRole('button', { name: 'Dalje' }).click();
    await expect(component.locator('output')).toHaveText('Blokirano');
    await component.getByRole('button', { name: 'Komentar' }).click();
    await component.getByRole('button', { name: 'Dalje' }).click();
    await expect(component.locator('output')).toHaveText('Nastavak');
});

test('a document leave guard only sees one uncancelled click after a save', async ({
    mount,
    page,
}) => {
    const component = await mount(
        <KnowledgeDraftHarness save={async () => true} />,
    );
    await page.evaluate(() => {
        let count = 0;
        document.addEventListener(
            'click',
            (event) => {
                if (
                    !event.defaultPrevented &&
                    event.target instanceof HTMLAnchorElement
                ) {
                    document.body.dataset.prompts = String(++count);
                    event.preventDefault();
                    event.stopPropagation();
                }
            },
            true,
        );
    });
    await page.getByLabel('Naslov', { exact: true }).fill('Nacrt');
    await component.getByRole('link', { name: 'Druga stranica' }).click();
    await expect(page.locator('[data-knowledge-draft]')).toHaveCount(0);
    await expect(page.locator('body')).toHaveAttribute('data-prompts', '1');
    await expect(component.locator('output')).toBeEmpty();
});
