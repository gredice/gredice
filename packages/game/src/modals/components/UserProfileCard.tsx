import { AvatarSelectionMenu } from '@gredice/ui/AvatarSelectionMenu';
import { Edit } from '@gredice/ui/icons';
import { UserAchievementProgress } from '@gredice/ui/UserAvatar';
import type { FormEvent } from 'react';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useUpdateUser } from '../../hooks/useUpdateUser';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import {
    gameSettingsHintClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { ProfileAvatar } from '../../shared-ui/ProfileAvatar';

export function UserProfileCard() {
    const currentUser = useCurrentUser();
    const updateUser = useUpdateUser();

    const memberFormatter = new Intl.DateTimeFormat('hr-HR', {
        month: 'long',
        year: 'numeric',
    });

    const memberSinceDisplay = currentUser.data?.createdAt
        ? memberFormatter.format(currentUser.data.createdAt)
        : undefined;

    const handleProfileUpdate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const displayName = formData.get('displayName');
        if (typeof displayName !== 'string') {
            return;
        }

        await updateUser.mutateAsync({ displayName });
    };

    const handleAvatarChange = async (avatarUrl: string | null) => {
        await updateUser.mutateAsync({ avatarUrl });
    };

    return (
        <GameSettingsCard>
            <form
                className="flex flex-col gap-3"
                onSubmit={handleProfileUpdate}
            >
                <div className="flex min-w-0 items-start gap-4">
                    <AvatarSelectionMenu
                        displayName={currentUser.data?.displayName}
                        avatarUrl={currentUser.data?.avatarUrl}
                        onChange={handleAvatarChange}
                    >
                        <button
                            type="button"
                            aria-label="Promijeni avatar"
                            className="relative shrink-0 cursor-pointer rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={updateUser.isPending}
                        >
                            <ProfileAvatar
                                size="lg"
                                className="[&_img]:size-auto hover:outline min-w-20 min-h-20 shrink-0"
                            />
                            <span className="pointer-events-none absolute right-0 top-0 flex size-7 items-center justify-center rounded-full border-2 border-[#4c9a1d] bg-[#7bd03a] text-[#163b06] shadow-[0_2px_0_#4c9a1d]">
                                <Edit aria-hidden className="size-3.5" />
                            </span>
                        </button>
                    </AvatarSelectionMenu>
                    <GameInput
                        className="flex-1"
                        name="displayName"
                        label="Prikazano ime"
                        description="Ovo ime će biti prikazano u vašem profilu i na svim vašim objavama."
                        defaultValue={currentUser.data?.displayName}
                        type="text"
                        placeholder="Unesite ime..."
                        required
                    />
                </div>
                {currentUser.data && (
                    <UserAchievementProgress
                        achievementCount={currentUser.data.achievementCount}
                    />
                )}
                <div className={gameSettingsRuleClassName} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className={gameSettingsHintClassName}>
                        Član od: {memberSinceDisplay}
                    </span>
                    <GameCandyButton
                        aria-busy={updateUser.isPending || undefined}
                        disabled={updateUser.isPending}
                        type="submit"
                    >
                        Spremi
                    </GameCandyButton>
                </div>
            </form>
        </GameSettingsCard>
    );
}
