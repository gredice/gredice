import { expect, test } from '@playwright/experimental-ct-react';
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

    const reminder = page.getByRole('button', { name: /Novi dan je stigao!/ });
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
    await expect(calendar.getByText(/ogledni dnevni poklon/i)).toBeVisible();
    await expect(calendar.getByText(/fizički poklon/i)).toHaveCount(0);
    await calendar.getByRole('button', { name: 'Prikaži kalendar' }).click();
    await expect(
        calendar.getByText('Za ogledni završni poklon otvori sva 24 polja.'),
    ).toBeVisible();
    await expect(calendar.getByText(/fizički poklon/i)).toHaveCount(0);
});
