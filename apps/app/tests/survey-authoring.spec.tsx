import { expect, test } from '@playwright/experimental-ct-react';
import { SurveyDefinitionForm } from '../app/admin/surveys/SurveyDefinitionForm';
import { SurveySendPanel } from '../app/admin/surveys/SurveySendPanel';

test('audience edits invalidate the confirmation and sending requires a channel', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 470, height: 780 });
    const component = await mount(
        <main className="p-6">
            <SurveySendPanel
                survey={{
                    id: 'local',
                    key: 'local',
                    title: 'Zadovoljstvo dostavom',
                    activeVersionId: 'v2',
                }}
            />
        </main>,
    );
    const preview = component.getByRole('button', {
        name: 'Pregledaj publiku',
    });
    await expect(preview).toBeDisabled();
    await component.getByPlaceholder('Ime, e-pošta ili ID').fill('Ana');
    await component.getByRole('button', { name: /Ana Primjer/ }).click();
    await component.getByText('E-pošta', { exact: true }).click();
    await preview.click();
    await expect(component.getByText('Dodjele · 1')).toBeVisible();
    await expect(
        component.getByRole('button', { name: 'Potvrdi i pošalji' }),
    ).toBeEnabled();
    await component.locator('textarea').fill('racun-2');
    await expect(component.getByText('Dodjele · 1')).toHaveCount(0);
    await component.getByText('E-pošta', { exact: true }).click();
    await component
        .getByText('Obavijest u aplikaciji', { exact: true })
        .click();
    await expect(preview).toBeDisabled();
    await expect(component.getByRole('alert')).toBeVisible();
    await component
        .getByText('Obavijest u aplikaciji', { exact: true })
        .click();
    await preview.click();
    await component.getByRole('button', { name: 'Potvrdi i pošalji' }).click();
    await expect(component.getByText('Potvrđeno slanje.')).toBeVisible();
    await expect(
        component.getByRole('button', { name: 'Novo slanje' }),
    ).toBeVisible();
});
test('failed save preserves unsaved draft and preview', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 1024, height: 810 });
    const component = await mount(
        <main className="mx-auto max-w-xl p-6">
            <SurveyDefinitionForm />
        </main>,
    );
    await component.locator('[name=key]').fill('local');
    await component.locator('[name=title]').fill('Dostava');
    await component
        .locator('[name=introTitle]')
        .fill('Kako su prošle dostave?');
    await component
        .locator('[name=introDescription]')
        .fill('Tvoj odgovor vidi tim Gredica.');
    await component.getByRole('button', { name: 'Spremi nacrt' }).click();
    await expect(component.getByText('Nacrt nije spremljen.')).toBeVisible({
        timeout: 3000,
    });
    await expect(component.locator('[name=title]')).toHaveValue('Dostava');
    await expect(component.locator('[name=introTitle]')).toHaveValue(
        'Kako su prošle dostave?',
    );
    await component.getByRole('button', { name: 'Pregledaj promjene' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Kako su prošle dostave?')).toBeVisible({
        timeout: 3000,
    });
    await dialog.getByRole('radio').nth(5).check();
    await dialog.getByRole('button', { name: 'Računalo' }).click();
    await expect(dialog.getByRole('radio').nth(5)).toBeChecked();
});
