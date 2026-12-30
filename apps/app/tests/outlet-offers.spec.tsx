import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { AdminPagesHarness } from '../playwright/AdminPagesHarness';
import { OutletFieldsHydrationHarness } from '../playwright/OutletFieldsHydrationHarness';

test.use({ timezoneId: 'Europe/Zagreb' });

const calls = (page: Page) =>
    page.evaluate(() =>
        JSON.parse(document.documentElement.dataset.outletCalls ?? '[]'),
    );

test('an offer shows and sends its times on the Zagreb clock', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-12-28T07:00:00Z'));
    await mount(<AdminPagesHarness page="outletEdit" />);
    const start = page.getByLabel('Početak ponude');
    const end = page.getByLabel('Kraj ponude');

    await expect(start).toHaveValue('2026-12-28T08:00');
    await expect(end).toHaveValue('2027-07-01T08:00');
    await end.fill('2027-01-04T08:00');
    await expect(
        page.getByText('Kraj ponude je za 7 dana od sada.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Spremi promjene' }).click();

    expect(await calls(page)).toEqual([
        [
            'update',
            7,
            expect.objectContaining({
                startAt: '2026-12-28T07:00:00.000Z',
                endAt: '2027-01-04T07:00:00.000Z',
            }),
        ],
    ]);
});

test('a new offer starts now and ends in seven days', async ({
    mount,
    page,
}) => {
    await page.clock.setFixedTime(new Date('2026-12-28T07:00:00Z'));
    await mount(<AdminPagesHarness page="outletCreate" />);

    await expect(page.getByLabel('Početak ponude')).toHaveValue(
        '2026-12-28T08:00',
    );
    await expect(page.getByLabel('Kraj ponude')).toHaveValue(
        '2027-01-04T08:00',
    );
    await expect(
        page.getByText('Kraj ponude je za 7 dana od sada.'),
    ).toBeVisible();
});

test('fields rendered in UTC show the Zagreb time without a mismatch', async ({
    mount,
    page,
}) => {
    // Render outside Playwright's component transform, which replaces JSX.
    const markup = execFileSync(
        process.execPath,
        [
            '--import',
            'tsx',
            '--input-type=module',
            '--eval',
            `
                import * as React from 'react';
                import { renderToString } from 'react-dom/server';
                import { OutletOfferFormFields } from './app/admin/outlet/OutletOfferFormFields.tsx';
                import { outletFieldsProps } from './playwright/outletFieldsProps.ts';
                globalThis.React = React; // tsx compiles JSX to React.createElement
                process.stdout.write(renderToString(
                    React.createElement(OutletOfferFormFields, outletFieldsProps),
                ));
            `,
        ],
        {
            cwd: new URL('../', import.meta.url),
            encoding: 'utf8',
            env: { ...process.env, TZ: 'UTC' },
        },
    );
    expect(markup).toContain('Kraj ponude je za 7 dana od sada.');

    // The browser takes over two hours later.
    await page.clock.setFixedTime(new Date('2026-12-28T09:00:00Z'));
    await mount(<OutletFieldsHydrationHarness markup={markup} />);

    await expect(page.getByLabel('Početak ponude')).toHaveValue(
        '2026-12-28T08:00',
    );
    await expect(
        page.getByText('Kraj ponude je za 6 dana i 22 sata od sada.'),
    ).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute(
        'data-hydration-error',
    );
});

test('a double click saves the offer once and shows progress', async ({
    mount,
    page,
}) => {
    await mount(<AdminPagesHarness page="outletEdit" />);

    await page.getByRole('button', { name: 'Spremi promjene' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Spremanje…' }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Spremi promjene' }),
    ).toBeEnabled();
    expect(await calls(page)).toHaveLength(1);
});

for (const [label, pendingLabel, call] of [
    ['Dupliciraj', 'Dupliciranje…', ['duplicate', 7]],
    ['Objavi', 'Spremanje…', ['status', 7, 'published']],
    ['Zatvori', 'Spremanje…', ['status', 7, 'closed']],
] as const) {
    test(`a double click on "${label}" runs it once and shows progress`, async ({
        mount,
        page,
    }) => {
        await mount(<AdminPagesHarness page="outletOffer" />);

        await page.getByRole('button', { name: label }).dblclick();
        await expect(
            page.getByRole('button', { name: pendingLabel }),
        ).toBeDisabled();
        await expect(page.getByRole('button', { name: label })).toBeEnabled();
        expect(await calls(page)).toEqual([call]);
    });
}

for (const name of ['outletCreate', 'outletEdit', 'outletOffer'] as const) {
    test(`the breadcrumb arrow on ${name} opens its menu and stays`, async ({
        mount,
        page,
    }) => {
        await mount(<AdminPagesHarness page={name} />);
        const location = page.url();

        await page
            .getByRole('button', { name: 'Prikaži podizbornik za Outlet' })
            .click();
        await expect(
            page.getByRole('menuitem', { name: 'Zalihe' }),
        ).toBeVisible();
        expect(page.url()).toBe(location);
        await expect(page.locator('a button')).toHaveCount(0);
    });
}

for (const name of ['outletCreate', 'outletEdit'] as const) {
    test(`leaving ${name} asks first and keeps the text`, async ({
        mount,
        page,
    }) => {
        await page.route('**/admin/inventory', (route) =>
            route.fulfill({ contentType: 'text/html', body: 'Popis zaliha' }),
        );
        const prompts: string[] = [];
        page.on('dialog', async (dialog) => {
            prompts.push(dialog.message());
            await dialog.dismiss();
        });
        await mount(<AdminPagesHarness page={name} />);
        const notes = page.getByLabel('Interne napomene');
        const original = await notes.inputValue();
        const menuLink = page.getByRole('link', { name: 'Zalihe' });

        await notes.fill('Zadnje sadnice');
        await menuLink.click();
        await page.getByRole('link', { name: 'Odustani' }).click();
        expect(prompts).toEqual([
            'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
            'Imaš nespremljene promjene. Želiš li napustiti stranicu i odbaciti ih?',
        ]);
        await expect(notes).toHaveValue('Zadnje sadnice');

        await notes.fill(original);
        await menuLink.click();
        await expect(page.getByText('Popis zaliha')).toBeVisible();
        expect(prompts).toHaveLength(2);
    });
}
