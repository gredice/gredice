import { FactStrip } from '@apps/www/components/shared/FactStrip';
import { FIELD_SIZE_LABEL } from '@gredice/js/plants';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/www/Shared/FactStrip',
    component: FactStrip,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'FactStrip is the framed row of large figures under a public hero: the landing page shows live platform statistics, the raised bed page the bed dimensions. Two columns on phones, four from `lg`.',
            },
        },
    },
    args: {
        label: 'Gredica u brojkama',
        facts: [
            {
                key: 'area',
                value: '2 m²',
                label: 'površina gredice (2 × 1 m)',
            },
            { key: 'fields', value: '18', label: 'polja za planiranje sadnje' },
            {
                key: 'field-size',
                value: FIELD_SIZE_LABEL,
                compact: true,
                label: 'veličina jednog polja',
            },
            {
                key: 'height',
                value: '20 cm',
                label: 'visina podignute gredice',
            },
        ],
    },
    render: (args) => (
        <div className="max-w-6xl p-4">
            <FactStrip {...args} />
        </div>
    ),
} satisfies Meta<typeof FactStrip>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RaisedBedDimensions: Story = {};

export const LongLabels: Story = {
    args: {
        facts: [
            {
                key: 'area',
                value: '2 m²',
                label: 'površina gredice od 2 × 1 m na partnerskom OPG-u u Bosiljevu',
            },
            {
                key: 'fields',
                value: '18',
                label: 'polja za planiranje sadnje, svako sa svojim biljkama',
            },
            {
                key: 'field-size',
                value: FIELD_SIZE_LABEL,
                compact: true,
                label: 'veličina jednog polja; broj biljaka ovisi o vrsti i razmaku sadnje',
            },
            {
                key: 'height',
                value: '20 cm',
                label: 'visina podignute gredice, uz tlocrt od 2 × 1 m i 18 polja',
            },
        ],
    },
};
