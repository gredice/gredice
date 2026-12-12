import { expect, test } from '@playwright/experimental-ct-react';
import { FinanceRecordHeader } from '../app/admin/billing/FinanceRecordHeader';
import { FeedbackRow } from '../app/admin/feedback/FeedbackRow';
import { ListPager } from '../components/admin/ListPager';
import { DirectoriesHarness } from '../playwright/DirectoriesHarness';
import { KnownPages } from '../src/KnownPages';

test('phone directory searches category and type names without diacritics and restores the list', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const component = await mount(<DirectoriesHarness />);
    const input = component.getByRole('searchbox');
    await expect(
        component.getByRole('link', { name: 'Stranice' }),
    ).toHaveAttribute('href', KnownPages.CmsPages);
    await expect(
        component.getByRole('link', { name: 'Za pregled (5)' }),
    ).toHaveAttribute('href', '/admin/cms/pages?state=in-review');
    await input.fill('vocke');
    await expect(component.getByRole('listitem')).toHaveCount(2);
    await input.fill('vocke dubriva');
    await expect(page).toHaveURL(/q=vocke\+dubriva/);
    await expect(component.getByRole('status')).toHaveText('Vrste zapisa: 1');
    await expect(component.getByRole('listitem')).toHaveCount(1);
    await expect(
        component.getByRole('link', { name: 'Gnojiva i đubriva' }),
    ).toHaveAttribute('href', '/admin/directories/fertilizer');
    await input.fill('nema rezultata');
    await component.getByRole('button', { name: 'Očisti pretragu' }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    expect(new URL(page.url()).searchParams.has('q')).toBe(false);
    await expect(component.getByRole('listitem')).toHaveCount(2);
});

test('associated offer returns to the source payment list and page', async ({
    mount,
}) => {
    const params = {
        q: 'Ime & prezime',
        status: 'completed',
        from: '2026-03-01..2026-03-30',
        page: '2',
        list: 'transactions',
    };
    const component = await mount(
        <FinanceRecordHeader
            kind="invoices"
            reference="Ponuda 27"
            status="paid"
            params={params}
        />,
    );
    await expect(
        component.getByRole('link', { name: /Transakcije/ }),
    ).toHaveAttribute(
        'href',
        '/admin/transactions?q=Ime+%26+prezime&page=2&status=completed&from=2026-03-01..2026-03-30',
    );
    await expect(component.getByText('Plaćena')).toBeVisible();
});

test('previous page retains filters and last page disables next', async ({
    mount,
}) => {
    const component = await mount(
        <ListPager
            path={KnownPages.Feedback}
            query={{ topic: 'Tehnički problem', score: '-1', page: 2 }}
            hasNext={false}
        />,
    );
    await expect(
        component.getByRole('link', { name: 'Prethodna' }),
    ).toHaveAttribute(
        'href',
        '/admin/feedback?topic=Tehni%C4%8Dki+problem&score=-1',
    );
    await expect(
        component.getByRole('button', { name: 'Sljedeća' }),
    ).toBeDisabled();
});

test('phone feedback keeps the full comment visible and wraps technical details on demand', async ({
    mount,
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const comment = 'Nisam uspjela otvoriti gredicu. '.repeat(7).trim();
    const reference = 'a'.repeat(170);
    const feedback = {
        id: 'feedback-1',
        topic: 'Vrt',
        score: '-1',
        comment,
        data: { reference, details: { view: 'Moje gredice' } },
        createdAt: new Date(2026, 10, 29, 13, 30),
    };
    const row = await mount(<FeedbackRow feedback={feedback} />);
    await expect(row.getByText('Negativna (−1)')).toBeVisible();
    await expect(row.getByText(comment)).toBeVisible();
    await expect(row.getByText(reference)).toBeHidden();
    await row.getByText('Tehnički podaci').click();
    await expect(row.getByText(reference)).toBeVisible();
    await expect(row.getByText(/Moje gredice/)).toBeVisible();
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await row.update(
        <FeedbackRow feedback={{ ...feedback, score: '0', data: null }} />,
    );
    await expect(row.getByText('Neutralna (0)')).toBeVisible();
    await expect(row.getByText('Tehnički podaci')).toHaveCount(0);
    await row.update(<FeedbackRow feedback={{ ...feedback, score: null }} />);
    await expect(row.getByText('Bez ocjene')).toBeVisible();
});
