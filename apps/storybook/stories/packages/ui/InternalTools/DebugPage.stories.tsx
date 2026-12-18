import { DebugPage, DebugToolList } from '@gredice/ui/DebugPage';
import { GameReceiptIcon, GameTagIcon } from '@gredice/ui/GameIcons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'packages/ui/Internal Tools/DebugPage',
    component: DebugPage,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
    args: {
        appName: 'Farma',
        activePage: 'overview',
        children: (
            <>
                <h1 className="mb-4 text-2xl font-bold tracking-tight">
                    Etikete
                </h1>
                <DebugToolList
                    tools={[
                        {
                            href: '/debug/labels',
                            title: 'Pregled etikete berbe',
                            description:
                                'Prilagodi podatke i provjeri izgled etikete prije ispisa.',
                            icon: <GameTagIcon />,
                        },
                        {
                            href: '/debug/label-printer',
                            title: 'Provjera pisača',
                            description:
                                'Poveži Niimbot, provjeri status pisača i pokreni probni ispis.',
                            icon: <GameReceiptIcon />,
                        },
                    ]}
                />
            </>
        ),
    },
} satisfies Meta<typeof DebugPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {};

export const Loading: Story = {
    args: {
        activePage: 'flags',
        children: (
            <p role="status" className="rounded-2xl border bg-card p-5 text-sm">
                Učitavanje zastavica…
            </p>
        ),
    },
};

export const Standalone: Story = {
    args: {
        appName: 'Novosti',
        activePage: undefined,
        homePath: '/novosti',
        children: (
            <p className="rounded-2xl border bg-card p-5 text-sm">
                Prijavi se s administratorskim računom za pristup postavkama.
            </p>
        ),
    },
};
