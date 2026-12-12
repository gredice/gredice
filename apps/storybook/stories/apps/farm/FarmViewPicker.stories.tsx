import { FarmViewPicker } from '@apps/farm/components/FarmViewPicker';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

const meta = {
    title: 'apps/farm/Navigation/FarmViewPicker',
    component: FarmViewPicker,
    render: function Picker(args) {
        const [view, setView] = useState(args.value);
        return (
            <FarmViewPicker {...args} value={view} onValueChange={setView} />
        );
    },
    args: {
        value: 'bed',
        onValueChange: () => {},
        options: [
            { value: 'bed', label: 'Po gredici', icon: 'grid' },
            { value: 'action', label: 'Po radnji', icon: 'tasks' },
        ],
    },
} satisfies Meta<typeof FarmViewPicker>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Schedule: Story = {};
export const Beds: Story = {
    args: {
        value: 'map',
        options: [
            { value: 'map', label: 'Karta', icon: 'grid' },
            { value: 'list', label: 'Popis', icon: 'list' },
            {
                value: 'changes',
                label: 'Zahtjevi za promjenu',
                icon: 'clipboard',
            },
        ],
    },
};
