'use client';

import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useUpdateUser } from '../../hooks/useUpdateUser';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';
import { gameSettingsHintClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

export function WhatsNewNotificationToggle() {
    const { data: currentUser, isError, isPending } = useCurrentUser();
    const updateUser = useUpdateUser();
    const widgetEnabled = !currentUser?.whatsNewPopupDisabled;
    const disabled = isPending || updateUser.isPending || !currentUser;

    return (
        <GameSettingsCard>
            <GameSettingsRow
                description="Prikaži mali widget s najnovijom objavom u igri."
                label="Što je novo u vrtu"
            >
                <GameToggle
                    aria-label="Prikaži widget Što je novo u vrtu"
                    checked={widgetEnabled}
                    disabled={disabled}
                    onCheckedChange={(checked) =>
                        updateUser.mutate({
                            whatsNewPopupDisabled: !checked,
                        })
                    }
                />
            </GameSettingsRow>
            {isError ? (
                <span className={gameSettingsHintClassName}>
                    Postavka widgeta nije učitana.
                </span>
            ) : null}
            {updateUser.isError ? (
                <span className={gameSettingsHintClassName}>
                    Postavka widgeta nije spremljena.
                </span>
            ) : null}
        </GameSettingsCard>
    );
}
