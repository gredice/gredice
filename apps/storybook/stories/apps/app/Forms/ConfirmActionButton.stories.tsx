import { ConfirmActionButton } from '@apps/app/components/shared/ConfirmActionButton';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const finish = (): Promise<unknown> =>
    new Promise((resolve) => setTimeout(resolve, 1000));

const meta = {
    title: 'apps/app/Forms/ConfirmActionButton',
    component: ConfirmActionButton,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Asks before an action that cannot be undone, moves money or a tax document, or messages a customer. Name the record, say what happens and repeat the verb on the confirm button.',
            },
        },
    },
    args: {
        action: finish,
        children: 'Obriši zalihu',
        color: 'danger',
        confirmLabel: 'Obriši zalihu',
        dialogTitle: 'Brisanje zalihe',
        explanation: 'Obrisat će se i 48 artikala. To se ne može poništiti.',
        question: 'Obrisati zalihu „Sjeme”?',
        variant: 'outlined',
    },
} satisfies Meta<typeof ConfirmActionButton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FailureOnThePage: Story = {
    args: {
        action: async () => {
            await finish();
            return {
                success: false,
                message: 'Zaliha se koristi u otvorenoj narudžbi.',
            };
        },
    },
    parameters: {
        docs: {
            description: {
                story: 'The dialog closes before the action runs, so a failure appears under the button.',
            },
        },
    },
};

export const TypedName: Story = {
    args: {
        expectedConfirm: 'Sjeme',
        promptLabel: 'Za potvrdu upiši naziv zalihe',
    },
};
