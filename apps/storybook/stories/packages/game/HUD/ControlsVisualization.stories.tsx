import {
    ControlsVisualization,
    DesktopMoveControls,
    PinchGesture,
    RotateControls,
    ScrollWheelIndicator,
    TouchIndicator,
    VisualizationSection,
    WireframeCube,
} from '@packages/game/hud/controls-tooltip';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'packages/game/HUD/ControlsVisualization',
    component: ControlsVisualization,
    tags: ['autodocs'],
    args: {
        deviceType: 'desktop',
    },
    parameters: {
        docs: {
            description: {
                component:
                    'Animated visual guide that shows players how to pan, zoom, and rotate the garden — adapts between desktop (mouse/keyboard) and touch layouts. The demonstration is a CSS animation: it plays three rounds and rests, and stays still under reduced motion.',
            },
        },
    },
    decorators: [
        (Story) => (
            <div className="inline-block rounded-md bg-background p-2">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof ControlsVisualization>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Desktop: Story = {
    name: 'Showcase — Desktop',
    render: () => <ControlsVisualization deviceType="desktop" />,
};

export const Mobile: Story = {
    name: 'Showcase — Mobile',
    render: () => <ControlsVisualization deviceType="mobile" />,
};

export const ShortViewport: Story = {
    render: () => (
        <div className="w-72 [--available-height:16rem]">
            <ControlsVisualization
                deviceType="mobile"
                playing={false}
                heading={<h2 className="pb-2 font-semibold">Kontrole</h2>}
            />
        </div>
    ),
};

export const ViewOnlyDesktop: Story = {
    name: 'View only — Desktop',
    render: () => <ControlsVisualization deviceType="desktop" mode="view" />,
};

export const ViewOnlyMobile: Story = {
    name: 'View only — Mobile',
    render: () => <ControlsVisualization deviceType="mobile" mode="view" />,
};

export const MoveDesktop: Story = {
    name: 'Move — Desktop',
    render: () => (
        <VisualizationSection
            title="Pomak"
            label="Strelice"
            cube={<WireframeCube translateX={8} />}
            controls={<DesktopMoveControls activeKey="ArrowRight" />}
        />
    ),
};

export const MoveMobile: Story = {
    name: 'Move — Mobile',
    render: () => (
        <VisualizationSection
            title="Pomak"
            label="Povuci"
            cube={<WireframeCube translateX={8} />}
            controls={<TouchIndicator touchX={6} touchY={2} />}
        />
    ),
};

export const ZoomDesktop: Story = {
    name: 'Zoom — Desktop',
    render: () => (
        <VisualizationSection
            title="Zum"
            label="Kotačić"
            cube={<WireframeCube scale={1.1} />}
            controls={<ScrollWheelIndicator isZoomingIn progress={0.75} />}
        />
    ),
};

export const ZoomMobile: Story = {
    name: 'Zoom — Mobile',
    render: () => (
        <VisualizationSection
            title="Zum"
            label="Stisni"
            cube={<WireframeCube scale={0.9} />}
            controls={<PinchGesture spread={0.25} />}
        />
    ),
};

export const RotateDesktop: Story = {
    name: 'Rotate — Desktop',
    render: () => (
        <VisualizationSection
            title="Rotacija"
            label="Q / W"
            cube={<WireframeCube rotateY={40} />}
            controls={<RotateControls activeDirection="cw" showKeyHints />}
        />
    ),
};

export const RotateMobile: Story = {
    name: 'Rotate — Mobile',
    render: () => (
        <VisualizationSection
            title="Rotacija"
            label="Tipke"
            cube={<WireframeCube rotateY={-40} />}
            controls={
                <RotateControls activeDirection="ccw" showKeyHints={false} />
            }
        />
    ),
};
