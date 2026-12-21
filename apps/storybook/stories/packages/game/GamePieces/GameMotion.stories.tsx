import {
    GameBackpackIcon,
    GameBasketIcon,
    GameMailboxIcon,
    GameSunflowerIcon,
    GameTasksIcon,
    GameWaterIcon,
} from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import {
    GameArrivalSlot,
    GameBump,
    GameCount,
    type GameMotionDetail,
    GamePresence,
    type GamePresenceMotion,
    gameFadeInClassName,
    gameHoverHopClassName,
    gameHoverSpinClassName,
    gameHoverSwingClassName,
    gameHoverWiggleClassName,
    gameMotionIndex,
    gamePopCardClassName,
    gamePopClassName,
    gamePopEachClassName,
    gameRiseClassName,
    gameRiseEachClassName,
    gameRiseInClassName,
    gameSwapClassName,
    gameSwapFrameClassName,
    useGameMotionReplay,
    useListReorderMotion,
    useStepFrameHeight,
} from '@packages/game/shared-ui/game-motion';
import {
    GameCandyButton,
    GameMedallion,
    GameMedallionButton,
    gameCardClassName,
    gameChipClassName,
    gameSocketClassName,
} from '@packages/game/shared-ui/game-pieces/GamePieces';
import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { type ReactNode, useState } from 'react';

function Section({
    action,
    children,
    title,
}: {
    action?: ReactNode;
    children: ReactNode;
    title: string;
}) {
    return (
        <section className={cx(gameCardClassName, 'flex flex-col gap-4 p-4')}>
            <div className="flex items-center justify-between gap-3">
                <h3 className="font-extrabold">{title}</h3>
                {action}
            </div>
            {children}
        </section>
    );
}

const entrances = [
    { className: gamePopClassName, label: 'pop' },
    { className: gamePopCardClassName, label: 'popCard' },
    { className: gameRiseClassName, label: 'rise' },
    { className: gameRiseInClassName, label: 'riseIn' },
    { className: gameFadeInClassName, label: 'fadeIn' },
];

const rowIcons = [
    { icon: <GameTasksIcon />, key: 'tasks', label: 'Zadaci' },
    { icon: <GameBasketIcon />, key: 'basket', label: 'Košara' },
    { icon: <GameBackpackIcon />, key: 'backpack', label: 'Ruksak' },
    { icon: <GameMailboxIcon />, key: 'mailbox', label: 'Obavijesti' },
    { icon: <GameWaterIcon />, key: 'water', label: 'Zalij' },
];

function Entrances() {
    const [run, setRun] = useState(0);
    return (
        <Section
            action={
                <GameCandyButton
                    onClick={() => setRun((current) => current + 1)}
                    tone="cream"
                >
                    Ponovi
                </GameCandyButton>
            }
            title="Ulasci"
        >
            {/* The key remounts the pieces, which replays their entrance. */}
            <div className="flex flex-wrap items-end gap-6" key={run}>
                {entrances.map(({ className, label }) => (
                    <div
                        className="flex flex-col items-center gap-2"
                        key={label}
                    >
                        <span
                            className={cx(
                                gameSocketClassName,
                                'grid size-16 place-items-center',
                                className,
                            )}
                        >
                            <GameSunflowerIcon className="size-9" />
                        </span>
                        <span className="text-xs font-bold">{label}</span>
                    </div>
                ))}
            </div>
            <h4 className="text-sm font-extrabold">
                Red komada: jedan za drugim
            </h4>
            <div
                className={cx('flex flex-wrap gap-3', gamePopEachClassName)}
                key={`row-${run}`}
            >
                {rowIcons.map(({ icon, key, label }) => (
                    <GameMedallionButton icon={icon} key={key} label={label} />
                ))}
            </div>
            <ul
                className={cx('flex flex-col gap-2', gameRiseEachClassName)}
                key={`list-${run}`}
            >
                {['Posijano', 'Zaliveno', 'Okopano'].map((entry) => (
                    <li
                        className={cx(gameChipClassName, 'px-3 py-1.5')}
                        key={entry}
                    >
                        {entry}
                    </li>
                ))}
            </ul>
        </Section>
    );
}

const views = ['Danas', 'Sutra', 'Tjedan'];

function Swap() {
    const [view, setView] = useState({ direction: 'forward', index: 0 });
    const frame = useStepFrameHeight(String(view.index));
    return (
        <Section title="Izmjena sadržaja u istom okviru">
            <div className="flex gap-2">
                {views.map((label, index) => (
                    <GameCandyButton
                        key={label}
                        onClick={() =>
                            setView((current) => ({
                                direction:
                                    index < current.index
                                        ? 'backward'
                                        : 'forward',
                                index,
                            }))
                        }
                        tone={index === view.index ? 'grass' : 'cream'}
                    >
                        {label}
                    </GameCandyButton>
                ))}
            </div>
            <div className="overflow-hidden rounded-2xl bg-tertiary/20 p-4">
                <div
                    className={cx(gameSwapFrameClassName, frame.className)}
                    ref={frame.ref}
                    style={frame.style}
                >
                    <div
                        className={gameSwapClassName}
                        data-motion-direction={view.direction}
                        key={view.index}
                    >
                        {view.index === 0 && <p>Danas je sunčano.</p>}
                        {view.index === 1 && <p>Sutra je oblačno.</p>}
                        {view.index === 2 && (
                            <>
                                <p>Početak tjedna je sunčan.</p>
                                <p>U srijedu se očekuje kiša.</p>
                                <p>Za vikend se vraća sunce.</p>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </Section>
    );
}

const presenceMotions: GamePresenceMotion[] = [
    'pop',
    'popCard',
    'rise',
    'riseIn',
    'fade',
];

function Presence() {
    const [visible, setVisible] = useState(true);
    return (
        <Section
            action={
                <GameCandyButton
                    onClick={() => setVisible((current) => !current)}
                    tone="cream"
                >
                    {visible ? 'Sakrij' : 'Prikaži'}
                </GameCandyButton>
            }
            title="Dolazak i odlazak"
        >
            <div className="flex min-h-24 flex-wrap items-end gap-6">
                {presenceMotions.map((motion) => (
                    <div
                        className="flex w-20 flex-col items-center gap-2"
                        key={motion}
                    >
                        <div className="grid size-16 place-items-center">
                            <GamePresence motion={motion} visible={visible}>
                                <GameMedallion size="lg" tone="grass">
                                    <GameBasketIcon />
                                </GameMedallion>
                            </GamePresence>
                        </div>
                        <span className="text-xs font-bold">{motion}</span>
                    </div>
                ))}
            </div>
        </Section>
    );
}

const detailNames: GameMotionDetail[] = [
    'bump',
    'hop',
    'wiggle',
    'swing',
    'shake',
    'spin',
    'stamp',
];

function Detail({ detail }: { detail: GameMotionDetail }) {
    const [plays, setPlays] = useState(0);
    const replay = useGameMotionReplay<HTMLSpanElement>(plays, detail);
    return (
        <button
            className="flex flex-col items-center gap-2"
            onClick={() => setPlays((current) => current + 1)}
            type="button"
        >
            <span
                className={cx('inline-flex', replay.className)}
                ref={replay.ref}
            >
                <GameMedallion size="lg" tone="sunflower">
                    <GameMailboxIcon />
                </GameMedallion>
            </span>
            <span className="text-xs font-bold">{detail}</span>
        </button>
    );
}

const hoverDetails = [
    {
        className: gameHoverWiggleClassName,
        icon: GameSunflowerIcon,
        label: 'wiggle',
    },
    {
        className: gameHoverSwingClassName,
        icon: GameMailboxIcon,
        label: 'swing',
    },
    { className: gameHoverHopClassName, icon: GameBasketIcon, label: 'hop' },
    { className: gameHoverSpinClassName, icon: GameWaterIcon, label: 'spin' },
];

function Details() {
    return (
        <Section title="Sitni detalji">
            <p className="text-sm font-semibold text-muted-foreground">
                Pritisni komad: detalj se odigra jednom.
            </p>
            <div className="flex flex-wrap gap-5">
                {detailNames.map((detail) => (
                    <Detail detail={detail} key={detail} />
                ))}
            </div>
            <p className="text-sm font-semibold text-muted-foreground">
                Prijeđi mišem ili tipkovnicom: ilustracija se pomakne jednom.
            </p>
            <div className="flex flex-wrap gap-5">
                {hoverDetails.map(({ className, icon: Icon, label }) => (
                    <GameMedallionButton
                        icon={<Icon className={className} />}
                        key={label}
                        label={label}
                        size="lg"
                    />
                ))}
            </div>
        </Section>
    );
}

const numberFormat = new Intl.NumberFormat('hr-HR');

function Counts() {
    const [balance, setBalance] = useState(2480);
    const [awards, setAwards] = useState(0);
    return (
        <Section title="Brojevi">
            <div className="flex flex-wrap items-center gap-4">
                <span
                    className={cx(
                        gameChipClassName,
                        'flex items-center gap-1.5 px-3 py-1.5 text-lg font-extrabold',
                    )}
                >
                    <GameCount value={numberFormat.format(balance)} />
                    <GameBump trigger={balance} when="increase">
                        <GameSunflowerIcon className="size-6" />
                    </GameBump>
                </span>
                <GameCandyButton
                    onClick={() => setBalance((current) => current + 125)}
                    tone="grass"
                >
                    +125
                </GameCandyButton>
                <GameCandyButton
                    onClick={() =>
                        setBalance((current) => Math.max(0, current - 800))
                    }
                    tone="cream"
                >
                    −800
                </GameCandyButton>
                <GameMedallionButton
                    badge={Math.floor(balance / 500)}
                    icon={<GameBasketIcon />}
                    label="Košara"
                />
            </div>
            <div className="flex flex-wrap items-center gap-4">
                {/* `rollIn`: an awarded amount rolls up from zero. */}
                <span
                    className={cx(
                        gameChipClassName,
                        'flex items-center gap-1.5 px-3 py-1.5 text-lg font-extrabold',
                    )}
                    key={awards}
                >
                    +<GameCount rollIn value="250" />
                    <GameSunflowerIcon className="size-6" />
                </span>
                <GameCandyButton
                    onClick={() => setAwards((count) => count + 1)}
                    tone="cream"
                >
                    Nagradi ponovno
                </GameCandyButton>
            </div>
            <ul className="flex flex-col gap-2">
                {[0, 1, 2].map((index) => (
                    <li
                        className={cx(
                            gameChipClassName,
                            'px-3 py-1.5',
                            gameRiseInClassName,
                        )}
                        key={index}
                        style={gameMotionIndex(index)}
                    >
                        Red {index + 1} čeka {index * 45} ms
                    </li>
                ))}
            </ul>
        </Section>
    );
}

function ChangingRows() {
    const [reversed, setReversed] = useState(false);
    const rows = reversed ? rowIcons.toReversed() : rowIcons;
    const listRef = useListReorderMotion<HTMLUListElement>(
        rows.map(({ key }) => key),
    );
    return (
        <Section
            title="Promjena redoslijeda"
            action={
                <GameCandyButton
                    onClick={() => setReversed((current) => !current)}
                    tone="cream"
                >
                    Obrni redoslijed
                </GameCandyButton>
            }
        >
            <div className="flex items-start gap-4">
                <ul className="flex flex-col gap-2" ref={listRef}>
                    {rows.map(({ key, label }) => (
                        <li
                            key={key}
                            className={cx(gameChipClassName, 'px-3 py-1.5')}
                        >
                            {label}
                        </li>
                    ))}
                </ul>
                <GameArrivalSlot>
                    {reversed && (
                        <GameMedallion tone="grass">
                            <GameWaterIcon />
                        </GameMedallion>
                    )}
                </GameArrivalSlot>
            </div>
        </Section>
    );
}

function GameMotionShowcase() {
    return (
        <div className="flex max-w-3xl flex-col gap-6">
            <Entrances />
            <Swap />
            <Presence />
            <ChangingRows />
            <Details />
            <Counts />
        </div>
    );
}

const meta = {
    title: 'packages/game/Game Pieces/GameMotion',
    component: GameMotionShowcase,
    tags: ['autodocs'],
    parameters: {
        docs: {
            description: {
                component:
                    'How game pieces move (`packages/game/src/shared-ui/game-motion`, GAME_UI.md "Motion"): entrances as class names (pop, popCard, rise, riseIn, fadeIn, swap), rows that stagger, `GamePresence` for pieces that come and go, one-shot details that replay on a change or on hover, and `GameCount` for numbers that roll. The frame around the swap uses `useStepFrameHeight`. Late arrivals pop into `GameArrivalSlot` and `useListReorderMotion` slides rows into their new order. Reduced motion keeps pieces still.',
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
} satisfies Meta<typeof GameMotionShowcase>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every entrance, exit, detail and counter of the game's motion system. */
export const Showcase: Story = {};
