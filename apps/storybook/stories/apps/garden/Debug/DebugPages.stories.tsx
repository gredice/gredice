import { DebugScenePage } from '@apps/garden/app/debug/DebugScenePage';
import DebugIndexPage from '@apps/garden/app/debug/page';
import { Button } from '@gredice/ui/Button';
import { GameGardenIcon } from '@gredice/ui/GameIcons';
import { Reset } from '@gredice/ui/icons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/garden/Debug/DebugPages',
    component: DebugIndexPage,
    parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DebugIndexPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Launcher: Story = {};

export const Viewer: Story = {
    render: () => (
        <DebugScenePage
            title="FireflyJar"
            actions={
                <Button
                    variant="soft"
                    disabled
                    startDecorator={<Reset className="size-4" />}
                >
                    Vrati zadano
                </Button>
            }
        >
            <div className="grid h-full place-items-center bg-sky-100">
                <GameGardenIcon className="size-48" />
            </div>
        </DebugScenePage>
    ),
};
