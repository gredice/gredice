import { expect, test } from '@playwright/experimental-ct-react';
import { NumberInputHarness } from '../playwright/NumberInputHarness';

test('plus and minus save the number without a rounding error', async ({
    mount,
    page,
}) => {
    await mount(<NumberInputHarness value="1.1" />);
    const field = page.getByRole('textbox', { name: 'Razmak' });
    const plus = page.getByRole('button', { name: 'Povećaj' });
    const saved = page.locator('output');

    await expect(page.getByText('cm', { exact: true })).toBeVisible();
    await expect(field).toHaveAttribute('inputmode', 'decimal');
    await plus.click();
    await plus.click();
    await expect(field).toHaveValue('1.3');
    await page.getByRole('button', { name: 'Smanji' }).click();
    await expect(field).toHaveValue('1.2');
    await expect(saved).toHaveText('["1.2","1.3","1.2"]');
});

test('a decimal comma is saved as a point', async ({ mount, page }) => {
    await mount(<NumberInputHarness value={null} />);
    const field = page.getByRole('textbox', { name: 'Razmak' });

    await field.fill('-1,5');
    await field.blur();

    await expect(field).toHaveValue('-1.5');
    await expect(page.locator('output')).toHaveText('["-1.5"]');
});

test('text that is not a number is reported at the field and not saved', async ({
    mount,
    page,
}) => {
    await mount(<NumberInputHarness value="5" />);
    const field = page.getByRole('textbox', { name: 'Razmak' });
    const error = page.getByRole('alert');
    const saved = page.locator('output');

    await field.fill('pet');
    await expect(error).toHaveCount(0);
    await field.blur();
    await expect(error).toHaveText(
        'Upiši broj, npr. 12 ili 1,5. Vrijednost nije spremljena.',
    );
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(/Upiši broj/);
    await page.getByRole('button', { name: 'Povećaj' }).click();
    await expect(field).toHaveValue('pet');
    await expect(saved).toHaveText('[]');

    await field.fill('6');
    await expect(error).toHaveCount(0);
    await field.blur();
    await expect(saved).toHaveText('["6"]');
});

test('an emptied field is saved as empty', async ({ mount, page }) => {
    await mount(<NumberInputHarness value="5" />);
    const field = page.getByRole('textbox', { name: 'Razmak' });

    await field.fill('');
    await field.blur();

    await expect(page.locator('output')).toHaveText('[null]');
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the loaded number can be put back before the page refreshes', async ({
    mount,
    page,
}) => {
    await mount(<NumberInputHarness value="5" />);
    const field = page.getByRole('textbox', { name: 'Razmak' });

    await page.getByRole('button', { name: 'Povećaj' }).click();
    await field.fill('5');
    await field.blur();

    await expect(page.locator('output')).toHaveText('["6","5"]');
});

for (const value of [null, '1,5', 'oko 10']) {
    test(`leaving an untouched field saves nothing: ${value}`, async ({
        mount,
        page,
    }) => {
        await mount(<NumberInputHarness value={value} />);
        const field = page.getByRole('textbox', { name: 'Razmak' });

        await field.focus();
        await field.blur();

        await expect(field).toHaveValue(value ?? '');
        await expect(page.locator('output')).toHaveText('[]');
        await expect(page.getByRole('alert')).toHaveCount(0);
    });
}

test('a number inside a larger value can be emptied and filled again', async ({
    mount,
    page,
}) => {
    await mount(
        <NumberInputHarness isNested value='{"width":"5","depth":null}' />,
    );
    const width = page.getByRole('textbox').first();
    const depth = page.getByRole('textbox').last();
    const saved = page.locator('output');

    await expect(depth).toHaveValue('');
    await width.fill('');
    await width.blur();
    await expect(width).toHaveValue('');
    await page.getByRole('button', { name: 'Povećaj' }).last().click();
    await expect(depth).toHaveValue('1');
    await expect(saved).toHaveText(
        JSON.stringify([
            '{"width":null,"depth":null}',
            '{"width":null,"depth":"1"}',
        ]),
    );
});
