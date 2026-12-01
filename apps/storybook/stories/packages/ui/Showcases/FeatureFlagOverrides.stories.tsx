import { FeatureFlagOverrideForm } from '@gredice/ui/FeatureFlagOverrides';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'packages/ui/Showcases/Feature flag overrides',
    component: FeatureFlagOverrideForm,
    args: {
        rows: [
            {
                key: 'enableDebugHud',
                description: 'Show diagnostics in the Garden HUD.',
                effectiveLabel: 'On',
                selectedValue: 'true',
                options: [
                    { label: 'Off', value: 'false' },
                    { label: 'On', value: 'true' },
                ],
            },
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
        saveAction: async () => ({
            success: true,
            message: 'Vrijednosti su spremljene.',
        }),
    },
} satisfies Meta<typeof FeatureFlagOverrideForm>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
