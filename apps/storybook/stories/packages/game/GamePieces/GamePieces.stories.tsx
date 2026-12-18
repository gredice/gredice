import {
    GameBackpackIcon,
    GameBasketIcon,
    GameMailboxIcon,
    GameSeedPacketIcon,
    GameSunflowerIcon,
    GameSunIcon,
    GameTasksIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import {
    GameBadge,
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    type GameTone,
    gameCardClassName,
    gameCardRuleClassName,
    gameChipClassName,
    gameChipTabClassName,
    gameSocketClassName,
    gameTagClassName,
} from '@packages/game/shared-ui/game-pieces/GamePieces';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { type ReactNode, useState } from 'react';

const tones: Array<{ tone: GameTone; label: string; icon: ReactNode }> = [
    { tone: 'sunflower', label: 'Zadaci', icon: <GameTasksIcon /> },
    { tone: 'water', label: 'Obavijesti', icon: <GameMailboxIcon /> },
    { tone: 'grass', label: 'Inventar', icon: <GameBackpackIcon /> },
    { tone: 'carrot', label: 'Košara', icon: <GameBasketIcon /> },
    { tone: 'ripe', label: 'Obriši', icon: <GameSeedPacketIcon /> },
    { tone: 'cream', label: 'Zvuk', icon: <GameSunIcon /> },
];

function GamePiecesShowcase() {
    const [chip, setChip] = useState('Drveće');
    return (
        <div className="flex flex-col gap-6">
            <section
                className={cx(gameCardClassName, 'flex flex-col gap-4 p-4')}
            >
                <h3 className="font-extrabold">Medaljoni po ulogama</h3>
                <div className="flex flex-wrap items-center gap-4">
                    {tones.map(({ tone, label, icon }, index) => (
                        <GameMedallionButton
                            key={tone}
                            badge={
                                index === 1 ? 2 : index === 3 ? 10 : undefined
                            }
                            icon={icon}
                            label={label}
                            size="lg"
                            tone={tone}
                        />
                    ))}
                </div>
                <div className={cx(gameCardRuleClassName, 'h-0.5 w-full')} />
                <h3 className="font-extrabold">Veličine</h3>
                <div className="flex items-end gap-4">
                    {(['xs', 'sm', 'md', 'lg', 'xl'] as const).map((size) => (
                        <GameMedallion key={size} size={size} tone="sunflower">
                            <GameSunflowerIcon />
                        </GameMedallion>
                    ))}
                    <span className="relative">
                        <GameMedallion size="lg" tone="water">
                            <GameWaterIcon />
                        </GameMedallion>
                        <GameBadge />
                    </span>
                </div>
            </section>
            <section
                className={cx(gameCardClassName, 'flex flex-col gap-4 p-4')}
            >
                <h3 className="font-extrabold">Gumbi i oznake</h3>
                <div className="flex flex-wrap items-center gap-3">
                    <GameCandyButton tone="grass">Postavi</GameCandyButton>
                    <GameCandyButton
                        tone="water"
                        startDecorator={<GameWaterIcon className="size-6" />}
                    >
                        Zalij
                    </GameCandyButton>
                    <GameCandyButton tone="sunflower">Kupi</GameCandyButton>
                    <GameCandyButton tone="ripe">Obriši</GameCandyButton>
                    <GameCandyButton tone="cream">Odustani</GameCandyButton>
                    <GameCandyButton disabled tone="grass">
                        Nedostupno
                    </GameCandyButton>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span
                        className={cx(
                            gameChipClassName,
                            'inline-flex items-center gap-1 py-0.5 pr-1 pl-2 text-sm',
                        )}
                    >
                        255 <GameSunflowerIcon className="size-5" />
                    </span>
                    <span className={gameTagClassName}>Što je novo</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    {['Posude', 'Kamenje', 'Drveće', 'Ograde'].map((label) => (
                        <button
                            key={label}
                            aria-pressed={chip === label}
                            className={gameChipTabClassName}
                            onClick={() => setChip(label)}
                            type="button"
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="flex gap-3">
                    <span className={cx(gameSocketClassName, 'size-16')}>
                        <GameSeedPacketIcon className="size-12" />
                    </span>
                    <span
                        className={cx(gameSocketClassName, 'size-16')}
                        data-active="true"
                    >
                        <GameBackpackIcon className="size-12" />
                    </span>
                </div>
            </section>
            <section
                className={cx(gameCardClassName, 'flex flex-col gap-4 p-4')}
            >
                <h3 className="font-extrabold">Oblici gumba</h3>
                <p className="text-sm">
                    Gumb s ikonom u kartici u obliku pilule je okrugao (
                    <code>round</code>). <code>round-on-phones</code> je okrugao
                    samo na mobitelu, a od tableta pokazuje naziv s kutovima od
                    14 px.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                    <div
                        className={cx(
                            gameCardClassName,
                            'flex flex-col gap-2 !rounded-full p-2',
                        )}
                    >
                        <GameCandyButton
                            aria-label="Proljetni mix"
                            className="size-11 px-0 text-xl"
                            shape="round"
                        >
                            🌱
                        </GameCandyButton>
                        <GameCandyButton
                            aria-label="Salata mix"
                            className="size-11 px-0 text-xl"
                            shape="round"
                        >
                            🥗
                        </GameCandyButton>
                    </div>
                    <div
                        className={cx(
                            gameCardClassName,
                            'flex items-center gap-2 p-2 max-md:!rounded-[2.125rem]',
                        )}
                    >
                        <GameCandyButton
                            className="max-md:size-11 max-md:px-0 md:pl-2.5"
                            shape="round-on-phones"
                            startDecorator={
                                <GameWaterIcon
                                    aria-hidden
                                    className="size-7 shrink-0"
                                />
                            }
                            tone="water"
                        >
                            <span className="max-md:sr-only">Zalijevanje</span>
                        </GameCandyButton>
                        <GameCandyButton
                            shape="round-on-phones"
                            size="sm"
                            className="max-md:min-h-11"
                            startDecorator={
                                <GameWaterIcon
                                    aria-hidden
                                    className="size-5 shrink-0"
                                />
                            }
                        >
                            42%
                        </GameCandyButton>
                    </div>
                </div>
            </section>
        </div>
    );
}

const meta = {
    title: 'packages/game/Game Pieces/GamePieces',
    component: GamePiecesShowcase,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'The pieces every in-game HUD element is built from (`packages/game/src/shared-ui/game-pieces`): cream game cards with a chunky rim, candy medallions holding game artwork, medallion buttons with red count badges, candy buttons in role colours (green to go ahead, red to remove, yellow for sunflowers, blue for water and weather, cream for secondary actions), the sunflower chip, filter chips and the raised sockets of the item tray.',
            },
        },
    },
    decorators: [
        (Story) => (
            <div className="w-[40rem] max-w-[calc(100vw-3rem)] rounded-xl bg-gradient-to-b from-sky-200 to-lime-100 p-6 dark:from-sky-950 dark:to-lime-950">
                <Story />
            </div>
        ),
    ],
} satisfies Meta<typeof GamePiecesShowcase>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Showcase: Story = {};

/** `round-on-phones` buttons turn round and drop their labels on a phone. */
export const OnPhone: Story = { globals: { viewport: { value: 'mobile1' } } };
