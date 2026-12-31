import { SubmitButton } from '@apps/app/components/shared/SubmitButton';
import { Input } from '@gredice/ui/Input';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const save = () => new Promise<void>((resolve) => setTimeout(resolve, 1500));

const meta = {
    title: 'apps/app/Forms/SubmitButton',
    component: SubmitButton,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Sends the `<form action={…}>` it sits in and stays disabled until the save is done, so a double click cannot create the same thing twice.',
            },
        },
    },
    args: { children: 'Spremi', pendingLabel: 'Spremanje…' },
    render: (args) => (
        <form action={save}>
            <Stack spacing={3}>
                <Input name="name" label="Naziv" defaultValue="Sjeme" />
                <Row justifyContent="end">
                    <SubmitButton {...args} />
                </Row>
            </Stack>
        </form>
    ),
} satisfies Meta<typeof SubmitButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const TwoChoices: Story = {
    parameters: {
        docs: {
            description: {
                story: 'Only the pressed button shows progress. The other one is disabled.',
            },
        },
    },
    render: () => (
        <form action={save}>
            <Row spacing={2}>
                <SubmitButton
                    name="decision"
                    value="reject"
                    variant="outlined"
                    pendingLabel="Odbijanje…"
                >
                    Odbij
                </SubmitButton>
                <SubmitButton
                    name="decision"
                    value="approve"
                    pendingLabel="Odobravanje…"
                >
                    Odobri
                </SubmitButton>
            </Row>
        </form>
    ),
};

export const OwnSubmitHandler: Story = {
    args: { loading: true },
    parameters: {
        docs: {
            description: {
                story: 'A form with its own `onSubmit` handler passes `loading`.',
            },
        },
    },
};
