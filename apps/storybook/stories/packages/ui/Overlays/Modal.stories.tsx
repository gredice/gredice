import { Button } from '@gredice/ui/Button';
import { IconButton } from '@gredice/ui/IconButton';
import { Input } from '@gredice/ui/Input';
import { Info } from '@gredice/ui/icons';
import { Modal } from '@gredice/ui/Modal';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { type ComponentProps, Suspense, useRef, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

const meta = {
    title: 'packages/ui/Overlays/Modal',
    component: Modal,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'Modal uses Base UI Dialog on desktop and a keyboard-aware, swipe-dismissible Base UI Drawer on mobile. It subscribes to the 768px breakpoint rather than every viewport resize, so keyboard and same-breakpoint resizes do not rerender each modal.',
            },
        },
    },
    args: {
        title: 'Potvrdi radnju',
        description:
            'Kratka potvrda prije spremanja promjene u aktivnom prikazu.',
    },
    render: (args) => (
        <Modal {...args} trigger={<Button>Otvori modal</Button>}>
            <Stack spacing={4}>
                <Stack spacing={1}>
                    <Typography level="h5">Potvrdi radnju</Typography>
                    <Typography level="body2" secondary>
                        Kratka potvrda prije spremanja promjene u aktivnom
                        prikazu.
                    </Typography>
                </Stack>
                <div className="flex justify-end gap-2">
                    <Button variant="outlined">Odustani</Button>
                    <Button>Potvrdi</Button>
                </div>
            </Stack>
        </Modal>
    ),
} satisfies Meta<typeof Modal>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
    parameters: {
        docs: {
            description: {
                story: 'The desktop close icon has a transparent background, a 44px click target, opacity feedback on hover, and a visible keyboard focus ring.',
            },
        },
    },
};

export const WithoutClose: Story = {
    args: {
        hideClose: true,
    },
};

export const NotDismissible: Story = {
    args: {
        dismissible: false,
    },
};

export const MobileDrawer: Story = {
    args: {
        mobileOverride: true,
    },
};

export const MobileNotDismissible: Story = {
    args: {
        dismissible: false,
        mobileOverride: true,
    },
};

export const Form: Story = {
    args: {
        title: 'Uredi podatke',
        description:
            'Forma za provjeru ponašanja modala s mobilnom tipkovnicom.',
    },
    render: (args) => (
        <Modal {...args} trigger={<Button>Otvori formu</Button>}>
            <Stack spacing={4}>
                <Stack spacing={1}>
                    <Typography level="h5">Uredi podatke</Typography>
                    <Typography level="body2" secondary>
                        Polja ostaju dostupna dok je mobilna tipkovnica
                        otvorena, a modal se nakon zatvaranja tipkovnice vraća
                        na dno.
                    </Typography>
                </Stack>
                <Input fullWidth label="Naziv" placeholder="Upiši naziv" />
                <label className="space-y-1">
                    <Typography level="body2">Napomena</Typography>
                    <textarea
                        className="min-h-28 w-full rounded-md border bg-background p-3"
                        placeholder="Dodaj napomenu"
                    />
                </label>
                <div className="flex justify-end gap-2">
                    <Button variant="outlined">Odustani</Button>
                    <Button>Spremi</Button>
                </div>
            </Stack>
        </Modal>
    ),
};

export const InitialFocus: Story = {
    parameters: {
        docs: {
            description: {
                story: '`initialFocus` names the element to focus when the modal opens, on the desktop dialog and the phone sheet alike. Here it skips the name field and focuses the note. Left out, the dialog focuses its first tabbable element and the phone sheet focuses itself.',
            },
        },
    },
    args: {
        title: 'Dodaj napomenu',
        description: 'Fokus ide ravno na napomenu, ne na prvo polje.',
    },
    render: (args) => <InitialFocusModal {...args} />,
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        await userEvent.click(
            await canvas.findByRole('button', { name: 'Otvori napomenu' }),
        );
        await waitFor(async () => {
            await expect(
                within(document.body).getByRole('textbox', {
                    name: 'Napomena',
                }),
            ).toHaveFocus();
        });
    },
};

function InitialFocusModal(args: ComponentProps<typeof Modal>) {
    const noteRef = useRef<HTMLTextAreaElement>(null);

    return (
        <Modal
            {...args}
            initialFocus={noteRef}
            trigger={<Button>Otvori napomenu</Button>}
        >
            <Stack spacing={4}>
                <Typography level="h5">Dodaj napomenu</Typography>
                <Input fullWidth label="Naziv" defaultValue="Gredica 12" />
                <label className="space-y-1">
                    <Typography
                        level="body2"
                        component="span"
                        className="block"
                    >
                        Napomena
                    </Typography>
                    <textarea
                        className="min-h-28 w-full rounded-md border bg-background p-3"
                        placeholder="Dodaj napomenu"
                        ref={noteRef}
                    />
                </label>
            </Stack>
        </Modal>
    );
}

export const KeepsContent: Story = {
    parameters: {
        docs: {
            description: {
                story: 'With `keepMounted` the content stays in the page while the modal is closed, so typed text and a late answer to a save are still there when it opens again. Left out, every opening starts anew.',
            },
        },
    },
    args: {
        title: 'Bilješka',
        description: 'Upisani tekst ostaje i kad se modal zatvori.',
        keepMounted: true,
    },
    render: (args) => (
        <Modal {...args} trigger={<Button>Otvori bilješku</Button>}>
            <Input fullWidth label="Bilješka" />
        </Modal>
    ),
    play: async ({ canvasElement }) => {
        const trigger = await within(canvasElement).findByRole('button', {
            name: 'Otvori bilješku',
        });
        const body = within(document.body);
        await userEvent.click(trigger);
        await userEvent.type(
            await body.findByRole('textbox', { name: 'Bilješka' }),
            'Polica 3',
        );
        await userEvent.keyboard('{Escape}');
        await waitFor(async () => {
            await expect(body.queryByRole('dialog')).toBeNull();
        });
        await userEvent.click(trigger);
        await expect(
            await body.findByRole('textbox', { name: 'Bilješka' }),
        ).toHaveValue('Polica 3');
    },
};

export const LongContent: Story = {
    args: {
        title: 'Dugacki modal',
        description:
            'Modal s visim sadrzajem koji se skrola unutar dostupnog viewporta.',
        className: 'max-w-5xl',
    },
    render: (args) => (
        <Modal {...args} trigger={<Button>Otvori dugacki modal</Button>}>
            <Stack spacing={5}>
                <Stack spacing={1}>
                    <Typography level="h5">Dugacki modal</Typography>
                    <Typography level="body2" secondary>
                        Modal ostaje unutar vidljivog dijela ekrana, a sadrzaj
                        se skrola unutar modala.
                    </Typography>
                </Stack>
                <div className="rounded-lg border bg-muted/20 p-6">
                    <div className="h-[44rem] rounded-md border border-dashed bg-background p-4">
                        <Typography level="body2" semiBold>
                            Visoki sadrzaj
                        </Typography>
                        <Typography level="body3" secondary>
                            Ovaj blok simulira preview, tablicu ili formu koja
                            je visa od desktop viewporta.
                        </Typography>
                    </div>
                </div>
                <div className="flex justify-end gap-2">
                    <Button variant="outlined">Odustani</Button>
                    <Button>Spremi</Button>
                </div>
            </Stack>
        </Modal>
    ),
};

export const NestedSelection: Story = {
    args: {
        description:
            'Ugniježđeni odabir ostaje iznad modala i zatvara se prije roditeljske površine.',
        title: 'Postavke prikaza',
    },
    render: (args) => <NestedSelectionModal {...args} />,
};

function NestedSelectionModal(args: ComponentProps<typeof Modal>) {
    const [density, setDensity] = useState<string>();

    return (
        <Modal {...args} trigger={<Button>Otvori postavke</Button>}>
            <Stack spacing={4}>
                <Typography level="h5">Postavke prikaza</Typography>
                <SelectItems
                    items={[
                        { value: 'compact', label: 'Kompaktno' },
                        { value: 'comfortable', label: 'Udobno' },
                    ]}
                    label="Gustoća prikaza"
                    onValueChange={setDensity}
                    value={density}
                />
                <Typography level="body2" secondary>
                    Trenutačni odabir: {density ?? 'nije odabrano'}
                </Typography>
            </Stack>
        </Modal>
    );
}

// Stands in for a trigger passed from a Server Component, which can reach
// the client as a lazy node while its client modules are still loading.
const deferredInfoTrigger = Promise.resolve(
    <IconButton
        aria-label="Više informacija o cijeni"
        size="lg"
        variant="plain"
    >
        <Info />
    </IconButton>,
);

export const DeferredTrigger: Story = {
    parameters: {
        docs: {
            description: {
                story: 'A trigger that resolves after the first render, like an element passed from a Server Component, still renders as a single Base UI trigger button instead of being wrapped in another `<button>`.',
            },
        },
    },
    args: {
        title: 'Cijena',
        description: 'Objašnjenje kako se računa cijena.',
    },
    render: (args) => (
        <Suspense>
            <Modal {...args} trigger={deferredInfoTrigger}>
                <Stack spacing={2}>
                    <Typography level="h5">Cijena</Typography>
                    <Typography level="body2" secondary>
                        Cijena uključuje troškove sjemena i pripreme tla.
                    </Typography>
                </Stack>
            </Modal>
        </Suspense>
    ),
    play: async ({ canvasElement }) => {
        const canvas = within(canvasElement);
        const trigger = await canvas.findByRole('button', {
            name: 'Više informacija o cijeni',
        });
        await expect(canvasElement.querySelector('button button')).toBeNull();
        await userEvent.click(trigger);
        await waitFor(async () => {
            await expect(
                within(document.body).getByRole('dialog'),
            ).toBeVisible();
        });
    },
};
