import { DateTimeField } from '@apps/app/components/shared/fields/DateTimeField';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Forms/DateTimeField',
    component: DateTimeField,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Date and time on the admin’s own clock. The form sends the exact moment, because the server may run in another time zone. Read it on the server with `formInstant`.',
            },
        },
    },
    args: {
        name: 'startAt',
        label: 'Početak',
        defaultValue: '2026-12-28T07:00:00.000Z',
    },
    render: (args) => (
        <div className="w-72">
            <DateTimeField {...args} />
        </div>
    ),
} satisfies Meta<typeof DateTimeField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = {
    args: { defaultValue: null, label: 'Kraj (opcionalno)' },
};
export const Disabled: Story = { args: { disabled: true } };
