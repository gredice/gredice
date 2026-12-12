import { SettingsCard } from '@apps/app/app/admin/settings/_components/SettingsCard';
import { SettingsCardBody } from '@apps/app/app/admin/settings/_components/SettingsCardBody';
import { SettingsCardFooter } from '@apps/app/app/admin/settings/_components/SettingsCardFooter';
import { SettingsFormMessage } from '@apps/app/app/admin/settings/_components/SettingsFormMessage';
import { SettingsLayout } from '@apps/app/app/admin/settings/_components/SettingsLayout';
import { SettingsSection } from '@apps/app/app/admin/settings/_components/SettingsSection';
import { settingsSectionGroups } from '@apps/app/app/admin/settings/settingsSections';
import { DesktopNavCollapseOnMount } from '@apps/app/components/admin/navigation/DesktopNavCollapseOnMount';
import { DesktopNavProvider } from '@apps/app/components/admin/navigation/DesktopNavProvider';
import { Button } from '@gredice/ui/Button';
import { Input } from '@gredice/ui/Input';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const sections = settingsSectionGroups.flatMap((group) => [...group.sections]);

// Stands in for the admin content panel that frames the page.
const panelClassName =
    'bg-[var(--admin-page-content-background)] p-3 [--admin-page-content-background:hsl(var(--background))] md:p-4';

const meta = {
    title: 'apps/app/Admin/Settings/SettingsLayout',
    component: SettingsLayout,
    tags: ['autodocs'],
    decorators: [
        (Story) => (
            <DesktopNavProvider>
                <Story />
            </DesktopNavProvider>
        ),
    ],
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'SettingsLayout displays one category from the admin sidebar. On phones and with the panel closed, the heading opens a category menu. Switch categories and return to check that edits persist.',
            },
        },
    },
    args: {
        children: sections.map((section) => (
            <SettingsSection
                key={section.id}
                section={section}
                description={`Postavke odjeljka „${section.title}”.`}
            >
                <SettingsCard
                    title={`Postavka: ${section.title}`}
                    description="Opis postavke i onoga na što utječe."
                >
                    <form>
                        <SettingsCardBody>
                            <div className="max-w-xl">
                                <Input
                                    name={`${section.id}-value`}
                                    label="Vrijednost"
                                    placeholder="npr. C1234567890"
                                    fullWidth
                                />
                            </div>
                        </SettingsCardBody>
                        <SettingsCardFooter>
                            <SettingsFormMessage state={null} />
                            <Button type="button">Spremi</Button>
                        </SettingsCardFooter>
                    </form>
                </SettingsCard>
            </SettingsSection>
        )),
    },
    render: (args) => (
        <div className={panelClassName}>
            <SettingsLayout {...args} />
        </div>
    ),
} satisfies Meta<typeof SettingsLayout>;

export default meta;

type Story = StoryObj<typeof meta>;

/** The full sidebar supplies category navigation outside this content panel. */
export const Default: Story = {};

/** The same grouped menu is available on phones and with the panel closed. */
export const Collapsed: Story = {
    render: (args) => (
        <div className="max-w-md border-x">
            <DesktopNavCollapseOnMount />
            <div className={panelClassName}>
                <SettingsLayout {...args} />
            </div>
        </div>
    ),
};
