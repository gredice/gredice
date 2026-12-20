import { Spinner } from '@gredice/ui/Spinner';
import { useAccountInvitations } from '../../hooks/useAccountInvitations';
import { useCancelInvitation } from '../../hooks/useInvitationMutations';
import { gameRiseEachClassName } from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import {
    gameSettingsHintClassName,
    gameSettingsLabelClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';

export function PendingInvitationsList() {
    const invitations = useAccountInvitations();
    const cancelInvitation = useCancelInvitation();

    if (invitations.isLoading) {
        return (
            <Spinner
                loading
                className="size-5"
                loadingLabel="Učitavanje pozivnica..."
            />
        );
    }

    if (invitations.isError) {
        return (
            <span className={gameSettingsHintClassName}>
                Došlo je do greške pri učitavanju pozivnica.
            </span>
        );
    }

    if (!invitations.data || invitations.data.length === 0) {
        return null;
    }

    return (
        <>
            <div className={gameSettingsRuleClassName} />
            <span className={gameSettingsLabelClassName}>
                Poslane pozivnice
            </span>
            <div className={`flex flex-col gap-2 ${gameRiseEachClassName}`}>
                {invitations.data.map((invitation) => (
                    <GameSettingsRow
                        key={invitation.id}
                        description="Na čekanju"
                        label={invitation.email}
                    >
                        <GameCandyButton
                            aria-busy={cancelInvitation.isPending || undefined}
                            disabled={cancelInvitation.isPending}
                            onClick={() =>
                                cancelInvitation.mutate(invitation.id)
                            }
                            tone="cream"
                        >
                            Otkaži
                        </GameCandyButton>
                    </GameSettingsRow>
                ))}
            </div>
        </>
    );
}
