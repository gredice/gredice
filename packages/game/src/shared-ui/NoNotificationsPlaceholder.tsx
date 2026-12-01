import { GameMailboxIcon } from '@gredice/ui/GameIcons';
import { GameEmptyState } from './GameEmptyState';

export function NoNotificationsPlaceholder() {
    return (
        <GameEmptyState
            icon={<GameMailboxIcon aria-hidden />}
            title="Nema novih obavijesti"
        />
    );
}
