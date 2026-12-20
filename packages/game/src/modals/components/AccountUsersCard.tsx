import { Add } from '@gredice/ui/icons';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { UserAvatar } from '@gredice/ui/UserAvatar';
import { useCurrentAccountUsers } from '../../hooks/useCurrentAccountUsers';
import { GameModal } from '../../shared-ui/game-modal';
import { gameRiseEachClassName } from '../../shared-ui/game-motion';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import {
    gameSettingsHintClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { InviteUserForm } from './InviteUserForm';
import { PendingInvitationsList } from './PendingInvitationsList';

export function AccountUsersCard() {
    const accountUsers = useCurrentAccountUsers();

    return (
        <GameSettingsCard>
            <GameSettingsRow
                align="start"
                description="Upravljaj korisnicima na računu i pozovi nove korisnike."
                label="Korisnici na računu"
            >
                <GameModal
                    trigger={
                        <GameCandyButton
                            startDecorator={
                                <Add aria-hidden className="size-4" />
                            }
                        >
                            Pozovi
                        </GameCandyButton>
                    }
                    title="Pozovi korisnika"
                >
                    <Stack spacing={4}>
                        <Typography level="h5">
                            Pozovi novog korisnika
                        </Typography>
                        <Typography level="body2">
                            Unesite email adresu korisnika kojeg želite pozvati
                            na račun.
                        </Typography>
                        <InviteUserForm />
                    </Stack>
                </GameModal>
            </GameSettingsRow>
            {accountUsers.isLoading && (
                <Spinner
                    loading
                    className="size-5"
                    loadingLabel="Učitavanje korisnika..."
                />
            )}
            {accountUsers.isSuccess &&
                (accountUsers.data?.length ?? 0) === 0 && (
                    <span className={gameSettingsHintClassName}>
                        Trenutno nema pridruženih korisnika.
                    </span>
                )}
            {accountUsers.isError && (
                <span className={gameSettingsHintClassName}>
                    Došlo je do greške pri učitavanju korisnika. Pokušaj ponovno
                    kasnije.
                </span>
            )}
            {accountUsers.isSuccess && (accountUsers.data?.length ?? 0) > 0 && (
                <>
                    <div className={gameSettingsRuleClassName} />
                    <div
                        className={`flex flex-col gap-2 ${gameRiseEachClassName}`}
                    >
                        {accountUsers.data?.map((user) => (
                            <GameSettingsRow
                                key={user.id}
                                description={user.userName}
                                icon={
                                    <UserAvatar
                                        achievementCount={user.achievementCount}
                                        avatarUrl={user.avatarUrl}
                                        displayName={user.displayName}
                                        className="size-9"
                                    />
                                }
                                label={user.displayName}
                            />
                        ))}
                    </div>
                </>
            )}
            <PendingInvitationsList />
        </GameSettingsCard>
    );
}
