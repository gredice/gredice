import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import { SavedDetailsHarness } from '../playwright/SavedDetailsHarness';

const bedId = (page: Page) => page.getByLabel('Fizička oznaka');
const details = (page: Page) => page.getByRole('button', { name: 'Detalji' });
const heading = (page: Page, name: string) =>
    page.getByRole('heading', { name, includeHidden: true });

/** Answers every save of the id and lists what was sent. */
async function answerIds(page: Page, isAccepted: () => boolean = () => true) {
    const sent: (string | null)[] = [];
    await page.route('**/raised-bed-id-test-action', async (route) => {
        const [, physicalId] = route.request().postDataJSON();
        sent.push(physicalId);
        await route.fulfill({ status: isAccepted() ? 200 : 500, json: null });
    });
    return sent;
}

for (const { device, width, height } of [
    { device: 'phone', width: 390, height: 844 },
    { device: 'tablet', width: 820, height: 1180 },
    { device: 'desktop', width: 1280, height: 900 },
]) {
    test(`leaving the bed id on a ${device} does not undo a colleague's change`, async ({
        mount,
        page,
    }) => {
        await page.setViewportSize({ width, height });
        const sent = await answerIds(page);
        const component = await mount(
            <SavedDetailsHarness physicalId={null} />,
        );
        const isInSheet = device !== 'desktop';

        if (isInSheet) await details(page).click();
        await expect(bedId(page)).toHaveValue('');
        if (isInSheet) {
            await page.getByRole('button', { name: 'Zatvori detalje' }).click();
            await expect(bedId(page)).toBeHidden();
        }
        await component.update(<SavedDetailsHarness physicalId="12" />);
        await expect(heading(page, 'Gredica 12')).toBeAttached();
        if (isInSheet) await details(page).click();

        await expect(bedId(page)).toHaveValue('12');
        await bedId(page).focus();
        await bedId(page).blur();
        await bedId(page).fill('14');
        await bedId(page).blur();
        await expect.poll(() => sent).toEqual(['14']);
    });
}

test('a bed id that was not saved is reported and sent again', async ({
    mount,
    page,
}) => {
    let isAccepted = false;
    const sent = await answerIds(page, () => isAccepted);
    await mount(<SavedDetailsHarness physicalId="12" />);
    const refusal = page.getByRole('alert');

    await bedId(page).fill('14');
    await bedId(page).blur();
    await expect(refusal).toHaveText(
        'Promjena nije spremljena. Pokušaj ponovno.',
    );
    await expect(bedId(page)).toHaveValue('14');

    isAccepted = true;
    await bedId(page).focus();
    await bedId(page).blur();
    await expect(refusal).toHaveCount(0);
    expect(sent).toEqual(['14', '14']);
});

test('a bed id that was not saved stays when a colleague changes it', async ({
    mount,
    page,
}) => {
    let isAccepted = false;
    const sent = await answerIds(page, () => isAccepted);
    const component = await mount(<SavedDetailsHarness physicalId="12" />);
    const refusal = page.getByRole('alert');

    await bedId(page).fill('14');
    await bedId(page).blur();
    await expect(refusal).toHaveCount(1);
    await component.update(<SavedDetailsHarness physicalId="13" />);
    await expect(heading(page, 'Gredica 13')).toBeVisible();
    await expect(bedId(page)).toHaveValue('14');

    isAccepted = true;
    await bedId(page).focus();
    await bedId(page).blur();
    await expect(refusal).toHaveCount(0);
    expect(sent).toEqual(['14', '14']);
});

test('a space typed after the bed id does not count as a change', async ({
    mount,
    page,
}) => {
    const sent = await answerIds(page);
    const component = await mount(<SavedDetailsHarness physicalId="12" />);

    await bedId(page).fill('12 ');
    await bedId(page).blur();
    await expect(bedId(page)).toHaveValue('12');
    await component.update(<SavedDetailsHarness physicalId="13" />);
    await expect(bedId(page)).toHaveValue('13');
    await bedId(page).fill(' 14 ');
    await bedId(page).blur();

    await expect.poll(() => sent).toEqual(['14']);
});

test('an emptied bed id removes the stored one', async ({ mount, page }) => {
    const sent = await answerIds(page);
    await mount(<SavedDetailsHarness physicalId="12" />);

    await bedId(page).fill('  ');
    await bedId(page).blur();

    await expect.poll(() => sent).toEqual([null]);
});

test('a bed id typed while the page loads again stays', async ({
    mount,
    page,
}) => {
    const sent = await answerIds(page);
    const component = await mount(<SavedDetailsHarness physicalId="12" />);

    await bedId(page).fill('14');
    await component.update(<SavedDetailsHarness physicalId="13" />);
    await expect(heading(page, 'Gredica 13')).toBeVisible();
    await expect(bedId(page)).toHaveValue('14');
    await bedId(page).blur();

    await expect.poll(() => sent).toEqual(['14']);
});

test('the garden switch follows a change made elsewhere', async ({
    mount,
    page,
}) => {
    const component = await mount(<SavedDetailsHarness physicalId="12" />);
    const visibility = page.getByRole('switch', {
        name: 'Public garden visibility',
    });

    await expect(visibility).not.toBeChecked();
    await component.update(<SavedDetailsHarness isPublic physicalId="12" />);
    await expect(visibility).toBeChecked();
});

for (const { end, message } of [
    { end: 'refused', message: 'Garden not found.' },
    { end: 'lost', message: 'Promjena nije spremljena. Pokušaj ponovno.' },
]) {
    test(`a ${end} garden switch goes back and says why`, async ({
        mount,
        page,
    }) => {
        await page.route('**/garden-visibility-test-action', (route) =>
            end === 'lost'
                ? route.abort()
                : route.fulfill({ json: { success: false, message } }),
        );
        await mount(<SavedDetailsHarness physicalId="12" />);
        const visibility = page.getByRole('switch', {
            name: 'Public garden visibility',
        });

        await visibility.click();
        await expect(page.getByText(message)).toBeVisible();
        await expect(visibility).not.toBeChecked();
        await expect(bedId(page)).toBeVisible();
    });
}

test('the garden switch opens the sign-in page after the sign-in has ended', async ({
    mount,
    page,
}) => {
    await page.route('**/garden-visibility-test-action', (route) =>
        route.fulfill({ status: 401, json: null }),
    );
    await mount(<SavedDetailsHarness physicalId="12" />);

    await page
        .getByRole('switch', { name: 'Public garden visibility' })
        .click();

    await expect(
        page.getByText('Next.js: NEXT_HTTP_ERROR_FALLBACK;401'),
    ).toBeVisible();
});
