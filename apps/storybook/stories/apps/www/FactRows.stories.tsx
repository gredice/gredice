import { FactRows } from '@apps/www/components/shared/FactRows';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/www/Shared/FactRows',
    component: FactRows,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'FactRows is a short list of terms and their values beside the copy of a timeline step, such as how far ahead a sowing or a delivery is scheduled. A long pair wraps onto two lines inside its row.',
            },
        },
    },
    args: {
        rows: [
            { term: 'Najraniji termin', value: 'sutra' },
            {
                term: 'Od 1. prosinca do kraja veljače',
                value: 'do 180 dana unaprijed',
            },
            {
                term: 'Od ožujka do kraja studenoga',
                value: 'do 3 kalendarska mjeseca',
            },
        ],
    },
    render: (args) => (
        <div className="w-[min(34rem,90vw)]">
            <FactRows {...args} />
        </div>
    ),
} satisfies Meta<typeof FactRows>;

export default meta;

type Story = StoryObj<typeof meta>;

export const SowingSchedule: Story = {};

export const DeliverySchedule: Story = {
    args: {
        rows: [
            { term: 'Najraniji termin', value: 'za 48 sati' },
            { term: 'Trajanje termina', value: '2 sata' },
        ],
    },
};
