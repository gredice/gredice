import { DirectoryHeader } from '@apps/www/components/shared/DirectoryHeader';
import { PageFilterInput } from '@apps/www/components/shared/PageFilterInput';
import { GamePlantDiseaseIcon, GamePlantPestIcon } from '@gredice/ui/GameIcons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/www/Shared/DirectoryHeader',
    component: DirectoryHeader,
    tags: ['autodocs'],
    parameters: {
        nextjs: { appDirectory: true },
        docs: {
            description: {
                component:
                    'A catalogue heading pairs a subject illustration with the title. Search and actions move below the introduction in narrow columns.',
            },
        },
    },
    args: {
        visual: <GamePlantPestIcon aria-hidden className="size-full" />,
        tagline: 'Zdravlje biljaka',
        header: 'Štetnici biljaka',
        subHeader: 'Pronađi štetnika prema nazivu, simptomima ili biljci.',
    },
} satisfies Meta<typeof DirectoryHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithSearch: Story = {
    args: {
        children: (
            <PageFilterInput
                fieldName="plant-pest-search"
                searchParamName="pretraga"
                placeholder="Pretraži štetnike"
            />
        ),
    },
};

export const LongDetailTitle: Story = {
    args: {
        visual: <GamePlantDiseaseIcon aria-hidden className="size-full" />,
        tagline: 'Bolest',
        header: 'Bakterijska pjegavost rajčice i paprike',
        subHeader: undefined,
    },
};

export const Narrow: Story = {
    args: WithSearch.args,
    render: (args) => (
        <div className="max-w-72">
            <DirectoryHeader {...args} />
        </div>
    ),
};
