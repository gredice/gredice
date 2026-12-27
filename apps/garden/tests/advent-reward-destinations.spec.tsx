import { expect, test } from '@playwright/experimental-ct-react';
import type { Page } from '@playwright/test';
import type {
    AdventCalendar,
    AdventReceipt,
} from '../../../packages/game/src/hooks/adventCampaignRequests';
import { AdventRewardDestinationsFixture } from './AdventRewardDestinationsFixture';

const rewardDestinationAccountId = '95eeb7ff-d660-4b9f-8ccd-2cb8a4c19d10';

const campaign: AdventCalendar['campaign'] = {
    id: 'calendar-2026',
    year: 2026,
    status: 'active',
    today: 2,
    serverTime: '2026-12-02T10:00:00.000Z',
    startsAt: '2026-11-30T23:00:00.000Z',
    endsAt: '2026-12-24T23:00:00.000Z',
    nextOpensAt: '2026-12-02T23:00:00.000Z',
    timeZone: 'Europe/Zagreb',
    rulesUrl:
        'https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026',
    privacyUrl:
        'https://www.gredice.com/legalno/natjecaji/adventski-kalendar-2026#privatnost',
};
const couponTitle = '25 % popusta na Outlet presadnice';
const receipt: AdventReceipt = {
    campaignId: campaign.id,
    day: 2,
    openedAt: campaign.serverTime,
    rewards: [
        {
            kind: 'inventory',
            entityTypeName: 'block',
            entityId: '31',
            amount: 1,
            title: 'Adventski fenjer',
        },
        {
            kind: 'outlet-seedling-coupon',
            title: couponTitle,
            discountPercent: 25,
            expiresAt: '2027-06-01T22:00:00.000Z',
        },
    ],
};
const earlierReceipt: AdventReceipt = {
    campaignId: campaign.id,
    day: 1,
    openedAt: '2026-12-01T10:00:00.000Z',
    rewards: [{ kind: 'sunflowers', amount: 40 }],
};

async function mockLiveAdvent(
    page: Page,
    withGarden: boolean,
    getCampaign = () => campaign,
) {
    const garden = {
        id: 1,
        name: 'Testni vrt',
        stacks: {},
        raisedBeds: [],
        isSandbox: false,
        latitude: 45.8,
        longitude: 15.98,
    };
    const gardenList = withGarden ? [{ id: 1, name: garden.name }] : [];
    const receipts = new Map<number, AdventReceipt>([[1, earlierReceipt]]);
    let openings = 0;
    let calendarReads = 0;
    const unexpected: string[] = [];
    await page.route('**/api/**', async (route) => {
        const request = route.request();
        const url = new URL(request.url());
        const path = url.pathname.replace(/^\/api\/gredice(?=\/api\/)/u, '');
        switch (path) {
            case '/api/occasions/advent/active':
                return route.fulfill({ json: { campaign: getCampaign() } });
            case '/api/occasions/advent/campaigns/calendar-2026': {
                calendarReads++;
                const liveCampaign = getCampaign();
                expect(url.searchParams.get('expectedAccountId')).toBe(
                    rewardDestinationAccountId,
                );
                const calendar: AdventCalendar = {
                    accountId: rewardDestinationAccountId,
                    campaign: liveCampaign,
                    openedCount: receipts.size,
                    finalReward: { status: 'eligible' },
                    days: Array.from({ length: 24 }, (_, index) => {
                        const day = index + 1;
                        const saved = receipts.get(day);
                        return {
                            day,
                            status: saved
                                ? 'opened'
                                : day === liveCampaign.today
                                  ? 'available'
                                  : 'future',
                            receipt: saved ?? null,
                            opensAt: new Date(
                                Date.UTC(2026, 10, 30 + index, 23),
                            ).toISOString(),
                            closesAt: new Date(
                                Date.UTC(2026, 10, 31 + index, 23),
                            ).toISOString(),
                        };
                    }),
                };
                return route.fulfill({ json: calendar });
            }
            case '/api/occasions/advent/campaigns/calendar-2026/open':
                expect(request.method()).toBe('POST');
                expect(request.postDataJSON()).toEqual({
                    day: 2,
                    expectedAccountId: rewardDestinationAccountId,
                });
                openings++;
                receipts.set(receipt.day, receipt);
                return route.fulfill({
                    json: {
                        receipt,
                        accountId: rewardDestinationAccountId,
                        finalReward: { status: 'eligible' },
                    },
                });
            case '/api/accounts/current':
                return route.fulfill({
                    json: { id: rewardDestinationAccountId },
                });
            case '/api/accounts/current/sunflowers':
                return route.fulfill({
                    json: { amount: 40, items: [], nextCursor: null },
                });
            case '/api/accounts/gardens':
                return route.fulfill({
                    json: {
                        items: [
                            {
                                accountId: rewardDestinationAccountId,
                                isCurrent: true,
                                gardens: gardenList,
                            },
                        ],
                        nextCursor: null,
                    },
                });
            case '/api/gardens':
                return route.fulfill({
                    json: { items: gardenList, nextCursor: null },
                });
            case '/api/gardens/selected':
                return route.fulfill({ json: garden });
            case '/api/directories/entities/block':
            case '/api/directories/entities/plantSort':
                return route.fulfill({ json: { items: [], nextCursor: null } });
            default:
                unexpected.push(`${request.method()} ${path}`);
                return route.abort();
        }
    });
    return {
        openings: () => openings,
        calendarReads: () => calendarReads,
        unexpected,
    };
}

const modalName = 'Adventski kalendar';

test('refreshes Advent at the next door boundary without minute polling', async ({
    mount,
    page,
}) => {
    const before = '2026-12-02T22:55:00.000Z';
    const boundary = '2026-12-02T23:00:00.000Z';
    await page.clock.install({ time: new Date(before) });
    let liveCampaign = { ...campaign, serverTime: before };
    const requests = await mockLiveAdvent(page, true, () => liveCampaign);
    await mount(
        <AdventRewardDestinationsFixture
            accountId={rewardDestinationAccountId}
            withGarden
        />,
    );
    const dialog = page.getByRole('dialog', { name: modalName });
    await expect(
        dialog.getByRole('button', {
            name: 'Dan 2 – danas, dostupno za otvaranje',
        }),
    ).toBeVisible();
    await page.clock.fastForward(2 * 60_000);
    expect(requests.calendarReads()).toBe(1);

    liveCampaign = {
        ...liveCampaign,
        today: 3,
        serverTime: boundary,
        nextOpensAt: '2026-12-03T23:00:00.000Z',
    };
    await page.clock.fastForward(3 * 60_000 + 1_000);
    await expect(
        dialog.getByRole('button', {
            name: 'Dan 3 – danas, dostupno za otvaranje',
        }),
    ).toBeVisible();
    expect(requests.calendarReads()).toBe(2);
});

test('reveals both live rewards and links the saved inventory after reopening the calendar', async ({
    mount,
    page,
}) => {
    const requests = await mockLiveAdvent(page, true);
    await mount(
        <AdventRewardDestinationsFixture
            accountId={rewardDestinationAccountId}
            withGarden
        />,
    );
    const dialog = page.getByRole('dialog', { name: modalName });
    await dialog
        .getByRole('button', { name: 'Dan 2 – danas, dostupno za otvaranje' })
        .click();
    await expect(
        dialog.getByText('Adventski fenjer', { exact: true }),
    ).toBeVisible();
    await expect(dialog.getByText('Nagrada 1 od 2')).toBeVisible();
    await expect(
        dialog.getByRole('region', { name: 'Adventski fenjer × 1' }),
    ).toBeFocused();
    await expect(
        dialog.getByRole('button', { name: 'Otvori ruksak' }),
    ).toBeVisible();
    await dialog.getByRole('button', { name: 'Sljedeća nagrada' }).click();
    await expect(dialog.getByText(couponTitle, { exact: true })).toBeVisible();
    await expect(dialog.getByText('Nagrada 2 od 2')).toBeVisible();
    await expect(
        dialog.getByRole('region', { name: couponTitle }),
    ).toBeFocused();
    await dialog.getByRole('button', { name: 'Zatvori kalendar' }).click();

    await page.getByRole('button', { name: modalName, exact: true }).click();
    await dialog
        .getByRole('button', { name: 'Dan 2 – danas, otvoreno' })
        .click();
    await expect(
        dialog.getByText('Adventski fenjer × 1 u ruksaku'),
    ).toBeVisible();
    await expect(
        dialog.getByRole('link', { name: 'Pogledaj Outlet presadnice' }),
    ).toHaveAttribute('href', '/outlet');
    await dialog.getByRole('button', { name: 'Otvori ruksak' }).click();
    await expect(page.getByTestId('reward-destination')).toHaveText(
        '/pregled-vrta?vrt=1&ruksak=true',
    );
    await expect(dialog).toHaveCount(0);
    expect(requests.openings()).toBe(1);
    expect(requests.unexpected).toEqual([]);
});

test('explains inventory without a garden and preserves the account wallet destination', async ({
    mount,
    page,
}) => {
    const requests = await mockLiveAdvent(page, false);
    await mount(
        <AdventRewardDestinationsFixture
            accountId={rewardDestinationAccountId}
            withGarden={false}
        />,
    );
    const dialog = page.getByRole('dialog', { name: modalName });
    await dialog
        .getByRole('button', { name: 'Dan 2 – danas, dostupno za otvaranje' })
        .click();
    await expect(
        dialog.getByText(/Nagrada je spremljena u ruksaku tvog računa/),
    ).toBeVisible();
    await expect(
        dialog.getByRole('button', { name: 'Otvori ruksak' }),
    ).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Sljedeća nagrada' }).click();
    await dialog.getByRole('button', { name: 'Natrag na kalendar' }).click();
    await dialog.getByRole('button', { name: 'Dan 1, otvoreno' }).click();
    await expect(dialog.getByText('40 suncokreta na računu')).toBeVisible();
    await dialog.getByRole('button', { name: 'Pregled suncokreta' }).click();
    await expect(page.getByTestId('reward-destination')).toHaveText(
        '/pregled-vrta?pregled=suncokreti',
    );
    expect(requests.openings()).toBe(1);
    expect(requests.unexpected).toEqual([]);
});
