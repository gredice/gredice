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
    defaultValue: String(row.key === 'enableDebugCloseup'),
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
    title: 'packages/ui/Internal Tools/FeatureFlagOverrideForm',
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

export const ResetOverride: Story = {
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const hud = canvas.getByRole('switch', { name: 'enableDebugHud' });
        const closeup = canvas.getByRole('switch', {
            name: 'enableDebugCloseup',
        });
        await expect(hud).toBeChecked();
        await userEvent.click(closeup);
        await expect(closeup).not.toBeChecked();
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Vrati enableDebugHud na zadano',
            }),
        );
        await expect(hud).not.toBeChecked();
        const data = new FormData(hud.closest('form') ?? undefined);
        await expect(data.getAll('enableDebugHud')).toEqual(['']);
        await expect(data.getAll('enableDebugCloseup')).toEqual(['false']);
        await userEvent.click(
            canvas.getByRole('button', {
                name: 'Vrati enableDebugCloseup na zadano',
            }),
        );
        await expect(closeup).toBeChecked();
        await expect(
            canvas.queryByRole('button', { name: /Vrati enable/ }),
        ).toBeNull();
    },
};

export const MultipleValues: Story = {
    args: {
        rows: [
            {
                key: 'farmOperationCompletionSyncMode',
                defaultValue: '"enabled"',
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
        await userEvent.click(
            canvas.getByRole('switch', { name: 'enableGardenWebGpu' }),
        );
        await userEvent.type(canvas.getByRole('searchbox'), 'debug');
        await expect(canvas.getAllByRole('switch')).toHaveLength(3);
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
        await userEvent.click(
            canvas.getByRole('switch', { name: 'enableGardenWebGpu' }),
        );
        await userEvent.click(canvas.getByRole('button', { name: 'Spremi' }));
        await expect(await canvas.findByRole('alert')).toBeVisible();
        await expect(canvas.getByLabelText('enableGardenWebGpu')).toBeChecked();
    },
};
