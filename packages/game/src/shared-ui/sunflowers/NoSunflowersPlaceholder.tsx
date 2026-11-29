import { GameHistoryIcon } from '@gredice/ui/GameIcons';
import { GameMedallion } from '../game-pieces/GamePieces';

export function NoSunflowersPlaceholder() {
    return (
        <p className="flex items-center gap-3 text-sm font-semibold text-muted-foreground">
            <GameMedallion size="md">
                <GameHistoryIcon />
            </GameMedallion>
            <span>Nema aktivnosti suncokreta</span>
        </p>
    );
}
