import { clientPublic } from '@gredice/client';
import { GameLockIcon } from '@gredice/ui/GameIcons';
import { CompanyFacebook, Security } from '@gredice/ui/icons';
import { Spinner } from '@gredice/ui/Spinner';
import { Stack } from '@gredice/ui/Stack';
import { useCallback, useState } from 'react';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useGardenAccountGroups } from '../../hooks/useGardenAccountGroups';
import { useUserLogins } from '../../hooks/useUserLogins';
import { useIsLocalHudPreview } from '../../localPreview';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import {
    GameCandyButton,
    GameMedallion,
} from '../../shared-ui/game-pieces/GamePieces';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { gameSettingsHintClassName } from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { AccountDeletionButton } from './AccountDeletionButton';
import { CompanyGoogle } from './CompanyGoogle';
import { FacebookLoginButton } from './FacebookLoginButton';
import { GoogleLoginButton } from './GoogleLoginButton';

export function SecurityTab() {
    const currentUser = useCurrentUser();
    const preview = useIsLocalHudPreview();
    const user = currentUser.data;
    const canRequestDeletion = !preview && user?.isTemporary === false;
    const groups = useGardenAccountGroups(!canRequestDeletion);
    const activeAccount = groups.data?.find((group) => group.isCurrent);
    const { data: userLogins, isLoading: userLoginsLoading } = useUserLogins(
        currentUser.data?.id,
    );
    const passwordLoginConnected = userLogins?.methods?.some(
        (login) => login.provider === 'password',
    );
    const googleConnected = userLogins?.methods?.some(
        (login) => login.provider === 'google',
    );
    const facebookConnected = userLogins?.methods?.some(
        (login) => login.provider === 'facebook',
    );

    const [changePasswordPending, setChangePasswordPending] = useState(false);
    const [changePasswordSent, setChangePasswordSent] = useState(false);
    const handleSendChangePassword = useCallback(async () => {
        const userName = currentUser.data?.userName;
        if (!userName) return;
        setChangePasswordPending(true);
        try {
            await clientPublic().api.auth['send-change-password-email'].$post({
                json: { email: userName },
            });
            setChangePasswordSent(true);
        } catch (error) {
            console.error('Failed to send change password email', error);
        } finally {
            setChangePasswordPending(false);
        }
    }, [currentUser.data?.userName]);

    return (
        <Stack spacing={6} className="ph-no-capture ph-mask">
            <GameSectionHeader icon={<GameLockIcon aria-hidden />}>
                Sigurnost
            </GameSectionHeader>
            <Stack spacing={3}>
                <GameSettingsCard>
                    <GameSettingsRow
                        description={currentUser.data?.userName}
                        label="Prijava putem email adrese"
                    />
                </GameSettingsCard>
                <GameSettingsCard>
                    <GameSettingsRow
                        description={
                            passwordLoginConnected
                                ? 'Tvoj račun ima postavljenu zaporku.'
                                : 'Trenutno nemaš postavljenu zaporku.'
                        }
                        icon={
                            passwordLoginConnected ? (
                                <GameMedallion tone="grass">
                                    <Security className="size-5" />
                                </GameMedallion>
                            ) : undefined
                        }
                        label="Prijava putem emaila i zaporke."
                    />
                    {changePasswordSent ? (
                        <GameNotice role="status" tone="grass">
                            Link za promjenu zaporke je poslan na tvoj email.
                        </GameNotice>
                    ) : (
                        <GameCandyButton
                            aria-busy={changePasswordPending || undefined}
                            disabled={changePasswordPending}
                            fullWidth
                            onClick={handleSendChangePassword}
                            tone="cream"
                        >
                            {passwordLoginConnected
                                ? 'Promijeni zaporku'
                                : 'Postavi zaporku'}
                        </GameCandyButton>
                    )}
                </GameSettingsCard>
                <GameSettingsCard>
                    {userLoginsLoading && (
                        <Spinner
                            loading
                            className="size-5"
                            loadingLabel="Učitavanje prijava..."
                        />
                    )}
                    {!userLoginsLoading && (
                        <>
                            <span className={gameSettingsHintClassName}>
                                Poveži svoj račun s društvenim mrežama za bržu i
                                sigurniju prijavu.
                            </span>
                            {facebookConnected && (
                                <GameSettingsRow
                                    icon={
                                        <CompanyFacebook
                                            aria-hidden
                                            className="size-8 shrink-0"
                                        />
                                    }
                                    label="Tvoj Facebook račun je povezan."
                                />
                            )}
                            {googleConnected && (
                                <GameSettingsRow
                                    icon={
                                        <CompanyGoogle className="size-8 shrink-0" />
                                    }
                                    label="Tvoj Google račun je povezan."
                                />
                            )}
                            {!facebookConnected && !googleConnected && (
                                <span className={gameSettingsHintClassName}>
                                    Trenutno nemaš povezanih računa.
                                </span>
                            )}
                            {(!facebookConnected || !googleConnected) && (
                                <Stack spacing={2}>
                                    {!facebookConnected && (
                                        <FacebookLoginButton
                                            href={`https://api.gredice.com/api/auth/facebook?timeZone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`}
                                        />
                                    )}
                                    {!googleConnected && (
                                        <GoogleLoginButton
                                            href={`https://api.gredice.com/api/auth/google?timeZone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`}
                                        />
                                    )}
                                </Stack>
                            )}
                        </>
                    )}
                </GameSettingsCard>
                {canRequestDeletion && (
                    <GameSettingsCard tone="ripe">
                        <GameSettingsRow
                            label="Brisanje računa"
                            description="Provjeri što će se ukloniti prije nego što zatražiš poveznicu za potvrdu. Brisanje je trajno."
                        />
                        {groups.isPending ? (
                            <Spinner
                                loading
                                loadingLabel="Učitavanje računa..."
                            />
                        ) : groups.isError || !activeAccount ? (
                            <GameNotice
                                role="alert"
                                tone="ripe"
                                action={
                                    <GameCandyButton
                                        tone="cream"
                                        onClick={() => void groups.refetch()}
                                    >
                                        Pokušaj ponovno
                                    </GameCandyButton>
                                }
                            >
                                Ne možemo učitati aktivni račun.
                            </GameNotice>
                        ) : (
                            <AccountDeletionButton
                                key={`${user.id}:${activeAccount.accountId}`}
                                accountId={activeAccount.accountId}
                                userId={user.id}
                            />
                        )}
                    </GameSettingsCard>
                )}
            </Stack>
        </Stack>
    );
}
