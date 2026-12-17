import {
    EntityDetailsPanelCard,
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
    EntityDetailsPropertyList,
} from '@apps/app/components/admin/details';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'apps/app/Records/EntityDetails',
    component: EntityDetailsPropertiesProvider,
    tags: ['autodocs'],
    parameters: {
        layout: 'padded',
        docs: {
            description: {
                component:
                    'The header opens a sheet on phones and tablets. Desktop records use a separate, persistent side column.',
            },
        },
    },
} satisfies Meta<typeof EntityDetailsPropertiesProvider>;
export default meta;
type Story = StoryObj<typeof meta>;

export const User: Story = {
    render: () => (
        <EntityDetailsPropertiesProvider>
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Ana Šimić · Poljoprivrednik</h2>
                <EntityDetailsPropertiesToggle />
            </header>
            <EntityDetailsPropertiesLayout
                properties={
                    <EntityDetailsPropertiesPanel>
                        <EntityDetailsPanelCard title="Korisnik">
                            <EntityDetailsPropertyList
                                items={[
                                    {
                                        id: 'username',
                                        label: 'Korisničko ime',
                                        value: 'ana.simic@example.test',
                                    },
                                    {
                                        id: 'id',
                                        label: 'ID korisnika',
                                        value: '0bd0522b-fc42-40ad-838a-c4ecd98ce4a6',
                                        mono: true,
                                    },
                                    {
                                        id: 'role',
                                        label: 'Uloga',
                                        value: 'Poljoprivrednik',
                                    },
                                ]}
                            />
                        </EntityDetailsPanelCard>
                    </EntityDetailsPropertiesPanel>
                }
            >
                <a className="text-primary underline" href="#racun">
                    Račun #4a1902fe
                </a>
                <h3 className="mt-4 font-medium">Povijest prijava</h3>
                <p className="text-sm text-muted-foreground">Nema prijava.</p>
            </EntityDetailsPropertiesLayout>
        </EntityDetailsPropertiesProvider>
    ),
};
