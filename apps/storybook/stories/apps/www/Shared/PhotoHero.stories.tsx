import { PhotoHero } from '@apps/www/components/shared/PhotoHero';
import { Mobile, Ruler, Sprout } from '@gredice/ui/icons';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const blobOrigin = 'https://myegtvromcktt2y7.public.blob.vercel-storage.com';

const meta = {
    title: 'apps/www/Shared/PhotoHero',
    component: PhotoHero,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen',
        docs: {
            description: {
                component:
                    'PhotoHero opens a public content page the way the landing page opens: an amber chip, the page title with a brand-coloured ending, the "Složi svoju gredicu" action and one secondary link, beside a framed field photo with a single compact note. The raised bed and sowing pages use it.',
            },
        },
    },
    args: {
        chipIcon: <Ruler aria-hidden />,
        chip: '2 × 1 m · 18 polja · samo tvoja',
        title: (
            <>
                Podignuta gredica{' '}
                <span className="text-brand">od 2&nbsp;m², samo tvoja.</span>
            </>
        ),
        description:
            'Tvoj prostor za uzgoj na partnerskom OPG-u, od pripreme tla do dostave ubranih plodova.',
        secondaryAction: { href: '/cjenik', label: 'Pogledaj cjenik' },
        photo: {
            src: `${blobOrigin}/raised-beds/raised-beds-field-001-3BHUG42MQeRFFVQuvYh5FJSLk6lPGM.jpg`,
            alt: 'Drvene podignute gredice s brojčanim oznakama, napunjene tlom',
        },
        note: {
            visual: <Ruler className="size-7 text-brand" />,
            title: 'Svaka gredica ima svoj kod',
            description: 'Vidiš ga u aplikaciji i na fotografijama s terena.',
        },
    },
    render: (args) => (
        <div className="mx-auto max-w-7xl p-4 sm:p-6">
            <PhotoHero {...args} />
        </div>
    ),
} satisfies Meta<typeof PhotoHero>;

export default meta;

type Story = StoryObj<typeof meta>;

export const RaisedBed: Story = {};

export const Sowing: Story = {
    args: {
        chipIcon: <Sprout aria-hidden />,
        chip: 'Sjetva već od 1,99 € po biljci',
        title: (
            <>
                Sjetva biljaka,{' '}
                <span className="text-brand">prvi korak prema berbi.</span>
            </>
        ),
        description:
            'Sve o naručivanju sjetve, cijeni i sezonskim pogodnostima.',
        secondaryAction: { href: '/biljke', label: 'Pogledaj biljke' },
        photo: {
            src: `${blobOrigin}/plants/plant-closeup-002-3mIj5S8iEa1qKDmhferRTomx0OZRMX.jpg`,
            alt: 'Detalj biljke u podignutoj gredici',
        },
        note: {
            visual: <Mobile className="size-7 text-brand" />,
            title: 'Sjetvu naručuješ u aplikaciji',
            description: 'Naš tim priprema zemlju i sije odabrane biljke.',
        },
    },
};
