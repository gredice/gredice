import type { KnowledgeItem, KnowledgeSave } from '@gredice/storage/knowledge';
import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { DatabaseWorkspace } from './DatabaseWorkspace';

const parent: KnowledgeItem = {
    id: 'db',
    kind: 'archive',
    title: 'Sezona',
    version: 4,
    sectionId: 'demo',
    fields: {},
    parentId: null,
    position: 0,
    body: '',
    tags: [],
    updatedAt: new Date(),
    updatedBy: 'test',
    trashedAt: null,
};
const row = (id: string, title: string, status: string) => ({
    ...parent,
    id,
    parentId: 'db',
    title,
    fields: {
        properties: { Naziv: title, Količina: '3', Status: status },
    },
});
const props = {
    parent,
    preferenceScope: 'ana',
    initialRows: [row('one', 'Sjetva', 'Novo'), row('two', 'Sadnja', 'Gotovo')],
    base: '/admin/knowledge' as const,
    canEdit: true,
    today: '2026-04-02',
    relations: [],
    async saveAction(input: KnowledgeSave) {
        return {
            ok: true as const,
            item: { ...parent, ...input, id: 'new', version: 1 },
        };
    },
    async trashAction() {
        return { ok: true as const, item: parent };
    },
};
const recordDialog = (page: Page) =>
    page.getByRole('dialog', { name: 'Novi zapis' });
const question = (page: Page) =>
    page.getByRole('alertdialog', { name: 'Odbaciti nespremljene promjene?' });
const staysOnPage = (page: Page) =>
    page.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
    });

for (const [screen, width, height] of [
    ['a computer', 1280, 720],
    ['a phone', 360, 740],
] as const) {
    test(`closing a typed record on ${screen} asks first, and staying keeps the text`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        const saved: KnowledgeSave[] = [];
        await mount(
            <DatabaseWorkspace
                {...props}
                saveAction={async (input) => {
                    saved.push(input);
                    return props.saveAction(input);
                }}
            />,
        );
        await page.getByRole('button', { name: '+ Novi zapis' }).click();
        const title = recordDialog(page).getByLabel('Naslov zapisa');
        expect(await staysOnPage(page)).toBe(false);
        await title.fill('Berba');
        expect(await staysOnPage(page)).toBe(true);

        for (const close of [
            () => page.mouse.click(width / 2, 5),
            () => page.keyboard.press('Escape'),
        ]) {
            await close();
            await question(page)
                .getByRole('button', { name: 'Odustani' })
                .click();
            await expect(question(page)).toHaveCount(0);
            await expect(title).toHaveValue('Berba');
        }

        await page.keyboard.press('Escape');
        await question(page)
            .getByRole('button', { name: 'Odbaci', exact: true })
            .click();
        await expect(recordDialog(page)).toHaveCount(0);
        expect(saved).toEqual([]);

        await page.getByRole('button', { name: '+ Novi zapis' }).click();
        await expect(title).toHaveValue('');
        await page.keyboard.press('Escape');
        await expect(recordDialog(page)).toHaveCount(0);
        await expect(question(page)).toHaveCount(0);
    });
}

test('an untouched record closes at once, also when the view filled in a property', async ({
    mount,
    page,
}) => {
    await mount(<DatabaseWorkspace {...props} />);
    await page.getByLabel('Novi prikaz').selectOption('board');
    const dialog = recordDialog(page);
    for (const close of [
        () => page.mouse.click(5, 5),
        () => page.keyboard.press('Escape'),
        () => dialog.getByRole('button', { name: 'Zatvori' }).click(),
    ]) {
        await page.getByRole('button', { name: 'Novi zapis · Gotovo' }).click();
        await expect(dialog.getByLabel('Status', { exact: true })).toHaveValue(
            'Gotovo',
        );
        await dialog.getByLabel('Naslov zapisa').click();
        await close();
        await expect(dialog).toHaveCount(0);
        await expect(question(page)).toHaveCount(0);
    }
});

test('a property that is still being typed counts as a change', async ({
    mount,
    page,
}) => {
    await mount(<DatabaseWorkspace {...props} />);
    await page.getByRole('button', { name: '+ Novi zapis' }).click();
    const dialog = recordDialog(page);
    const amount = dialog.getByLabel('Količina', { exact: true });
    await amount.click();
    await amount.fill('12');
    await dialog.getByRole('button', { name: 'Zatvori' }).click();
    await question(page).getByRole('button', { name: 'Odustani' }).click();
    await expect(amount).toHaveText('12');

    await page.mouse.click(5, 5);
    await question(page)
        .getByRole('button', { name: 'Odbaci', exact: true })
        .click();
    await expect(dialog).toHaveCount(0);
});

test('a refused record keeps its text and still asks, a saved one closes without a question', async ({
    mount,
    page,
}) => {
    let refused = false;
    await mount(
        <DatabaseWorkspace
            {...props}
            saveAction={async (input) => {
                if (refused) return props.saveAction(input);
                refused = true;
                return { ok: false, error: 'Zapis nije spremljen.' };
            }}
        />,
    );
    await page.getByRole('button', { name: '+ Novi zapis' }).click();
    const dialog = recordDialog(page);
    await dialog.getByLabel('Naslov zapisa').fill('Berba');
    await dialog.getByRole('button', { name: 'Dodaj zapis' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('Zapis nije spremljen.');
    await page.keyboard.press('Escape');
    await question(page).getByRole('button', { name: 'Odustani' }).click();
    await expect(dialog.getByLabel('Naslov zapisa')).toHaveValue('Berba');

    await dialog.getByRole('button', { name: 'Dodaj zapis' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(question(page)).toHaveCount(0);
    await expect(
        page.getByRole('link', { name: 'Otvori zapis · Berba' }),
    ).toBeVisible();
    expect(await staysOnPage(page)).toBe(false);
});
