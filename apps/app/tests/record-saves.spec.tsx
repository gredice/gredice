import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { AutomationEditorHarness } from '../playwright/AutomationEditorHarness';
import { CmsPageEditorHarness } from '../playwright/CmsPageEditorHarness';
import {
    asksOnClosing,
    savesOf,
    setServer,
    waitPastAutosave,
} from './recordEditor';

for (const { name, editor, openField, value } of [
    {
        name: 'automation',
        editor: <AutomationEditorHarness />,
        openField: async (page: Page) => {
            await page.getByRole('button', { name: 'Detalji' }).click();
            return page.getByLabel('Opis');
        },
        value: 'description',
    },
    {
        name: 'content page',
        editor: <CmsPageEditorHarness />,
        openField: async (page: Page) => page.getByLabel('Meta opis'),
        value: 'metaDescription',
    },
]) {
    test.describe(`an open ${name}`, () => {
        test('sends the last words when a link leaves it', async ({
            mount,
            page,
        }) => {
            const component = await mount(editor);
            const field = await openField(page);

            await field.fill('Zadnje riječi');
            await component.unmount();
            const saves = await savesOf(page);
            expect(saves.map(({ values }) => values[value])).toEqual([
                'Zadnje riječi',
            ]);

            await waitPastAutosave(page);
            expect(await savesOf(page)).toHaveLength(1);
        });

        test('sends nothing when a link leaves it unchanged', async ({
            mount,
            page,
        }) => {
            const component = await mount(editor);
            await expect(await openField(page)).toBeVisible();

            await component.unmount();
            await waitPastAutosave(page);
            expect(await savesOf(page)).toHaveLength(0);
        });

        test('stores text taken back while it is being saved', async ({
            mount,
            page,
        }) => {
            const component = await mount(editor);
            const field = await openField(page);
            const loaded = await field.inputValue();
            await setServer(page, { 'save-waits': 'yes' });

            await field.fill('Zadnje riječi');
            await expect.poll(async () => (await savesOf(page)).length).toBe(1);
            await field.fill(loaded);
            expect(await asksOnClosing(page)).toBe(true);

            await component.unmount();
            await setServer(page, { 'save-waits': null });
            await page.evaluate(() =>
                window.dispatchEvent(new Event('save-answered')),
            );
            await expect
                .poll(async () =>
                    (await savesOf(page)).map(({ values }) => values[value]),
                )
                .toEqual(['Zadnje riječi', loaded]);
        });

        test('asks before the tab closes until the last words are saved', async ({
            mount,
            page,
        }) => {
            await mount(editor);
            const field = await openField(page);
            expect(await asksOnClosing(page)).toBe(false);

            await setServer(page, { 'save-waits': 'yes' });
            await field.fill('Zadnje riječi');
            expect(await asksOnClosing(page)).toBe(true);
            await expect.poll(async () => (await savesOf(page)).length).toBe(1);
            expect(await asksOnClosing(page)).toBe(true);

            await page.evaluate(() =>
                window.dispatchEvent(new Event('save-answered')),
            );
            await expect.poll(() => asksOnClosing(page)).toBe(false);
        });
    });
}
