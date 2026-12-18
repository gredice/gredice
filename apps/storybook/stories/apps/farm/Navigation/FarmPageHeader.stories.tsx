import { FarmHandbook } from '@apps/farm/app/FarmHandbook';
import { HandbookDetailCard } from '@apps/farm/app/HandbookDetailCard';
import { FarmPage } from '@apps/farm/components/FarmPage';
import { FarmPageHeader } from '@apps/farm/components/FarmPageHeader';
import { FarmSearch } from '@apps/farm/components/FarmSearch';
import { HomeButton } from '@apps/farm/components/HomeButton';
import { Info } from '@gredice/ui/icons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';

const meta = {
    title: 'apps/farm/Navigation/FarmPageHeader',
    component: FarmPageHeader,
    parameters: { nextjs: { appDirectory: true }, layout: 'fullscreen' },
    args: {
        title: 'Biljke',
        back: (
            <HomeButton
                className="-ml-2"
                href="/more"
                title="Povratak na Više"
            />
        ),
    },
    render: (args) => (
        <FarmPage>
            <FarmPageHeader {...args} />
            <FarmHandbook
                kind="plants"
                items={[
                    { id: 1, information: { name: 'Cherry rajčica' } },
                    { id: 2, information: { name: 'Bosiljak' } },
                    { id: 3, information: { name: 'Rana slatka paprika' } },
                ]}
            />
        </FarmPage>
    ),
} satisfies Meta<typeof FarmPageHeader>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Handbook: Story = {};
export const Empty: Story = {
    render: (args) => (
        <FarmPage>
            <FarmPageHeader {...args} />
            <FarmHandbook kind="plants" items={[]} />
        </FarmPage>
    ),
};
export const Search: Story = {
    args: { title: 'Gredice', back: null, subtitle: '22 aktivne gredice' },
    render: function SearchView(args) {
        const [value, setValue] = useState('');
        return (
            <FarmPage>
                <FarmPageHeader {...args} />
                <FarmSearch
                    value={value}
                    onChange={setValue}
                    label="Broj gredice, biljka ili sorta"
                />
            </FarmPage>
        );
    },
};
export const LongTitle: Story = {
    args: {
        title: 'Visoka rajčica za uzgoj u zaštićenom prostoru',
        actions: (
            <button type="button" className="farm-action">
                Javna stranica
            </button>
        ),
    },
    render: (args) => (
        <FarmPage>
            <FarmPageHeader {...args} />
            <HandbookDetailCard icon={Info} title="Opis">
                Rajčica za uzgoj uz potporanj.
            </HandbookDetailCard>
        </FarmPage>
    ),
};
