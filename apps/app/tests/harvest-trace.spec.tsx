import { expect, test } from '@playwright/experimental-ct-react';
import { AdminPagesHarness } from '../playwright/AdminPagesHarness';

// The page renders on the server, which may run in UTC.
test.use({ timezoneId: 'UTC' });

test('a trace shows Zagreb days and changes its status once', async ({
    mount,
    page,
}) => {
    await mount(<AdminPagesHarness page="harvestTrace" />);
    await expect(
        page.getByRole('listitem').filter({ hasText: 'Sijanje' }),
    ).toContainText('28. pro 2026.');

    await page.getByRole('button', { name: 'Opozovi trag' }).dblclick();
    await expect(
        page.getByRole('button', { name: 'Spremanje…' }),
    ).toBeDisabled();
    await expect(
        page.getByRole('button', { name: 'Opozovi trag' }),
    ).toBeEnabled();
    expect(
        await page.evaluate(() => document.documentElement.dataset.traceCalls),
    ).toBe('[{"traceId":"7","status":"revoked"}]');
});
