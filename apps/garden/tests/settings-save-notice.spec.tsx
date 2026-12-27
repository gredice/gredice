import { expect, test } from '@playwright/experimental-ct-react';
import type { Page, Route } from '@playwright/test';
import { SettingsSaveNoticeStory } from './SettingsSaveNoticeStory';

/** The user the story seeds (`SettingsSaveNoticeStory`). */
const settingsSaveNoticeUser = {
    avatarUrl: null,
    birthday: null,
    birthdayLastRewardAt: null,
    birthdayLastUpdatedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    displayName: 'Vrtlarica',
    email: 'test@example.com',
    id: 'test-user',
    userName: 'test-user',
    whatsNewLastSeenAt: null,
    whatsNewPopupDisabled: false,
};

const renameSaved = 'Naziv vrta je spremljen.';
const profileSaved = 'Profil je spremljen.';

function fulfillJson(route: Route, body: unknown, status = 200) {
    return route.fulfill({
        body: JSON.stringify(body),
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        status,
    });
}

/** Answers the reads that follow a save with the seeded user. */
async function mockUserReads(page: Page, displayName: () => string) {
    await page.route('**/api/gredice/api/users/current', (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        return fulfillJson(route, {
            ...settingsSaveNoticeUser,
            createdAt: settingsSaveNoticeUser.createdAt.toISOString(),
            displayName: displayName(),
        });
    });
}

test('a rejected rename shows no success, a retry that succeeds does', async ({
    mount,
    page,
}) => {
    const statuses = [500, 200];
    const renames: unknown[] = [];
    await page.route('**/api/gredice/api/gardens/**', (route) => {
        const request = route.request();
        if (request.method() === 'PATCH') {
            renames.push(request.postDataJSON());
            return fulfillJson(route, {}, statuses.shift() ?? 200);
        }
        return fulfillJson(route, []);
    });
    await mockUserReads(page, () => settingsSaveNoticeUser.displayName);
    await mount(<SettingsSaveNoticeStory />);

    const name = page.getByLabel('Naziv vrta');
    const save = page.getByRole('button', { name: 'Spremi' }).first();
    await name.fill('Sunčani vrt');
    await save.click();
    await expect.poll(() => renames.length).toBe(1);
    await expect(save).toBeEnabled();
    await expect(page.getByText(renameSaved)).toHaveCount(0);

    await save.click();
    await expect.poll(() => renames.length).toBe(2);
    await expect(page.getByText(renameSaved)).toBeVisible();

    // Another garden in the same card: its name was not just saved.
    await page.getByRole('button', { name: 'Promijeni vrt' }).click();
    await expect(name).toHaveValue('Drugi vrt');
    await expect(page.getByText(renameSaved)).toHaveCount(0);
});

test('profile success never speaks for a name typed while saving', async ({
    mount,
    page,
}) => {
    let persistedName = settingsSaveNoticeUser.displayName;
    const release = Promise.withResolvers<void>();
    let saves = 0;
    await page.route('**/api/gredice/api/users/current', async (route) => {
        expect(route.request().headers()['x-gredice-expected-user-id']).toBe(
            settingsSaveNoticeUser.id,
        );
        const sent = route.request().postDataJSON();
        saves++;
        if (saves === 1) await release.promise;
        if (sent && typeof sent.displayName === 'string') {
            persistedName = sent.displayName;
        }
        await fulfillJson(route, {
            ...settingsSaveNoticeUser,
            createdAt: settingsSaveNoticeUser.createdAt.toISOString(),
            displayName: persistedName,
        });
    });
    await mockUserReads(page, () => persistedName);
    await mount(<SettingsSaveNoticeStory />);

    const name = page.getByLabel('Prikazano ime');
    const save = page.getByRole('button', { name: 'Spremi' }).last();
    await name.fill('Ana');
    await save.click();
    await expect.poll(() => saves).toBe(1);
    // A new name typed while "Ana" is on its way.
    await name.fill('Bruno');
    release.resolve();
    await expect.poll(() => persistedName).toBe('Ana');
    await expect(save).toBeEnabled();
    await expect(page.getByText(profileSaved)).toHaveCount(0);

    await save.click();
    await expect(page.getByText(profileSaved)).toBeVisible();
    await name.fill('Bruno ');
    await expect(page.getByText(profileSaved)).toBeVisible();
    await name.fill('Brunoo');
    await expect(page.getByText(profileSaved)).toHaveCount(0);
});

test('an avatar save never confirms a name the profile read has not caught up with', async ({
    mount,
    page,
}) => {
    let persistedName = settingsSaveNoticeUser.displayName;
    const patches: unknown[] = [];
    await page.route('**/api/gredice/api/users/current', async (route) => {
        const sent = route.request().postDataJSON();
        patches.push(sent);
        if (sent && typeof sent.displayName === 'string') {
            persistedName = sent.displayName;
        }
        await fulfillJson(route, {});
    });
    // The profile read after a save is held: the card still has the old
    // name cached while the avatar changes.
    const refreshed = Promise.withResolvers<void>();
    await page.route('**/api/gredice/api/users/current', async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        await refreshed.promise;
        await fulfillJson(route, {
            ...settingsSaveNoticeUser,
            createdAt: settingsSaveNoticeUser.createdAt.toISOString(),
            displayName: persistedName,
        });
    });
    await mount(<SettingsSaveNoticeStory />);

    const name = page.getByLabel('Prikazano ime');
    const save = page.getByRole('button', { name: 'Spremi' }).last();
    await name.fill('Ana');
    await save.click();
    await expect(page.getByText(profileSaved)).toBeVisible();

    // Back to the cached name, which the server no longer holds.
    await name.fill(settingsSaveNoticeUser.displayName);
    await expect(page.getByText(profileSaved)).toHaveCount(0);
    await page.getByRole('button', { name: 'Promijeni avatar' }).click();
    await page.getByRole('button', { name: 'Prazno' }).click();
    await expect.poll(() => patches.length).toBe(2);
    await expect(
        page.getByRole('button', { name: 'Promijeni avatar' }),
    ).toBeEnabled();
    await expect(page.getByText(profileSaved)).toHaveCount(0);

    // The read catches up; the field still differs from the saved "Ana".
    refreshed.resolve();
    await expect(page.getByText(profileSaved)).toHaveCount(0);

    // With the saved name back in the field, an avatar save confirms it.
    await name.fill('Ana');
    await page.getByRole('button', { name: 'Promijeni avatar' }).click();
    await page.getByRole('button', { name: 'Prazno' }).click();
    await expect.poll(() => patches.length).toBe(3);
    await expect(page.getByText(profileSaved)).toBeVisible();
});
