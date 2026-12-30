import { SubmitButton } from '@apps/app/components/shared/SubmitButton';
import { UnsavedChangesGuard } from '@apps/app/components/shared/UnsavedChangesGuard';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Forms/UnsavedChangesGuard',
    component: UnsavedChangesGuard,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Sits inside a form and shows nothing. Change the name and press “Odustani”: the browser asks first. Without a change it does not ask. It sees links, Back and closing the tab, not `router.push`.',
            },
        },
    },
    render: (args) => (
        <form
            action={async () => {
                await new Promise((resolve) => setTimeout(resolve, 800));
            }}
        >
            <UnsavedChangesGuard {...args} />
            <Stack spacing={3}>
                <Input name="name" label="Naziv" defaultValue="Sjeme" />
                <Row spacing={2} justifyContent="end">
                    <Button href="/admin/inventory" variant="plain">
                        Odustani
                    </Button>
                    <SubmitButton pendingLabel="Spremanje…">
                        Spremi
                    </SubmitButton>
                </Row>
            </Stack>
        </form>
    ),
} satisfies Meta<typeof UnsavedChangesGuard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
