import { FarmTaskDetail } from '@apps/farm/app/schedule/FarmTaskDetail';
import { ScheduleTaskStatusChip } from '@apps/farm/app/schedule/ScheduleTaskStatusChip';
import { Button } from '@gredice/ui/Button';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/farm/Schedule/FarmTaskDetail',
    component: FarmTaskDetail,
    args: {
        label: 'Obrezivanje · rajčica',
        trigger: <Button>Otvori zadatak</Button>,
        summary: {
            location: 'Gredica 12 · Polje 3',
            assignment: 'Dodijeljeno meni',
            durationMinutes: 20,
            requestNote: 'Sačuvajte zdrave listove.',
        },
    },
} satisfies Meta<typeof FarmTaskDetail>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Operation: Story = {};
export const Sowing: Story = {
    args: {
        label: 'Sijanje tikvica',
        summary: {
            location: 'Gredica 6 · Polja 7, 8, 10, 11',
            sowingDestination: 'Sijanje izravno u gredicu',
            durationMinutes: 5,
        },
    },
};
export const Pending: Story = {
    args: { status: <ScheduleTaskStatusChip state="pendingVerification" /> },
};
