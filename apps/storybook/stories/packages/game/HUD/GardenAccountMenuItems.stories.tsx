import {
    CreateOnlySandboxGardenAccountMenuItemsStory,
    DefaultGardenMutationGateStory,
    EmptyGardenAccountMenuItemsStory,
    GardenAccountMenuItemsStory,
    SandboxFirstGardenAccountMenuItemsStory,
    SingleRealGardenAccountMenuItemsStory,
} from '@apps/garden/tests/GardenAccountMenuItemsStory';
import { GardenAccountMenuItems } from '@packages/game/hud/GardenAccountMenuItems';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

// Opens the harness menu the way the component test does and returns the menu.
async function openAccountMenu(canvasElement: HTMLElement) {
    await userEvent.click(
        await within(canvasElement).findByRole('button', {
            name: 'Otvori izbornik',
        }),
    );
    const menu = await within(canvasElement.ownerDocument.body).findByRole(
        'menu',
    );
    await waitFor(() => expect(menu).toBeVisible());
    return within(menu);
}

// Hovers "Vrtovi za igru" so the playground garden submenu opens beside it.
async function openPlaygroundGardens(canvasElement: HTMLElement) {
    const menu = await openAccountMenu(canvasElement);
    await userEvent.hover(
        menu.getByRole('menuitem', { name: /^Vrtovi za igru/ }),
    );
    const body = within(canvasElement.ownerDocument.body);
    await waitFor(() => expect(body.getByText('Vrt za igru 1')).toBeVisible());
    return body;
}

const meta = {
    title: 'packages/game/HUD/GardenAccountMenuItems',
    component: GardenAccountMenuItems,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'The garden and account switcher inside the in-game account menu (AccountHud), shown with the seeded accounts from the garden component-test harness: real gardens grouped by account with a default-garden bookmark when there are several, and playground gardens in the "Vrtovi za igru" submenu with create on the same row. Each story opens the menu in its play function (the docs page leaves it closed); account switches and default-garden changes are answered locally, and other Gredice API calls fail instead of reaching a live service.',
            },
        },
    },
    beforeEach: () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async (input, init) => {
            const url = String(input instanceof Request ? input.url : input);
            if (!url.includes('/api/gredice/')) {
                return originalFetch(input, init);
            }
            // The menu ignores these response bodies; it only needs success.
            if (url.endsWith('/api/accounts/switch')) {
                return Response.json({ success: true });
            }
            if (url.endsWith('/api/accounts/gardens/default')) {
                return Response.json({ success: true });
            }
            return Response.json(
                { error: 'Ovo je prikaz izbornika.' },
                { status: 503 },
            );
        };
        return () => {
            globalThis.fetch = originalFetch;
        };
    },
} satisfies Meta<typeof GardenAccountMenuItems>;

export default meta;

type Story = StoryObj<typeof meta>;

/** Two accounts: each real garden under its account name with a default-garden bookmark, then the playground row with its create action. "Test" is the open garden. */
export const SeveralGardens: Story = {
    render: () => <GardenAccountMenuItemsStory />,
    play: async ({ canvasElement }) => {
        const menu = await openAccountMenu(canvasElement);
        await expect(menu.getByText('other@example.com račun')).toBeVisible();
        await expect(
            menu.getByRole('menuitem', { name: 'Drugi vrt' }),
        ).toBeVisible();
        await expect(menu.getByTitle('Kreiraj vrt za igru')).toBeVisible();
    },
};

/** The open garden is a playground garden, so no real garden is checked; the submenu shows it checked, with its delete action. */
export const CurrentPlaygroundGarden: Story = {
    render: () => <SandboxFirstGardenAccountMenuItemsStory />,
    play: async ({ canvasElement }) => {
        const body = await openPlaygroundGardens(canvasElement);
        await expect(body.getByTitle('Obriši Vrt za igru 1')).toBeVisible();
    },
};

/** "Test" is the default garden: its bookmark is filled and cannot be chosen again. */
export const DefaultGardenMarked: Story = {
    render: () => <DefaultGardenMutationGateStory />,
    decorators: [
        (Story) => (
            <div className="min-h-96 p-4">
                <Story />
            </div>
        ),
    ],
    play: async ({ canvasElement }) => {
        const menu = await openAccountMenu(canvasElement);
        await expect(menu.getByTitle('Test je zadani vrt')).toHaveAttribute(
            'data-default-garden',
            'true',
        );
    },
};

/** One account with one real garden: no account names and no default-garden bookmarks. */
export const SingleRealGarden: Story = {
    render: () => <SingleRealGardenAccountMenuItemsStory />,
    play: async ({ canvasElement }) => {
        const menu = await openAccountMenu(canvasElement);
        await expect(
            menu.getByRole('menuitem', { name: 'Test' }),
        ).toBeVisible();
        await expect(menu.queryAllByTitle(/zadani vrt/)).toHaveLength(0);
    },
};

/** No playground gardens yet: "Vrtovi za igru" is a plain row with only the create action, not a submenu. */
export const CreateOnlyPlayground: Story = {
    render: () => <CreateOnlySandboxGardenAccountMenuItemsStory />,
    play: async ({ canvasElement }) => {
        const menu = await openAccountMenu(canvasElement);
        await expect(menu.getByTitle('Kreiraj vrt za igru')).toBeVisible();
        await expect(
            menu.queryAllByRole('menuitem', { name: /^Vrtovi za igru/ }),
        ).toHaveLength(0);
    },
};

/** An account without gardens sees the empty message and, as in AccountHud, a row that opens the garden overview. */
export const NoGardens: Story = {
    args: { onGardenOverviewOpen: fn() },
    render: ({ onGardenOverviewOpen }) => (
        <EmptyGardenAccountMenuItemsStory
            onGardenOverviewOpen={onGardenOverviewOpen}
        />
    ),
    play: async ({ canvasElement }) => {
        const menu = await openAccountMenu(canvasElement);
        await expect(menu.getByText('Još nemaš svoj vrt')).toBeVisible();
        await expect(
            menu.getByRole('menuitem', { name: 'Pregled tvojih vrtova' }),
        ).toBeVisible();
    },
};

/** At phone width the playground gardens stay in a submenu that fits on screen. */
export const MobilePlaygroundSubmenu: Story = {
    render: () => <GardenAccountMenuItemsStory />,
    globals: { viewport: { value: 'mobile1' } },
    play: async ({ canvasElement }) => {
        await openPlaygroundGardens(canvasElement);
    },
};
