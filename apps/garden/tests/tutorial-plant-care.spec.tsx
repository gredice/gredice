import { expect, test } from '@playwright/experimental-ct-react';
import type { TutorialChecklistState } from '../../../packages/game/src/hooks/useTutorialChecklist';
import { RaisedBedCloseupHudFixture } from './RaisedBedCloseupSceneFixture';
import {
    raisedBedCloseupFixtureBedName,
    raisedBedCloseupFixtureGardenId,
    raisedBedCloseupFixtureRaisedBedId,
} from './raisedBedCloseupFixtureData';
import { routeRaisedBedCloseupRequests } from './raisedBedCloseupTestSupport';

type ChecklistTask = TutorialChecklistState['groups'][number]['tasks'][number];

const bed = {
    gardenId: raisedBedCloseupFixtureGardenId,
    gardenName: 'Vrt uz more',
    raisedBedId: raisedBedCloseupFixtureRaisedBedId,
    raisedBedName: raisedBedCloseupFixtureBedName,
};

function checklist(task: ChecklistTask): TutorialChecklistState {
    return {
        groups: [
            {
                claimableCount: Number(task.claimable),
                completedCount: 0,
                description: 'Upoznaj svoj vrt.',
                id: task.groupId,
                tasks: [task],
                title: 'Dan 1',
                totalCount: 1,
            },
        ],
        totals: {
            availableSunflowers: task.claimable ? task.rewardSunflowers : 0,
            claimableCount: Number(task.claimable),
            completedCount: 0,
            earnedSunflowers: 0,
            totalCount: 1,
        },
    };
}

function fieldVisitTask(actionTarget: 'field' | 'diary'): ChecklistTask {
    return {
        actionTarget,
        claimable: false,
        claimedAt: null,
        completed: false,
        completion: 'manual',
        description: 'Pogledaj posađenu biljku.',
        groupId: 'day-1',
        key: actionTarget === 'field' ? 'review-planted-field' : 'open-diary',
        plantedFields: [{ ...bed, positionIndex: 5 }],
        rewardSunflowers: 25,
        status: 'available',
        title: actionTarget === 'field' ? 'Pregledaj polje' : 'Otvori dnevnik',
    };
}

for (const [actionTarget, tabName] of [
    ['field', 'Biljka'],
    ['diary', 'Dnevnik'],
] as const) {
    test(`opening the tutorial ${actionTarget} shows its tab before crediting the visit`, async ({
        mount,
        page,
    }) => {
        const task = fieldVisitTask(actionTarget);
        let state = checklist(task);
        const readyRequests: Array<{
            bedId: string | null;
            gardenId: string | null;
            positionIndex: string | null;
            selectedTab: boolean;
        }> = [];
        await page.setViewportSize({ width: 1280, height: 800 });
        await routeRaisedBedCloseupRequests(page);
        await page.route(
            /\/current\/tutorial-checklist(?:\/.*)?(?:\?.*)?$/,
            async (route) => {
                if (route.request().method() === 'POST') {
                    const url = new URL(route.request().url());
                    readyRequests.push({
                        bedId: url.searchParams.get('raisedBedId'),
                        gardenId: url.searchParams.get('gardenId'),
                        positionIndex: url.searchParams.get('positionIndex'),
                        selectedTab: await page
                            .getByRole('tab', { name: tabName, selected: true })
                            .isVisible(),
                    });
                    state = checklist({
                        ...task,
                        claimable: true,
                        status: 'ready',
                    });
                }
                await route.fulfill({ json: state });
            },
        );
        await mount(
            <RaisedBedCloseupHudFixture
                duplicateBedName
                startAtOverview
                tutorialState={state}
            />,
        );
        await expect(
            page.locator('[data-raised-bed-closeup-hud]'),
        ).toHaveAttribute('inert', '');
        await page.getByRole('button', { name: /Zadaci/ }).click();
        await page.getByRole('button', { name: 'Otvori', exact: true }).click();
        await expect(
            page.getByRole('tab', { name: tabName, selected: true }),
        ).toBeVisible();
        await expect
            .poll(() => readyRequests)
            .toEqual([
                {
                    bedId: bed.raisedBedId.toString(),
                    gardenId: bed.gardenId.toString(),
                    positionIndex: '5',
                    selectedTab: true,
                },
            ]);
    });
}

test('a late tutorial field visit failure does not replace a successful retry', async ({
    mount,
    page,
}) => {
    const task = fieldVisitTask('field');
    let state = checklist(task);
    let visits = 0;
    const { promise: firstVisitHeld, resolve: releaseFirstVisit } =
        Promise.withResolvers<void>();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await routeRaisedBedCloseupRequests(page);
    await page.route(
        /\/current\/tutorial-checklist(?:\/.*)?(?:\?.*)?$/,
        async (route) => {
            if (route.request().method() === 'POST') {
                visits += 1;
                if (visits === 1) {
                    await firstVisitHeld;
                    return route.fulfill({ status: 503, body: 'Visit failed' });
                }
                state = checklist({
                    ...task,
                    claimable: true,
                    status: 'ready',
                });
            }
            return route.fulfill({ json: state });
        },
    );
    await mount(
        <RaisedBedCloseupHudFixture startAtOverview tutorialState={state} />,
    );

    const trigger = page.getByRole('button', { name: /Zadaci/ });
    const open = page.getByRole('button', { name: 'Otvori', exact: true });
    const fieldTab = page.getByRole('tab', { name: 'Biljka', selected: true });
    await trigger.click();
    await open.click();
    await expect(fieldTab).toBeVisible();
    await expect.poll(() => visits).toBe(1);
    await page.keyboard.press('Escape');
    await expect(fieldTab).toBeHidden();

    await trigger.click();
    await open.click();
    await expect(fieldTab).toBeVisible();
    await expect.poll(() => visits).toBe(2);
    await page.keyboard.press('Escape');
    await expect(fieldTab).toBeHidden();

    const failedResponse = page.waitForResponse(
        (response) =>
            response.status() === 503 &&
            response.url().includes(`/tutorial-checklist/${task.key}/ready`),
    );
    releaseFirstVisit();
    await (await failedResponse).finished();
    await trigger.click();
    await expect(
        page.locator(`[data-tutorial-checklist-task="${task.key}"]`),
    ).toHaveAttribute('data-tutorial-checklist-claimable', 'true');
    await expect(
        page.getByText('Biljka se nije mogla otvoriti. Pokušaj ponovno.'),
    ).toBeHidden();
});

for (const decision of ['wait', 'water'] as const) {
    test(`the care task uses bed and forecast context before choosing to ${decision}`, async ({
        mount,
        page,
    }) => {
        const task: ChecklistTask = {
            actionTarget: 'care',
            careBeds: [bed],
            claimable: false,
            claimedAt: null,
            completed: false,
            completion: 'manual',
            description: 'Pogledaj prognozu i vlagu tla.',
            groupId: 'day-1',
            key: 'order-watering',
            rewardSunflowers: 1000,
            status: 'available',
            title: 'Provjeri treba li gredicu zaliti',
        };
        let state = checklist(task);
        const readyDecisions: Array<string | null> = [];
        const cartWrites: string[] = [];
        page.on('request', (request) => {
            if (
                request.method() !== 'GET' &&
                request.url().includes('shopping-cart')
            ) {
                cartWrites.push(request.url());
            }
        });
        await routeRaisedBedCloseupRequests(page);
        await page.route(/\/api\/data\/weather$/, (route) =>
            route.fulfill({
                json: {
                    items: [
                        {
                            date: '2026-06-10',
                            entries: [],
                            maxTemp: 20,
                            minTemp: 16,
                            rain: 8,
                            symbol: 3,
                            windDirection: null,
                            windStrength: 0,
                        },
                    ],
                    nextCursor: null,
                },
            }),
        );
        await page.route(
            /\/current\/tutorial-checklist(?:\/.*)?(?:\?.*)?$/,
            async (route) => {
                if (route.request().method() === 'POST') {
                    readyDecisions.push(
                        new URL(route.request().url()).searchParams.get(
                            'decision',
                        ),
                    );
                    state = checklist({
                        ...task,
                        claimable: true,
                        status: 'ready',
                    });
                }
                await route.fulfill({ json: state });
            },
        );
        await mount(
            <RaisedBedCloseupHudFixture
                startAtOverview
                tutorialState={state}
            />,
        );
        await page.getByRole('button', { name: /Zadaci/ }).click();
        await page.getByRole('button', { name: 'Otvori', exact: true }).click();
        await expect(page.getByText('Prognoza za Bjelovar')).toBeVisible();
        await expect(page.getByText('8 mm')).toBeVisible();
        await expect(
            page.getByText(raisedBedCloseupFixtureBedName, { exact: true }),
        ).toBeVisible();
        await expect(
            page.getByText('Vlažnost tla nije poznata.'),
        ).toBeVisible();
        expect(readyDecisions).toEqual([]);
        await page
            .getByRole('button', {
                name: decision === 'water' ? 'Želim zaliti' : 'Pričekat ću',
            })
            .click();
        await expect.poll(() => readyDecisions).toEqual([decision]);
        if (decision === 'water') {
            await expect(
                page.getByText('Odaberi radnju zalijevanja', { exact: false }),
            ).toBeVisible();
            await page
                .getByRole('button', { name: 'Natrag na zadatke' })
                .click();
        }
        await expect(
            page.locator('[data-tutorial-checklist-task="order-watering"]'),
        ).toHaveAttribute('data-tutorial-checklist-claimable', 'true');
        expect(cartWrites).toEqual([]);
    });
}
