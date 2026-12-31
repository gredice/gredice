import { newYearCelebration } from '@gredice/js/newYear';
import {
    GameFireworksIcon,
    GameGiftIcon,
    GameLightningIcon,
    GameSpeakerIcon,
    GameTimerIcon,
} from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { useGameAudio } from '../../hooks/useGameAudio';
import { GameModal } from '../../shared-ui/game-modal';
import { gameMotionIndex, gamePopClassName } from '../../shared-ui/game-motion';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import hero from '../recap/assets/new-year-hero.webp';
import { NewYearRecapSky } from '../recap/NewYearRecapSky';

const steps = [
    { Icon: GameTimerIcon, label: '10, 9, 8…' },
    { Icon: GameFireworksIcon, label: '1 minuta' },
    { Icon: GameGiftIcon, label: `Tvoja ${newYearCelebration.recapYear}.` },
];

/** The artwork is named after another use, and a browser shows that name. */
const noTooltipClassName = 'pointer-events-none';

/** What is going to happen, told in pictures. */
function ShowPreview({ withSteps }: { withSteps: boolean }) {
    return (
        <NewYearRecapSky className="flex-none">
            {/* The picture has a lot of empty sky around the garden, so it is
                larger than its frame. A low screen has no room for it. */}
            <div className="relative h-44 md:h-56 [@media(max-height:37.5rem)]:h-32 [@media(max-height:30rem)]:hidden">
                <Image
                    alt="Zimski vrt s gredicama i snijegom pod vatrometom"
                    className="absolute top-[-9%] left-1/2 h-[122%] w-auto max-w-none -translate-x-1/2"
                    draggable={false}
                    height={1024}
                    loading="eager"
                    src={hero}
                    unoptimized
                    width={1536}
                />
            </div>
            {withSteps ? (
                <ol className="relative grid grid-cols-3 gap-2 px-3 pt-2 pb-4">
                    {steps.map(({ Icon, label }, index) => (
                        <li
                            className={cx(
                                'flex flex-col items-center gap-1 text-center text-sm leading-tight font-extrabold',
                                gamePopClassName,
                            )}
                            key={label}
                            style={gameMotionIndex(index + 1)}
                        >
                            <Icon
                                aria-hidden
                                className={cx('size-11', noTooltipClassName)}
                            />
                            {label}
                        </li>
                    ))}
                </ol>
            ) : null}
        </NewYearRecapSky>
    );
}

/** Turns the sound on without leaving the dialog. */
function MutedNotice() {
    const { effects, isMuted, setMuted } = useGameAudio();
    if (!isMuted && !effects.isMuted) return null;
    return (
        <GameNotice
            action={
                <GameCandyButton
                    onClick={() => {
                        if (isMuted) void setMuted(false);
                        if (effects.isMuted) void effects.setMuted(false);
                    }}
                    tone="cream"
                >
                    Uključi zvuk
                </GameCandyButton>
            }
            icon={
                <GameSpeakerIcon aria-hidden className={noTooltipClassName} />
            }
            tone="water"
        >
            Zvuk je isključen.
        </GameNotice>
    );
}

/**
 * Shows what is coming before the show starts. The parent decides what the
 * button does and keeps the dialog open until the show can really begin.
 */
export function NewYearStartDialog({
    busy,
    error,
    locked,
    onClose,
    onOpenRecap,
    onStart,
    open,
    rehearsal,
    used,
}: {
    /** The scene is loading or the server is being asked. */
    busy: boolean;
    /** Why the last try did not work. */
    error: string | null;
    /** The server is deciding, so the dialog waits for its answer. */
    locked: boolean;
    onClose: () => void;
    onOpenRecap: () => void;
    onStart: () => void;
    open: boolean;
    rehearsal: boolean;
    /** The show was started already, perhaps on another device. */
    used: boolean;
}) {
    const recapLabel = `Otvori svoju ${newYearCelebration.recapYear}.`;
    return (
        <GameModal
            className="md:max-w-lg"
            dismissible={!locked}
            headerIcon={<GameFireworksIcon aria-hidden className="size-11" />}
            headerIconTone="sunflower"
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose();
            }}
            open={open}
            title="Novogodišnji vatromet"
        >
            <div className="mt-4 flex flex-col gap-4">
                <ShowPreview withSteps={!used} />
                {used ? (
                    <p className="text-center font-bold">
                        Tvoj je vatromet već pokrenut.
                    </p>
                ) : (
                    <>
                        <GameNotice
                            icon={
                                <GameLightningIcon
                                    aria-hidden
                                    className={noTooltipClassName}
                                />
                            }
                            tone={rehearsal ? 'water' : 'sunflower'}
                        >
                            {rehearsal
                                ? 'Proba, možeš je ponoviti. Ima bljeskova.'
                                : 'Pokreće se samo jednom. Ima bljeskova.'}
                        </GameNotice>
                        <MutedNotice />
                    </>
                )}
                {error ? (
                    <GameNotice key={error} role="alert" tone="ripe">
                        {error}
                    </GameNotice>
                ) : null}
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    {/* A rehearsal never uses the show up, so its button in
                        the HUD would otherwise never lead to the recap. */}
                    <GameCandyButton
                        disabled={locked}
                        onClick={rehearsal ? onOpenRecap : onClose}
                        size="lg"
                        tone="cream"
                    >
                        {rehearsal ? recapLabel : used ? 'Zatvori' : 'Kasnije'}
                    </GameCandyButton>
                    {used ? (
                        <GameCandyButton onClick={onOpenRecap} size="lg">
                            {recapLabel}
                        </GameCandyButton>
                    ) : (
                        <GameCandyButton
                            aria-busy={busy || undefined}
                            // Stays focusable while it waits.
                            aria-disabled={busy || undefined}
                            className={cx(busy && 'cursor-progress')}
                            onClick={() => {
                                if (!busy) onStart();
                            }}
                            size="lg"
                        >
                            {busy
                                ? 'Pripremamo vatromet…'
                                : error
                                  ? 'Pokušaj ponovno'
                                  : 'Pokreni vatromet'}
                        </GameCandyButton>
                    )}
                </div>
            </div>
        </GameModal>
    );
}
