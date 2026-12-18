import { FarmTaskRowContent } from '@apps/farm/components/FarmTaskRowContent';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/farm/Schedule/FarmTaskRowContent',
    component: FarmTaskRowContent,
    args: {
        label: 'Obrezivanje · rajčica',
        summary: {
            location: 'Gredica 12 · Polje 3',
            durationMinutes: 20,
            assignment: 'Dodijeljeno meni',
            requestNote: 'Sačuvajte zdrave listove.',
        },
        state: 'actionable',
        assignment: 'mine',
        overdue: false,
        planting: false,
    },
    render: (args) => (
        <div className="farm-list max-w-md">
            <button
                type="button"
                className="flex w-full min-w-0 items-center gap-2 px-3 py-2.5 text-left hover:bg-muted/50 max-[359px]:px-2"
            >
                <FarmTaskRowContent {...args} />
            </button>
        </div>
    ),
} satisfies Meta<typeof FarmTaskRowContent>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Assigned: Story = {};
export const Featured: Story = { args: { featured: true } };
export const Overdue: Story = { args: { overdue: true } };
export const AssignedToTeamMember: Story = { args: { assignment: 'other' } };
export const Pending: Story = { args: { state: 'pendingVerification' } };
export const Confirmed: Story = { args: { state: 'completed' } };
export const Failed: Story = { args: { state: 'failed' } };
export const Sowing: Story = {
    args: {
        planting: true,
        label: 'Sijanje tikvica',
        assignment: 'shared',
        summary: {
            location: 'Gredica 6 · Polja 7, 8, 10, 11',
            durationMinutes: 5,
        },
    },
};
