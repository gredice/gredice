import { expect, test } from '@playwright/experimental-ct-react';
import { FilterInputHarness } from '../playwright/FilterInputHarness';

test('clearing a submitted search empties the text and the filter', async ({
    mount,
    page,
}) => {
    await mount(<FilterInputHarness />);
    const search = page.getByPlaceholder('Pretraži...');
    const filter = page.getByRole('status');

    await search.fill('mrkva');
    await expect(filter).toHaveText('bez filtra');
    await search.press('Enter');
    await expect(filter).toHaveText('q=mrkva');
    await expect(search).toHaveValue('mrkva');

    await page.getByRole('button', { name: 'Očisti pretragu' }).click();
    await expect(filter).toHaveText('bez filtra');
    await expect(search).toHaveValue('');

    await search.fill('rajčica');
    await page.getByRole('button', { name: 'Pretraga' }).click();
    await expect(search).toHaveValue('rajčica');
    await expect(filter).toHaveText('q=raj%C4%8Dica');
});

test('clearing an instant search empties the text and the filter', async ({
    mount,
    page,
}) => {
    await mount(<FilterInputHarness instant />);
    const search = page.getByPlaceholder('Pretraži...');
    const filter = page.getByRole('status');

    await search.fill('mrkva');
    await expect(filter).toHaveText('q=mrkva');

    await page.getByRole('button', { name: 'Očisti pretragu' }).click();
    await expect(filter).toHaveText('bez filtra');
    await expect(search).toHaveValue('');
});

for (const keepsOldAnswers of [false, true]) {
    test(`an instant search keeps every letter while the page answers late${keepsOldAnswers ? ', also when old answers still arrive' : ''}`, async ({
        mount,
        page,
    }) => {
        await mount(
            <FilterInputHarness
                instant
                answerTime={300}
                keepsOldAnswers={keepsOldAnswers}
            />,
        );
        const search = page.getByPlaceholder('Pretraži...');
        const filter = page.getByRole('status');
        const clear = page.getByRole('button', { name: 'Očisti pretragu' });
        await expect(clear).toHaveCount(0);

        await search.pressSequentially('garden', { delay: 100 });
        await expect(search).toHaveValue('garden');
        await expect(clear).toBeVisible();
        await expect(filter).toHaveText('q=garden');

        // Enter must not put back an older text.
        await search.pressSequentially('i');
        await search.press('Enter');
        await expect(filter).toHaveText('q=gardeni');
        await expect(search).toHaveValue('gardeni');

        await clear.click();
        await expect(search).toHaveValue('');
        await expect(clear).toHaveCount(0);
        await expect(filter).toHaveText('bez filtra');
        await expect(search).toHaveValue('');
    });
}

test('a letter removed before its answer stays removed', async ({
    mount,
    page,
}) => {
    await mount(<FilterInputHarness instant answerTime={300} />);
    const search = page.getByPlaceholder('Pretraži...');

    await search.fill('g');
    await expect(page.getByRole('status')).toHaveText('q=g');
    await search.pressSequentially('a');
    await search.press('Backspace');

    await expect(page.getByTestId('answers')).toHaveText('q=g q=ga q=g');
    await expect(search).toHaveValue('g');
});

test('a search that another filter overtakes is asked for again', async ({
    mount,
    page,
}) => {
    await mount(<FilterInputHarness instant answerTime={1000} />);
    const search = page.getByPlaceholder('Pretraži...');

    await search.pressSequentially('garden');
    await page.getByRole('button', { name: 'Isključene' }).click();

    await expect(page.getByTestId('answers')).toHaveText(
        'status=off status=off&q=garden',
    );
    await expect(search).toHaveValue('garden');
});

test('an instant search follows Back and links', async ({ mount, page }) => {
    await mount(<FilterInputHarness instant answerTime={300} />);
    const search = page.getByPlaceholder('Pretraži...');
    const filter = page.getByRole('status');
    const view = page.getByRole('button', { name: 'Prikaz „gar”' });
    const back = page.getByRole('button', { name: 'Natrag' });

    await search.pressSequentially('garden');
    await expect(filter).toHaveText('q=garden');
    // The same text was typed on the way, but this time it is a link.
    await view.click();
    await expect(filter).toHaveText('q=gar');
    await expect(search).toHaveValue('gar');

    await back.click();
    await expect(filter).toHaveText('q=garden');
    await expect(search).toHaveValue('garden');
});

test('Back wins over an instant search that is still on its way', async ({
    mount,
    page,
}) => {
    await mount(<FilterInputHarness instant answerTime={1000} />);
    const search = page.getByPlaceholder('Pretraži...');

    await page.getByRole('button', { name: 'Prikaz „gar”' }).click();
    await expect(search).toHaveValue('gar');
    await search.fill('rajčica');
    await page.getByRole('button', { name: 'Natrag' }).click();

    await expect(page.getByRole('status')).toHaveText('bez filtra');
    await expect(search).toHaveValue('');
    await expect(page.getByTestId('answers')).toHaveText('q=gar');
});
