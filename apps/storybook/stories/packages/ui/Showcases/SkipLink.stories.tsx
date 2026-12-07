import { mainContentId, SkipLink } from '@gredice/ui/SkipLink';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';

const meta = {
    title: 'packages/ui/Showcases/Skip link',
    component: SkipLink,
    parameters: { layout: 'fullscreen' },
    render: (args) => (
        <>
            <SkipLink {...args} />
            <nav aria-label="Glavna navigacija" className="border-b p-4">
                <a className="underline" href="#kontakt">
                    Kontakt
                </a>
            </nav>
            <main className="p-4" id={mainContentId} tabIndex={-1}>
                <h1 className="mb-2 text-xl font-semibold">Moja gredica</h1>
                <a className="underline" href="#raspored">
                    Raspored radnji
                </a>
                <h2 className="mt-4 font-semibold" id="raspored">
                    Raspored
                </h2>
            </main>
            <footer className="border-t p-4" id="kontakt">
                Gredice
            </footer>
        </>
    ),
} satisfies Meta<typeof SkipLink>;

export default meta;

export const Default: StoryObj<typeof meta> = {};
