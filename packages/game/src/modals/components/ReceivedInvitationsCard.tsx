import { GameMailboxIcon } from '@gredice/ui/GameIcons';
import { Spinner } from '@gredice/ui/Spinner';
import { useAcceptInvitation } from '../../hooks/useInvitationMutations';
import { usePendingInvitations } from '../../hooks/usePendingInvitations';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { gameSettingsLabelClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';

export function ReceivedInvitationsCard() {
    const pendingInvitations = usePendingInvitations();
    const acceptInvitation = useAcceptInvitation();

    if (pendingInvitations.isLoading) {
        return (
            <Spinner
                loading
                className="size-5"
                loadingLabel="Učitavanje pozivnica..."
            />
        );
    }

    if (!pendingInvitations.data || pendingInvitations.data.length === 0) {
        return null;
    }

    return (
        <GameSettingsCard>
            <span
                className={`${gameSettingsLabelClassName} flex items-center gap-2`}
            >
                <GameMailboxIcon aria-hidden className="size-6 shrink-0" />
                Pozivnice
            </span>
            {pendingInvitations.data.map((invitation) => (
                <GameSettingsRow
                    key={invitation.id}
                    label={`${invitation.invitedBy.displayName} te poziva da se pridružiš računu`}
                >
                    <GameCandyButton
                        aria-busy={acceptInvitation.isPending || undefined}
                        disabled={acceptInvitation.isPending}
                        onClick={() =>
                            acceptInvitation.mutate(invitation.token)
                        }
                    >
                        Prihvati
                    </GameCandyButton>
                </GameSettingsRow>
            ))}
        </GameSettingsCard>
    );
}
