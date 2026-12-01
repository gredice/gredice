import { expect, test } from '@playwright/experimental-ct-react';
import { AdventReminderSettingsFixture } from './AdventReminderSettingsFixture';

test('reminders adopt background changes and opt out using the latest saved schedule', async ({
    mount,
    page,
}) => {
    let settings = {
        enabled: true,
        channel: 'in_app',
        minuteOfDay: 18 * 60,
        timeZone: 'Europe/Zagreb',
    };
    const writes: unknown[] = [];
    await page.route(
        /\/api\/(?:gredice\/api\/)?advent-reminders\/calendar-2026(?:\?|$)/,
        (route) => {
            if (route.request().method() === 'GET')
                return route.fulfill({
                    json: { settings, pushAvailable: true, canEnable: true },
                });
            writes.push(route.request().postDataJSON());
            settings = { ...settings, enabled: false };
            return route.fulfill({ json: { settings } });
        },
    );
    await mount(<AdventReminderSettingsFixture />);
    const toggle = page.getByRole('switch', {
        name: 'Podsjeti me na današnje vratašce',
    });
    const time = page.getByLabel('Vrijeme', { exact: true });
    const timeZone = page.getByLabel('Vremenska zona', { exact: true });
    const save = page.getByRole('button', { name: 'Spremi podsjetnik' });
    const refresh = page.getByRole('button', { name: 'Osvježi postavke' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await expect(time).toHaveValue('18:00');
    await expect(save).toBeDisabled();
    await time.fill('13:30');

    settings = {
        enabled: true,
        channel: 'push',
        minuteOfDay: 15 * 60,
        timeZone: 'UTC',
    };
    await refresh.click();
    await expect(timeZone).toHaveValue('UTC');
    await expect(page.getByLabel('Kanal')).toHaveValue('push');
    await expect(time).toHaveValue('13:30');

    settings = { ...settings, enabled: false };
    await refresh.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await expect(save).toBeDisabled();
    expect(writes).toEqual([]);

    settings = { ...settings, enabled: true };
    await refresh.click();
    await expect(time).toHaveValue('13:30');
    await time.fill('');
    await timeZone.fill('invalid zone');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await save.click();
    await expect(page.getByText('Podsjetnik je isključen.')).toBeVisible();
    expect(writes).toEqual([
        {
            expectedAccountId: 'fixture-account',
            settings: {
                enabled: false,
                channel: 'push',
                minuteOfDay: 15 * 60,
                timeZone: 'UTC',
            },
        },
    ]);
});
