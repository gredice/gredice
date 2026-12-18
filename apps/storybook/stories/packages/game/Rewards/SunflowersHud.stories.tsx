import {
    SunflowerPackagesPanelStory,
    SunflowersHudLoadingStory,
    SunflowersHudStory,
    SunflowersPendingDetailsStory,
} from '@apps/garden/tests/SunflowersHudStory';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { sunflowerVisualHistory } from './sunflowerEconomyFixtures';

/** Opens the balance card from the HUD chip and returns the page body. */
async function openSunflowersCard(canvasElement: HTMLElement) {
    await userEvent.click(
        within(canvasElement).getByRole('button', { name: /^Suncokret /u }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
        expect(
            body.getByRole('button', { name: 'Pregled i kupnja suncokreta' }),
        ).toBeVisible(),
    );
    return body;
}

const meta = {
    title: 'packages/game/Rewards/SunflowersHud',
    component: SunflowersHudStory,
    tags: ['autodocs'],
    args: {
        accountSunflowers: 9034,
        cartSunflowers: 0,
        dailyRewardClaimable: false,
    },
    parameters: {
        docs: {
            description: {
                component:
                    'The sunflower balance chip in the garden HUD: it shows the balance minus sunflowers already in the cart and opens a card with the daily reward, recent activity and the way to the sunflower packages. Data comes from the garden test harness cache, and a local fetch mock answers the daily reward claim, so no request reaches the API.',
            },
        },
    },
    beforeEach: ({ args, parameters }) => {
        const originalFetch = globalThis.fetch;
        let dailyRewardClaimed = false;
        globalThis.fetch = async (input, init) => {
            const url = new URL(
                input instanceof Request ? input.url : String(input),
                window.location.href,
            );
            if (!url.pathname.startsWith('/api/gredice/'))
                return originalFetch(input, init);
            const route = url.pathname.replace('/api/gredice/api/', '');
            if (route === 'accounts/current/sunflowers/daily') {
                if (
                    init?.method === 'POST' &&
                    parameters.dailyRewardClaimFails === true
                )
                    return Response.json(
                        { error: 'Ovo je prikaz.' },
                        { status: 503 },
                    );
                if (init?.method === 'POST') dailyRewardClaimed = true;
                return Response.json({
                    canClaim:
                        Boolean(args.dailyRewardClaimable) &&
                        !dailyRewardClaimed,
                    current: { amount: 5, day: 1 },
                    next: { amount: 10, day: 2 },
                    streak: [],
                });
            }
            // A claim reloads the account, now with the reward added.
            if (dailyRewardClaimed && route === 'accounts/current')
                return Response.json({
                    id: 'test-account',
                    name: 'Test Account',
                });
            if (dailyRewardClaimed && route === 'accounts/current/sunflowers')
                return Response.json({
                    amount: (args.accountSunflowers ?? 0) + 5,
                    items: [],
                    nextCursor: null,
                });
            // Other refetches fail, so the cached preview data stays.
            return Response.json({ error: 'Ovo je prikaz.' }, { status: 503 });
        };
        return () => {
            globalThis.fetch = originalFetch;
        };
    },
} satisfies Meta<typeof SunflowersHudStory>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
    parameters: {
        docs: {
            description: {
                story: 'The closed chip with a balance and nothing in the cart.',
            },
        },
    },
};

export const BalanceCard: Story = {
    play: async ({ canvasElement }) => {
        const body = await openSunflowersCard(canvasElement);
        await expect(body.getByText('Dnevna aktivnost')).toBeVisible();
        await expect(
            body.getByText('Nema aktivnosti suncokreta'),
        ).toBeVisible();
    },
    parameters: {
        docs: {
            description: {
                story: 'The open card for an account without activity yet: daily activity, the empty history and the button to the sunflower overview.',
            },
        },
    },
};

export const Loading: Story = {
    render: () => <SunflowersHudLoadingStory />,
    parameters: {
        controls: { disable: true },
        docs: {
            description: {
                story: 'The chip stays in place with an amount skeleton while the account loads.',
            },
        },
    },
};

export const ZeroBalance: Story = {
    args: { accountSunflowers: 0 },
    parameters: {
        docs: {
            description: {
                story: 'An account without sunflowers yet.',
            },
        },
    },
};

export const LargeBalance: Story = {
    args: { accountSunflowers: 1284650 },
    parameters: {
        docs: {
            description: {
                story: 'A seven-digit balance shown in full. The garden shortens it on phones in the closeup view (`compactOnPhones`), which this harness leaves off.',
            },
        },
    },
};

export const CartPending: Story = {
    args: { cartSunflowers: 10470 },
    play: async ({ canvasElement }) => {
        const body = await openSunflowersCard(canvasElement);
        await expect(body.getByText('U košari')).toBeVisible();
    },
    parameters: {
        docs: {
            description: {
                story: 'Sunflowers in the cart are deducted from the chip, which can go negative and shows a cart badge. The open card lists the cart amount first.',
            },
        },
    },
};

export const PendingDetails: Story = {
    render: () => (
        <SunflowersPendingDetailsStory history={sunflowerVisualHistory} />
    ),
    parameters: {
        controls: { disable: true },
        docs: {
            description: {
                story: "The card's activity list on its own: the pending cart amount, then the latest grouped earnings and spending, limited to five rows.",
            },
        },
    },
};

export const DailyRewardAvailable: Story = {
    args: { dailyRewardClaimable: true },
    play: async ({ canvasElement }) => {
        const body = await openSunflowersCard(canvasElement);
        await expect(
            body.getByRole('button', { name: 'Preuzmi dnevnu nagradu' }),
        ).toBeVisible();
    },
    parameters: {
        docs: {
            description: {
                story: 'An unclaimed daily reward adds a +5 badge under the chip. The card offers the claim button but never claims on its own.',
            },
        },
    },
};

export const DailyRewardClaimed: Story = {
    args: { dailyRewardClaimable: true },
    play: async ({ canvasElement }) => {
        const body = await openSunflowersCard(canvasElement);
        await userEvent.click(
            body.getByRole('button', { name: 'Preuzmi dnevnu nagradu' }),
        );
        await expect(
            await body.findByText('Dnevna nagrada je preuzeta.'),
        ).toBeVisible();
    },
    parameters: {
        docs: {
            description: {
                story: 'After a claim the badge goes away, the card confirms the reward and the balance grows by five.',
            },
        },
    },
};

export const DailyRewardClaimFailed: Story = {
    args: { dailyRewardClaimable: true },
    play: async ({ canvasElement }) => {
        const body = await openSunflowersCard(canvasElement);
        await userEvent.click(
            body.getByRole('button', { name: 'Preuzmi dnevnu nagradu' }),
        );
        await expect(await body.findByRole('alert')).toHaveTextContent(
            'Nagradu trenutačno nije moguće preuzeti. Pokušaj ponovno.',
        );
        await expect(
            body.getByRole('button', { name: 'Preuzmi dnevnu nagradu' }),
        ).toBeEnabled();
    },
    parameters: {
        dailyRewardClaimFails: true,
        docs: {
            description: {
                story: 'When the claim fails, the card says so under the button, which stays available to try again. The balance and the +5 badge do not change.',
            },
        },
    },
};

export const PackagesPanel: Story = {
    render: () => <SunflowerPackagesPanelStory />,
    parameters: {
        layout: 'padded',
        controls: { disable: true },
        docs: {
            description: {
                story: 'The sunflower packages the card\'s "Pregled i kupnja suncokreta" button leads to: the one-time starter offer and the three main packages. Checkout fails in this preview, so a package without an upsell shows the retry warning.',
            },
        },
    },
};

export const PackagesUpsell: Story = {
    render: () => <SunflowerPackagesPanelStory />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(
            canvas.getByRole('button', {
                name: /Odaberi Mirna sezona za 99,99/u,
            }),
        );
        await expect(
            await canvas.findByText('Želiš veći saldo?'),
        ).toBeVisible();
    },
    parameters: {
        layout: 'padded',
        controls: { disable: true },
        docs: {
            description: {
                story: 'Choosing Mirna sezona first offers the larger Majstor vrtlar package.',
            },
        },
    },
};

export const PackagesInitialOfferUsed: Story = {
    render: () => <SunflowerPackagesPanelStory initialOfferUsed />,
    parameters: {
        layout: 'padded',
        controls: { disable: true },
        docs: {
            description: {
                story: 'Once the one-time offer is used, only the three main packages remain.',
            },
        },
    },
};

export const PackagesNarrow: Story = {
    render: () => <SunflowerPackagesPanelStory panelWidth={320} />,
    parameters: {
        layout: 'padded',
        controls: { disable: true },
        docs: {
            description: {
                story: 'A 320px column, as on phones: compact totals, with the breakdown behind a toggle.',
            },
        },
    },
};
