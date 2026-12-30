import {
    GameJournalIcon,
    GameRecycleIcon,
    GameThermometerIcon,
    GameToolsIcon,
} from '@gredice/ui/GameIcons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { blockRemoveCopy } from '@packages/game/blockOptions/blockOptionsCopy';
import { KnownPages } from '@packages/game/knownPages';
import { overviewSectionHelp } from '@packages/game/modals/overviewSectionHelp';
import { WoodenSignPreview } from '@packages/game/modals/woodenSign/WoodenSignPreview';
import {
    GameModal,
    type GameModalProps,
} from '@packages/game/shared-ui/game-modal';
import { GameInput } from '@packages/game/shared-ui/game-pieces/GameInput';
import { GameNotice } from '@packages/game/shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '@packages/game/shared-ui/game-pieces/GamePieces';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { type ReactNode, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

/**
 * A GameModal opened from its trigger, as the game keeps them: the open
 * state lives with the caller, and `children` gets `close` for the footer
 * buttons that answer the dialog.
 */
function StatefulGameModal({
    children,
    ...props
}: Omit<GameModalProps, 'children'> & {
    children: (close: () => void) => ReactNode;
}) {
    const [open, setOpen] = useState(false);

    return (
        <GameModal {...props} onOpenChange={setOpen} open={open}>
            {children(() => setOpen(false))}
        </GameModal>
    );
}

/** Mirrors `RaisedBedDiaryCancelAction`: the body brings its own heading. */
function CancelOperationBody({ onClose }: { onClose: () => void }) {
    return (
        <Stack spacing={4}>
            <Stack spacing={1}>
                <Typography level="h5">Otkaži radnju</Typography>
                <Typography level="body2" secondary>
                    Otkazat ćeš zalijevanje. Obavijest o otkazivanju i mogućem
                    povratu suncokreta ostat će u porukama.
                </Typography>
            </Stack>
            <GameNotice tone="sunflower">
                Otkazivanje se ne može poništiti.
            </GameNotice>
            <Row justifyContent="end" spacing={2}>
                <GameCandyButton onClick={onClose} tone="cream">
                    Odustani
                </GameCandyButton>
                <GameCandyButton onClick={onClose} tone="ripe">
                    Otkaži
                </GameCandyButton>
            </Row>
        </Stack>
    );
}

function renderCancelOperation(args: GameModalProps) {
    return (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton tone="ripe">
                    Otkaži zalijevanje
                </GameCandyButton>
            }
        >
            {(close) => <CancelOperationBody onClose={close} />}
        </StatefulGameModal>
    );
}

const fieldOperations = [
    'Rahljenje tla',
    'Gnojidba kompostom',
    'Uklanjanje korova',
    'Malčiranje slamom',
];

const diaryOperations = [
    { name: 'Zalijevanje', detail: 'Gredica je zalivena s 10 litara vode.' },
    { name: 'Berba: Rotkvica', detail: 'Ubrano je 12 rotkvica iz polja 4.' },
    {
        name: 'Uklanjanje korova',
        detail: 'Korov je očišćen između redova salate.',
    },
    { name: 'Sjetva: Matovilac', detail: 'Posijan je matovilac u polje 2.' },
    { name: 'Prihrana', detail: 'Biljke su prihranjene tekućim kompostom.' },
    {
        name: 'Fotografiranje biljaka',
        detail: 'Vrtlar je snimio tri nove fotografije gredice.',
    },
];

const diaryStartDay = Date.UTC(2026, 11, 18);
const dayInMilliseconds = 24 * 60 * 60 * 1000;

/** Twenty-four entries, three days apart, so the card runs past the screen. */
const diaryEntries = Array.from({ length: 24 }, (_, index) => {
    const operation = diaryOperations[index % diaryOperations.length];
    const day = new Date(diaryStartDay - index * 3 * dayInMilliseconds);

    return {
        id: index + 1,
        date: `${day.getUTCDate()}. ${day.getUTCMonth() + 1}. ${day.getUTCFullYear()}.`,
        ...operation,
    };
});

function WoodenSignForm({
    onClose,
    saving,
}: {
    onClose: () => void;
    saving: boolean;
}) {
    const [message, setMessage] = useState('DOBRO\nDOŠLI!!');

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <WoodenSignPreview
                onCancel={onClose}
                onChange={setMessage}
                saving={saving}
                value={message}
            />
        </form>
    );
}

function renderWoodenSign(args: GameModalProps, saving: boolean) {
    return (
        <StatefulGameModal
            {...args}
            trigger={<GameCandyButton>Uredi natpis</GameCandyButton>}
        >
            {(close) => <WoodenSignForm onClose={close} saving={saving} />}
        </StatefulGameModal>
    );
}

const meta = {
    title: 'packages/game/Game Pieces/GameModal',
    component: GameModal,
    tags: ['autodocs'],
    args: { title: 'Otkaži zalijevanje' },
    parameters: {
        docs: {
            description: {
                component:
                    'By default GameModal frames an in-game dialog as a cream game card with a close medallion in its top right corner, or a bottom sheet on phones; the header props add a title row beside an icon medallion, and `help` adds a "?" medallion that links to a guide or opens a short tip. With `frameless` it drops the card, header and close button and leaves only the game piece it holds, like the wooden sign, over a lightly dimmed garden, with the title and description kept for screen readers.',
            },
        },
    },
    render: renderCancelOperation,
} satisfies Meta<typeof GameModal>;

export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The framed card with only a title, as `RaisedBedDiaryCancelAction` uses
 * it: the title names the dialog, the body brings its heading and footer
 * buttons, and the close medallion sits in the top right corner.
 */
export const Default: Story = {
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Otkaži zalijevanje',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Otkaži zalijevanje' });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(
            within(dialog).getByRole('button', { name: 'Zatvori' }),
        ).toBeVisible();
        await expect(
            within(dialog).getByRole('button', { name: 'Otkaži' }),
        ).toBeVisible();
    },
};

/**
 * A header icon or description shows the header: the icon on a large
 * medallion beside the title and description, as in
 * `RaisedBedFieldOperationsModal`.
 */
export const WithHeader: Story = {
    args: {
        className: 'max-w-xl',
        headerDescription: 'Odaberi radnju za pripremu polja prije sjetve.',
        headerIcon: <GameToolsIcon className="size-6" />,
        title: 'Radnje za polje 3',
    },
    render: (args) => (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton
                    startDecorator={
                        <GameToolsIcon aria-hidden className="size-5" />
                    }
                    tone="cream"
                >
                    Otvori radnje za polje 3
                </GameCandyButton>
            }
        >
            {(close) => (
                <Stack spacing={2}>
                    {fieldOperations.map((operation) => (
                        <GameCandyButton
                            className="justify-start"
                            fullWidth
                            key={operation}
                            onClick={close}
                            tone="cream"
                        >
                            {operation}
                        </GameCandyButton>
                    ))}
                </Stack>
            )}
        </StatefulGameModal>
    ),
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Otvori radnje za polje 3',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Radnje za polje 3' });
        await waitFor(() =>
            expect(
                within(dialog).getByText(
                    'Odaberi radnju za pripremu polja prije sjetve.',
                ),
            ).toBeVisible(),
        );
    },
};

/**
 * The whole header over sensor readings: an icon on a water medallion, a
 * description, an action at the end of the row and a help tip behind the
 * "?" medallion beside the close one.
 */
export const WithHeaderActionAndHelp: Story = {
    args: {
        className: 'max-w-xl',
        headerAction: (
            <GameCandyButton size="sm" tone="cream">
                Osvježi
            </GameCandyButton>
        ),
        headerDescription: 'Zadnjih sedam dana',
        headerIcon: <GameThermometerIcon className="size-8" />,
        headerIconTone: 'water',
        help: {
            content: 'Očitanja dolaze sa senzora u gredici.',
            label: 'O očitanjima',
        },
        title: 'Detalji senzora',
    },
    render: (args) => (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton
                    startDecorator={
                        <GameThermometerIcon aria-hidden className="size-6" />
                    }
                    tone="water"
                >
                    Detalji senzora
                </GameCandyButton>
            }
        >
            {() => (
                <Stack spacing={3}>
                    <Typography level="body2" secondary>
                        Vlažnost tla mjeri se svakih sat vremena.
                    </Typography>
                    <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
                        <dt>Vlažnost tla</dt>
                        <dd className="font-bold tabular-nums">42 %</dd>
                        <dt>Temperatura tla</dt>
                        <dd className="font-bold tabular-nums">11 °C</dd>
                        <dt>Zadnje očitanje</dt>
                        <dd className="font-bold tabular-nums">
                            18. 12. 2026. u 9:00
                        </dd>
                    </dl>
                </Stack>
            )}
        </StatefulGameModal>
    ),
    play: async ({ canvasElement }) => {
        const body = within(canvasElement.ownerDocument.body);
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Detalji senzora',
            }),
        );
        const dialog = await body.findByRole('dialog', {
            name: 'Detalji senzora',
        });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(
            within(dialog).getByRole('button', { name: 'Osvježi' }),
        ).toBeVisible();
        await userEvent.click(
            within(dialog).getByRole('button', { name: 'O očitanjima' }),
        );
        await waitFor(() =>
            expect(
                body.getByText('Očitanja dolaze sa senzora u gredici.'),
            ).toBeVisible(),
        );
    },
};

/**
 * `showHeader` shows the title alone, and a `help` with `href` makes the
 * "?" medallion a link to a guide page, opened in a new tab. The body is
 * the referral code form and the link is the referrals guide.
 */
export const WithGuideLink: Story = {
    args: {
        help: overviewSectionHelp.preporuke,
        showHeader: true,
        title: 'Promijeni kod preporuke',
    },
    render: (args) => (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton tone="cream">
                    Promijeni kod preporuke
                </GameCandyButton>
            }
        >
            {(close) => (
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        close();
                    }}
                >
                    <Stack spacing={4}>
                        <GameInput
                            defaultValue="SUNCOKRET"
                            description="Kod može imati slova i brojke."
                            label="Novi kod"
                            name="referral-code"
                        />
                        <Row justifyContent="end" spacing={2}>
                            <GameCandyButton onClick={close} tone="cream">
                                Odustani
                            </GameCandyButton>
                            <GameCandyButton type="submit">
                                Spremi kod
                            </GameCandyButton>
                        </Row>
                    </Stack>
                </form>
            )}
        </StatefulGameModal>
    ),
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Promijeni kod preporuke',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Promijeni kod preporuke' });
        await waitFor(() => expect(dialog).toBeVisible());
        const guide = within(dialog).getByRole('link', {
            name: 'Vodič kroz preporuke (otvara se u novoj kartici)',
        });
        await expect(guide).toHaveAttribute(
            'href',
            KnownPages.GrediceReferrals,
        );
        await expect(guide).toHaveAttribute('target', '_blank');
    },
};

/**
 * `hideClose` leaves the corner empty, so the player answers with the
 * footer buttons, as in the block remove confirmation. Escape and a press
 * outside still close it unless `dismissible` is off.
 */
export const WithoutClose: Story = {
    args: {
        className: 'md:max-w-md',
        hideClose: true,
        title: blockRemoveCopy.recycle.header('Kamene stube'),
    },
    render: (args) => (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton
                    startDecorator={
                        <GameRecycleIcon aria-hidden className="size-5" />
                    }
                    tone="cream"
                >
                    {blockRemoveCopy.recycle.confirm}
                </GameCandyButton>
            }
        >
            {(close) => (
                <Stack spacing={4}>
                    <Row spacing={3}>
                        <GameMedallion size="lg" tone="grass">
                            <GameRecycleIcon className="size-9" />
                        </GameMedallion>
                        <Typography
                            aria-hidden
                            className="min-w-0 font-extrabold"
                            component="p"
                            level="h5"
                        >
                            {args.title}
                        </Typography>
                    </Row>
                    <Typography level="body1">
                        {blockRemoveCopy.body({
                            label: 'Kamene stube',
                            stackedCount: 1,
                        })}
                    </Typography>
                    <Row justifyContent="end" spacing={2}>
                        <GameCandyButton onClick={close} tone="cream">
                            {blockRemoveCopy.cancel}
                        </GameCandyButton>
                        <GameCandyButton onClick={close}>
                            {blockRemoveCopy.recycle.confirm}
                        </GameCandyButton>
                    </Row>
                </Stack>
            )}
        </StatefulGameModal>
    ),
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: blockRemoveCopy.recycle.confirm,
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', {
            name: blockRemoveCopy.recycle.header('Kamene stube'),
        });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(
            within(dialog).queryByRole('button', { name: 'Zatvori' }),
        ).toBeNull();
        await expect(within(dialog).getAllByRole('button')).toHaveLength(2);
    },
};

/**
 * A body taller than the screen, like the raised bed diary: the card
 * keeps a margin from the screen edges and its content scrolls inside it.
 */
export const LongContent: Story = {
    args: {
        className: 'md:max-w-3xl',
        headerDescription: 'Gredica uz ogradu',
        headerIcon: <GameJournalIcon className="size-8" />,
        title: 'Dnevnik gredice',
    },
    render: (args) => (
        <StatefulGameModal
            {...args}
            trigger={
                <GameCandyButton
                    startDecorator={
                        <GameJournalIcon aria-hidden className="size-6" />
                    }
                    tone="cream"
                >
                    Dnevnik
                </GameCandyButton>
            }
        >
            {() => (
                <ol className="divide-y-2 divide-tertiary/40">
                    {diaryEntries.map((entry) => (
                        <li
                            className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3"
                            key={entry.id}
                        >
                            <div className="min-w-0 flex-1">
                                <Typography level="body1" semiBold>
                                    {entry.name}
                                </Typography>
                                <Typography level="body2" secondary>
                                    {entry.detail}
                                </Typography>
                            </div>
                            <Typography
                                className="shrink-0 tabular-nums"
                                level="body2"
                            >
                                {entry.date}
                            </Typography>
                        </li>
                    ))}
                </ol>
            )}
        </StatefulGameModal>
    ),
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', { name: 'Dnevnik' }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Dnevnik gredice' });
        await waitFor(() => expect(dialog).toBeVisible());
        await waitFor(() =>
            expect(dialog.scrollHeight).toBeGreaterThan(dialog.clientHeight),
        );
    },
};

/**
 * On phones the framed modal is a bottom sheet with a drag handle and no
 * close medallion: a swipe down or a press outside closes it.
 */
export const OnPhone: Story = {
    globals: { viewport: { value: 'mobile1' } },
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Otkaži zalijevanje',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Otkaži zalijevanje' });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(
            within(dialog).queryByRole('button', { name: 'Zatvori' }),
        ).toBeNull();
    },
};

/** A game piece edited in place: the wooden sign. */
export const Frameless: Story = {
    args: {
        description:
            'Upiši tekst koji će se prikazati na drvenom natpisu u vrtu.',
        frameless: true,
        title: 'Uredi drveni natpis',
    },
    render: (args) => renderWoodenSign(args, false),
    play: async ({ canvasElement }) => {
        await userEvent.click(
            within(canvasElement).getByRole('button', {
                name: 'Uredi natpis',
            }),
        );
        const dialog = await within(
            canvasElement.ownerDocument.body,
        ).findByRole('dialog', { name: 'Uredi drveni natpis' });
        await waitFor(() => expect(dialog).toBeVisible());
        await expect(within(dialog).getAllByRole('button')).toHaveLength(2);
    },
};

/**
 * While the piece saves, its confirm button holds a spinner and the modal
 * is not `dismissible`, so the player sees the result.
 */
export const FramelessSaving: Story = {
    args: { ...Frameless.args, dismissible: false },
    render: (args) => renderWoodenSign(args, true),
    play: Frameless.play,
};
