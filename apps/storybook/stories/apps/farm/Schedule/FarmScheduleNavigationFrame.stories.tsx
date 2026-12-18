import { FarmScheduleLoadingState } from '@apps/farm/app/schedule/FarmScheduleLoadingState';
import { FarmScheduleNavigationFrame } from '@apps/farm/app/schedule/FarmScheduleNavigationFrame';
import { Printer } from '@gredice/ui/icons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/farm/Schedule/FarmScheduleNavigationFrame',
    component: FarmScheduleNavigationFrame,
    parameters: { nextjs: { appDirectory: true }, layout: 'fullscreen' },
    args: {
        selectedDateKey: '2026-07-15',
        labelPrintSlot: (
            <button type="button" className="farm-action" aria-label="Etikete">
                <Printer className="size-4" aria-hidden />
            </button>
        ),
        children: <p className="farm-empty">Nema zadataka za odabrani dan.</p>,
    },
} satisfies Meta<typeof FarmScheduleNavigationFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Loading: Story = { render: () => <FarmScheduleLoadingState /> };
