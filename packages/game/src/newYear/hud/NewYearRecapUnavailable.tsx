import { newYearCelebration } from '@gredice/js/newYear';
import { GameFireworksIcon } from '@gredice/ui/GameIcons';
import { GameModal } from '../../shared-ui/game-modal';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';

/** Stands in for the recap when its code could not be loaded. */
export function NewYearRecapUnavailable({
    onClose,
    open,
}: {
    onClose: () => void;
    open: boolean;
}) {
    return (
        <GameModal
            className="md:max-w-md"
            headerIcon={<GameFireworksIcon aria-hidden className="size-11" />}
            headerIconTone="sunflower"
            onOpenChange={(nextOpen) => {
                if (!nextOpen) onClose();
            }}
            open={open}
            title={`Tvoja ${newYearCelebration.recapYear}.`}
        >
            <div className="mt-4 flex flex-col gap-4">
                <p className="leading-relaxed">
                    Pregled godine se nije učitao. Provjeri vezu, osvježi
                    stranicu i otvori ga ponovno.
                </p>
                <p className="leading-relaxed">
                    Hvala ti što si dio Gredica. Želimo ti još plodniju novu
                    godinu!
                </p>
                <GameCandyButton onClick={onClose} size="lg">
                    Natrag u vrt
                </GameCandyButton>
            </div>
        </GameModal>
    );
}
