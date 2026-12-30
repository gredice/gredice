import { RegionalCalendarTable } from '@apps/www/components/plants/RegionalCalendarTable';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { plantArchiveStoryPlants } from './plantArchiveStoryData';

const meta = {
    title: 'apps/www/Plants/RegionalCalendarTable',
    component: RegionalCalendarTable,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The Plants calendar compares annual windows for continental Croatia. Each row provides activity names and dates for screen readers. Hover over a bar to see its date range.',
            },
        },
    },
    args: {
        plants: plantArchiveStoryPlants,
        currentMonth: 11,
        selectedMonth: null,
    },
} satisfies Meta<typeof RegionalCalendarTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SelectedMonth: Story = { args: { selectedMonth: 10 } };
export const Garlic: Story = {
    args: { plants: plantArchiveStoryPlants.slice(0, 1), activity: 'sowing' },
};
export const NoPeriods: Story = {
    args: {
        plants: plantArchiveStoryPlants.slice(0, 1).map((plant) => ({
            ...plant,
            calendar: {
                propagating: [],
                planting: [],
                sowing: [],
                harvest: [],
            },
        })),
    },
};
export const Mobile: Story = {
    decorators: [
        (Story) => (
            <div className="max-w-[360px]">
                <Story />
            </div>
        ),
    ],
};
