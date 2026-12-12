import { booleanFlagOptions } from '@gredice/js/featureFlags';
import { DebugPage } from '@gredice/ui/DebugPage';
import { FeatureFlagOverrideForm } from '@gredice/ui/FeatureFlagOverrides';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import type { ComponentProps } from 'react';
import { expect, userEvent, within } from 'storybook/test';

const gardenRows = [
    {
        key: 'addressDistanceVerification',
        description:
            'Provjera adrese i upozorenje ako je izvan područja dostave.',
    },
    {
        key: 'deliveryChargeAtCheckout',
        description: 'Naplata dostave pri završetku kupnje.',
    },
    {
        key: 'enableAdventCalendarDateSimulation',
        description:
            'Pregled probnog adventskog kalendara prema satu iz Debug HUD-a.',
    },
    { key: 'enableDebugCloseup' },
    {
        key: 'enableDebugHud',
        description: 'Prikaz mjerenja i postavki scene u vrtu.',
    },
    {
        key: 'enableGardenWebGpu',
        description:
            'Prikaz vrta uz WebGPU i prijelaz na WebGL 2 ako WebGPU nije dostupan.',
    },
].map((row) => ({
    ...row,
    effectiveLabel: row.key === 'enableDebugHud' ? 'On' : 'Off',
    selectedValue: row.key === 'enableDebugHud' ? 'true' : '',
    options: booleanFlagOptions.map(({ value, label }) => ({
        value: String(value),
        label,
    })),
}));

const saveAction: ComponentProps<typeof FeatureFlagOverrideForm>['saveAction'] =
    async () => ({
        success: true,
        message: 'Vrijednosti su spremljene.',
    });

const meta = {
    title: 'packages/ui/Showcases/Feature flag overrides',
    component: FeatureFlagOverrideForm,
    tags: ['autodocs'],
    parameters: { layout: 'fullscreen' },
    args: {
        rows: gardenRows,
        saveAction,
    },
    render: (args) => (
        <DebugPage appName="Vrt" activePage="flags">
            <h1 className="mb-4 text-2xl font-bold tracking-tight">
                Zastavice značajki
            </h1>
            <FeatureFlagOverrideForm {...args} />
        </DebugPage>
    ),
} satisfies Meta<typeof FeatureFlagOverrideForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const MultipleValues: Story = {
    args: {
        rows: [
            {
                key: 'farmOperationCompletionSyncMode',
                effectiveLabel: 'Enabled',
                selectedValue: '',
                options: [
                    { label: 'Off', value: '"off"' },
                    { label: 'Drain only', value: '"drain_only"' },
                    { label: 'Enabled', value: '"enabled"' },
                ],
            },
        ],
    },
};

export const Empty: Story = { args: { rows: [] } };

export const FilteredWithChanges: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.selectOptions(
            canvas.getByLabelText('enableGardenWebGpu'),
            'true',
        );
        await userEvent.type(canvas.getByRole('searchbox'), 'debug');
        await expect(canvas.getAllByRole('combobox')).toHaveLength(3);
        await expect(canvas.getByRole('status')).toHaveTextContent(
            'Nespremljene promjene · 1',
        );
        const data = new FormData(
            canvas.getByRole('button', { name: 'Spremi' }).closest('form') ??
                undefined,
        );
        await expect(data.get('enableGardenWebGpu')).toBe('true');
    },
};

export const SaveError: Story = {
    args: {
        saveAction: async () => ({
            success: false,
            message: 'Odaberi ponuđene vrijednosti i pokušaj ponovno.',
        }),
    },
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.selectOptions(
            canvas.getByLabelText('enableGardenWebGpu'),
            'true',
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Spremi' }));
        await expect(await canvas.findByRole('alert')).toBeVisible();
        await expect(canvas.getByLabelText('enableGardenWebGpu')).toHaveValue(
            'true',
        );
    },
};
