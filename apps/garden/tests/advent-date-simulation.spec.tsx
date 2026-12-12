import { expect, test } from '@playwright/experimental-ct-react';
import { getAdventSimulationCalendar } from '../../../packages/game/src/hud/adventDateSimulation';
import { AdventDateSimulationFixture } from './AdventDateSimulationFixture';

test('opens an isolated simulated day and resets to live discovery with no simulated progress', async ({
    mount,
    page,
}) => {
    const requests: string[] = [];
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname.replace(
            /^\/api\/gredice(?=\/api\/)/u,
            '',
        );
        requests.push(`${request.method()} ${path}`);
        if (path === '/api/occasions/advent/active') {
            await route.fulfill({ json: { campaign: null } });
            return;
        }
        await route.abort();
    });

    await mount(<AdventDateSimulationFixture />);
    const preview = page.getByRole('button', {
        name: 'Adventski kalendar · simulacija',
    });
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const available = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });

    const reminder = page.getByRole('button', {
        name: 'Još danas možeš otvoriti 11. polje!',
    });
    const persistedAdventKeys = () =>
        page.evaluate(() =>
            Object.keys(localStorage).filter((key) => /advent/i.test(key)),
        );
    const initialStoredKeys = await persistedAdventKeys();
    await reminder.click();
    await expect(
        calendar.getByText(
            'Ogledni završni poklon zahtijeva sva 24 otvorena polja.',
        ),
    ).toBeVisible();
    await expect(calendar.getByText(/fizički poklon/i)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(reminder).toHaveCount(0);
    expect(await persistedAdventKeys()).toEqual(initialStoredKeys);

    await preview.click();
    await available.click();
    await expect(
        calendar.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await expect(
        calendar.getByRole('button', { name: 'Dan 12 – danas, otvoreno' }),
    ).toBeVisible();
    expect(requests).toEqual([]);

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reset time' }).click();
    await expect(preview).toHaveCount(0);
    await expect
        .poll(() => requests)
        .toEqual(['GET /api/occasions/advent/active']);

    await page.getByRole('button', { name: 'Freeze time' }).click();
    await expect(reminder).toBeVisible();
    await preview.click();
    await expect(available).toBeVisible();
    expect(requests).toEqual(['GET /api/occasions/advent/active']);
});

test('marks preview onboarding and eligibility as simulated on the first day', async ({
    mount,
    page,
}) => {
    await mount(
        <AdventDateSimulationFixture previewAt="2026-12-01T12:00:00+01:00" />,
    );
    await page
        .getByRole('button', { name: 'Adventski kalendar · simulacija' })
        .click();
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    await expect(calendar.getByText(/ogledni završni poklon/i)).toBeVisible();
    await expect(calendar.getByText(/do kraja sljedećeg dana/i)).toBeVisible();
    await expect(calendar.getByText(/fizički poklon/i)).toHaveCount(0);
    await calendar.getByRole('button', { name: 'Prikaži kalendar' }).click();
    await expect(
        calendar.getByText('Za ogledni završni poklon otvori sva 24 polja.'),
    ).toBeVisible();
    await expect(calendar.getByText(/fizički poklon/i)).toHaveCount(0);
});

test('keeps reminder preferences and collected gifts isolated in the redesigned preview', async ({
    mount,
    page,
}) => {
    const adventRequests: string[] = [];
    await page.route(
        /\/api\/(?:gredice\/api\/)?(?:occasions\/advent|advent-reminders)\//,
        (route) => {
            adventRequests.push(route.request().url());
            return route.abort();
        },
    );
    await mount(<AdventDateSimulationFixture redesign />);
    await page
        .getByRole('button', { name: 'Adventski kalendar · simulacija' })
        .click();
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const today = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });
    await calendar.getByRole('button', { name: /Dan 10.*propušteno/i }).click();
    await calendar.getByRole('button', { name: 'Na današnje polje' }).click();
    await expect(today).toBeFocused();

    await calendar.getByRole('button', { name: 'Podsjetnici' }).click();
    await calendar
        .getByRole('switch', { name: 'Podsjeti me na današnje vratašce' })
        .click();
    await calendar.getByLabel('Vrijeme', { exact: true }).fill('13:30');
    await calendar.getByRole('button', { name: 'Spremi podsjetnik' }).click();
    await expect(calendar.getByText('Podsjetnik je spremljen.')).toBeVisible();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await calendar.getByRole('button', { name: 'Podsjetnici' }).click();
    await expect(
        calendar.getByRole('switch', {
            name: 'Podsjeti me na današnje vratašce',
        }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(calendar.getByLabel('Vrijeme', { exact: true })).toHaveValue(
        '13:30',
    );
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();

    await today.click();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    const previous = calendar.getByRole('button', {
        name: 'Dan 11, dostupno za otvaranje do ponoći',
    });
    await expect(previous.getByText('Još danas')).toBeVisible();
    await previous.click();
    await expect(calendar.getByText('110 suncokreta')).toBeVisible();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await expect(
        calendar.getByRole('button', { name: 'Dan 11, otvoreno' }),
    ).toBeFocused();
    await calendar
        .getByRole('button', { name: 'Moji adventski pokloni' })
        .click();
    await expect(
        calendar.getByRole('heading', { name: 'Ogledni adventski pokloni' }),
    ).toBeVisible();
    await calendar.getByRole('button', { name: /12\. prosinca/ }).click();
    await expect(calendar.getByText(/120/)).toBeVisible();
    expect(adventRequests).toEqual([]);
});

test('the Christmas Day HUD surfaces the final grace door', async ({
    mount,
    page,
}) => {
    await mount(
        <AdventDateSimulationFixture
            previewAt="2026-12-25T12:00:00+01:00"
            redesign
        />,
    );
    await page.getByText('Još danas možeš otvoriti 24. polje!').click();
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const lastDoor = calendar.getByRole('button', {
        name: 'Dan 24, dostupno za otvaranje do ponoći',
    });
    await expect(lastDoor.getByText('Još danas')).toBeVisible();
    await expect(
        calendar.getByRole('button', { name: 'Dan 23, propušteno' }),
    ).toBeVisible();
    await lastDoor.click();
    await expect(calendar.getByText('240 suncokreta')).toBeVisible();
});

test('legacy calendar keeps opt-out reachable and resets reminder settings when leaving simulation', async ({
    mount,
    page,
}) => {
    const reminderRequests: string[] = [];
    await page.route(
        /\/api\/(?:gredice\/api\/)?advent-reminders\//,
        (route) => {
            reminderRequests.push(route.request().url());
            return route.abort();
        },
    );
    await page.route('**/api/**/occasions/advent/active', (route) =>
        route.fulfill({ json: { campaign: null } }),
    );
    await mount(<AdventDateSimulationFixture />);
    const preview = page.getByRole('button', {
        name: 'Adventski kalendar · simulacija',
    });
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const enabled = calendar.getByRole('switch', {
        name: 'Podsjeti me na današnje vratašce',
    });
    const openReminderSettings = async () => {
        await calendar.getByRole('button', { name: 'Podsjetnici' }).click();
    };
    const save = calendar.getByRole('button', { name: 'Spremi podsjetnik' });
    await preview.click();
    await openReminderSettings();
    await expect(enabled).toHaveAttribute('aria-checked', 'false');
    await enabled.click();
    await save.click();
    await calendar.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await expect(
        calendar.getByRole('button', { name: 'Podsjetnici' }),
    ).toBeFocused();
    await openReminderSettings();
    await expect(enabled).toHaveAttribute('aria-checked', 'true');
    await enabled.click();
    await save.click();
    await expect(calendar.getByText('Podsjetnik je isključen.')).toBeVisible();
    await enabled.click();
    await save.click();
    await expect(calendar.getByText('Podsjetnik je spremljen.')).toBeVisible();

    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reset time' }).click();
    await expect(preview).toHaveCount(0);
    await page.getByRole('button', { name: 'Freeze time' }).click();
    await preview.click();
    await openReminderSettings();
    await expect(enabled).toHaveAttribute('aria-checked', 'false');
    expect(reminderRequests).toEqual([]);
});

test('a live legacy calendar can opt out with browser push unavailable', async ({
    mount,
    page,
}) => {
    const campaignId = 'calendar-2026';
    const accountId = 'real-account';
    const sample = getAdventSimulationCalendar(
        new Date('2026-12-12T12:00:00+01:00'),
        [],
    );
    const campaign = { ...sample.campaign, id: campaignId };
    await page.route(
        /\/api\/(?:gredice\/api\/)?occasions\/advent\/active$/,
        (route) => route.fulfill({ json: { campaign } }),
    );
    await page.route(
        /\/api\/(?:gredice\/api\/)?occasions\/advent\/campaigns\/calendar-2026\?/,
        (route) => route.fulfill({ json: { ...sample, accountId, campaign } }),
    );

    let settings = {
        enabled: true,
        channel: 'push',
        minuteOfDay: 18 * 60,
        timeZone: 'Europe/Zagreb',
    };
    const writes: unknown[] = [];
    await page.route(
        /\/api\/(?:gredice\/api\/)?advent-reminders\/calendar-2026(?:\?|$)/,
        (route) => {
            if (route.request().method() === 'GET')
                return route.fulfill({
                    json: { settings, pushAvailable: false, canEnable: true },
                });
            const body: unknown = route.request().postDataJSON();
            writes.push(body);
            settings = { ...settings, enabled: false };
            return route.fulfill({ json: { settings } });
        },
    );

    await mount(<AdventDateSimulationFixture previewAt={null} />);
    await page
        .getByRole('button', { name: 'Adventski kalendar', exact: true })
        .click();
    const calendar = page.getByRole('dialog', { name: 'Adventski kalendar' });
    await calendar.getByRole('button', { name: 'Podsjetnici' }).click();
    const enabled = calendar.getByRole('switch', {
        name: 'Podsjeti me na današnje vratašce',
    });
    await expect(enabled).toHaveAttribute('aria-checked', 'true');
    const save = calendar.getByRole('button', { name: 'Spremi podsjetnik' });
    await expect(save).toBeDisabled();
    await enabled.click();
    await save.click();
    await expect(calendar.getByText('Podsjetnik je isključen.')).toBeVisible();
    expect(writes).toEqual([
        {
            expectedAccountId: accountId,
            settings: {
                enabled: false,
                channel: 'push',
                minuteOfDay: 18 * 60,
                timeZone: 'Europe/Zagreb',
            },
        },
    ]);
});

for (const [debug, dateSimulation] of [
    [false, false],
    [false, true],
    [true, false],
]) {
    test(`hides Advent controls with debug ${debug} and simulation ${dateSimulation}`, async ({
        mount,
        page,
    }) => {
        await page.route('**/api/**/occasions/advent/active', (route) =>
            route.fulfill({ json: { campaign: null } }),
        );
        await mount(
            <AdventDateSimulationFixture
                debug={debug}
                dateSimulation={dateSimulation}
                showControls
            />,
        );
        await expect(page.getByText('Simulacija Adventa')).toHaveCount(0);
        await expect(
            page.getByRole('button', {
                name: 'Adventski kalendar · simulacija',
            }),
        ).toHaveCount(0);
    });
}

test('validates Zagreb dates, freezes the scene at Advent presets and resets to live', async ({
    mount,
    page,
}) => {
    await page.route('**/api/**/occasions/advent/active', (route) =>
        route.fulfill({ json: { campaign: null } }),
    );
    await mount(<AdventDateSimulationFixture previewAt={null} showControls />);
    const input = page.getByLabel('Datum i vrijeme Adventa');
    const clock = page.getByTestId('scene-clock');
    const applyDate = page.getByRole('button', { name: 'Postavi datum' });

    await input.fill('2026-03-29T02:30');
    await applyDate.click();
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(clock).toHaveText('live');

    for (const [label, expectedDate] of [
        ['Prije Adventa', '2026-11-30T11:00:00.000Z'],
        ['1. prosinca', '2026-12-01T11:00:00.000Z'],
        ['12. prosinca', '2026-12-12T11:00:00.000Z'],
        ['24. prosinca', '2026-12-24T11:00:00.000Z'],
        ['Nakon Adventa', '2026-12-25T23:00:00.000Z'],
    ]) {
        await page.getByRole('button', { name: label, exact: true }).click();
        await expect(clock).toHaveText(expectedDate ?? '');
    }

    await input.fill('2026-12-01T00:00');
    await applyDate.click();
    await expect(clock).toHaveText('2026-11-30T23:00:00.000Z');
    await page.getByRole('button', { name: 'Dan', exact: true }).click();
    await expect(clock).toHaveText('2026-12-01T11:00:00.000Z');
    const daylight = await clock.getAttribute('data-time-of-day');
    await page.getByRole('button', { name: 'Noć', exact: true }).click();
    await expect(clock).toHaveText('2026-12-01T21:00:00.000Z');
    expect(await clock.getAttribute('data-time-of-day')).not.toBe(daylight);

    await input.fill('2027-01-01T00:00');
    await applyDate.click();
    await expect(clock).toHaveText('2026-12-31T23:00:00.000Z');
    await page.getByRole('button', { name: 'Vrati stvarno vrijeme' }).click();
    await expect(clock).toHaveText('live');
    await expect(input).toHaveValue('');
});

test('previews loading, failure, and retry locally without making Advent requests', async ({
    mount,
    page,
}) => {
    const requests: string[] = [];
    await page.route('**/api/**', async (route) => {
        requests.push(route.request().url());
        await route.abort();
    });
    await mount(<AdventDateSimulationFixture showControls />);
    const preview = page.getByRole('button', {
        name: 'Adventski kalendar · simulacija',
    });
    const dialog = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const scenario = page.getByRole('combobox', {
        name: 'Ogledno stanje kalendara',
    });
    const available = dialog.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });

    const chooseScenario = async (label: string) => {
        await scenario.click();
        await page.getByRole('option', { name: label, exact: true }).click();
    };

    await chooseScenario('Učitavanje kalendara');
    await preview.click();
    await expect(
        dialog.getByLabel('Učitavanje oglednog kalendara…'),
    ).toBeVisible();
    await page.keyboard.press('Escape');

    await chooseScenario('Greška učitavanja');
    await preview.click();
    await expect(dialog.getByRole('alert')).toContainText('Ogledni kalendar');
    await dialog.getByRole('button', { name: 'Pokušaj ponovno' }).click();
    await expect(
        dialog.getByLabel('Učitavanje oglednog kalendara…'),
    ).toBeVisible();
    await expect(available).toBeVisible();
    await page.keyboard.press('Escape');

    await chooseScenario('Greška pri otvaranju polja');
    await preview.click();
    await available.click();
    await expect(dialog.getByText('Provjeravam nagradu…')).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText(
        'privremeno nedostupna',
    );
    await expect(
        dialog.getByRole('button', { name: /ponovno/i }),
    ).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(
        dialog.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
    expect(requests).toEqual([]);
});

test('reminder edits leave a pending simulated door retryable', async ({
    mount,
    page,
}) => {
    const frozenAt = new Date('2026-12-12T12:00:00.000Z');
    await page.clock.install({ time: new Date(frozenAt.getTime() - 60_000) });
    await mount(<AdventDateSimulationFixture showControls />);
    await page
        .getByRole('combobox', { name: 'Ogledno stanje kalendara' })
        .click();
    await page
        .getByRole('option', { name: 'Greška pri otvaranju polja' })
        .click();
    await page
        .getByRole('button', { name: 'Adventski kalendar · simulacija' })
        .click();
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const today = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });

    await page.clock.pauseAt(frozenAt);
    await today.dispatchEvent('click');
    await expect(calendar.getByText('Provjeravam nagradu…')).toBeVisible();
    await calendar
        .getByRole('button', { name: 'Podsjetnici' })
        .dispatchEvent('click');
    await calendar
        .getByRole('switch', { name: 'Podsjeti me na današnje vratašce' })
        .dispatchEvent('click');
    await calendar
        .getByRole('button', { name: 'Spremi podsjetnik' })
        .dispatchEvent('click');
    await expect(calendar.getByText('Podsjetnik je spremljen.')).toBeVisible();
    await page.clock.runFor(750);
    await calendar
        .getByRole('button', { name: 'Natrag na kalendar' })
        .dispatchEvent('click');
    await expect(calendar.getByText('Provjeravam nagradu…')).toHaveCount(0);
    await expect(calendar.getByRole('alert')).toContainText(
        'privremeno nedostupna',
    );
    await calendar
        .getByRole('button', { name: /ponovno/i })
        .dispatchEvent('click');
    await expect(
        calendar.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
});

test('changing the ready scenario cancels an abandoned simulated open', async ({
    mount,
    page,
}) => {
    const frozenAt = new Date('2026-12-12T12:00:00.000Z');
    await page.clock.install({ time: new Date(frozenAt.getTime() - 60_000) });
    await mount(<AdventDateSimulationFixture showControls />);
    const scenario = page.getByRole('combobox', {
        name: 'Ogledno stanje kalendara',
        includeHidden: true,
    });
    await scenario.click();
    await page
        .getByRole('option', { name: 'Greška pri otvaranju polja' })
        .click();
    await page
        .getByRole('button', { name: 'Adventski kalendar · simulacija' })
        .click();
    const calendar = page.getByRole('dialog', {
        name: 'Adventski kalendar · simulacija',
    });
    const today = calendar.getByRole('button', {
        name: 'Dan 12 – danas, dostupno za otvaranje',
    });

    await page.clock.pauseAt(frozenAt);
    await today.dispatchEvent('click');
    await expect(calendar.getByText('Provjeravam nagradu…')).toBeVisible();
    await scenario.dispatchEvent('click');
    const ready = page.getByRole('option', {
        name: 'Kalendar',
        exact: true,
        includeHidden: true,
    });
    // Change the Debug HUD scenario while the modal keeps focus.
    await ready.dispatchEvent('pointerdown', { pointerType: 'mouse' });
    await ready.dispatchEvent('click');
    await expect(today).toBeEnabled();
    await page.clock.runFor(750);
    await expect(calendar.getByRole('alert')).toHaveCount(0);
    await expect(
        calendar.getByRole('button', { name: /ponovno/i }),
    ).toHaveCount(0);
    await today.dispatchEvent('click');
    await expect(
        calendar.getByText('Ogledna nagrada za provjeru kalendara.'),
    ).toBeVisible();
});
