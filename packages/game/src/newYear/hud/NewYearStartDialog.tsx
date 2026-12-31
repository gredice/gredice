import { newYearCelebration } from '@gredice/js/newYear';
import { GameFireworksIcon } from '@gredice/ui/GameIcons';
import { cx } from '@gredice/ui/utils';
import { useGameAudio } from '../../hooks/useGameAudio';
import { GameModal } from '../../shared-ui/game-modal';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';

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
            tone="water"
        >
            Zvuk je isključen. Vatromet je ljepši sa zvukom.
        </GameNotice>
    );
}

/**
 * Explains the show before it starts. The parent decides what the button
 * does and keeps the dialog open until the show can really begin.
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
                {used ? (
                    <p className="leading-relaxed">
                        {`Tvoj je vatromet već pokrenut, možda na drugom uređaju. Pregled svoje ${newYearCelebration.recapYear}. i dalje možeš otvoriti.`}
                    </p>
                ) : (
                    <>
                        <p className="leading-relaxed">
                            {`Kamera će se spustiti na tlo tvog vrta i pogledati u nebo. Razgledaj, odbroji od 10 i uživaj u dvije minute vatrometa. Na kraju te čeka tvoja ${newYearCelebration.recapYear}. u Gredicama.`}
                        </p>
                        <GameNotice tone={rehearsal ? 'water' : 'sunflower'}>
                            {rehearsal
                                ? 'Ovo je proba. Možeš je ponoviti i ne troši tvoj pravi vatromet.'
                                : 'Vatromet možeš pokrenuti samo jednom.'}
                        </GameNotice>
                        <MutedNotice />
                        <p className="text-sm leading-relaxed">
                            U vatrometu ima bljeskova. Mirniji je ako na uređaju
                            uključiš smanjeno kretanje.
                        </p>
                    </>
                )}
                {error ? (
                    <GameNotice key={error} role="alert" tone="ripe">
                        {error}
                    </GameNotice>
                ) : null}
                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                    <GameCandyButton
                        disabled={locked}
                        onClick={onClose}
                        size="lg"
                        tone="cream"
                    >
                        {used ? 'Zatvori' : 'Kasnije'}
                    </GameCandyButton>
                    {used ? (
                        <GameCandyButton onClick={onOpenRecap} size="lg">
                            {`Otvori svoju ${newYearCelebration.recapYear}.`}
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
