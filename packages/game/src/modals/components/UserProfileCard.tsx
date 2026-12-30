import { AvatarSelectionMenu } from '@gredice/ui/AvatarSelectionMenu';
import { Check, Edit } from '@gredice/ui/icons';
import { UserAchievementProgress } from '@gredice/ui/UserAvatar';
import { type FormEvent, useRef, useState } from 'react';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useUpdateUser } from '../../hooks/useUpdateUser';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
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
    // The name in the field, once edited. The notice shows only while the
    // field still holds the name the latest save confirmed, so it never
    // speaks for an edit not yet sent.
    const [draftName, setDraftName] = useState<string | null>(null);
    const [noticeName, setNoticeName] = useState<string | null>(null);
    // The name the server holds, as far as this card knows: the last name
    // a save here confirmed, kept apart from the notice. Until then, the
    // loaded profile. The loaded profile lags a save until its read
    // refreshes, so an avatar save checks the field against this.
    const [confirmedName, setConfirmedName] = useState<string | null>(null);
    const latestSave = useRef(0);
    const persistedName = currentUser.data?.displayName ?? '';
    const currentName = (draftName ?? persistedName).trim();
    const serverName = confirmedName ?? persistedName.trim();
    const saved = noticeName !== null && noticeName === currentName;

    async function save(
        changes: Parameters<typeof updateUser.mutateAsync>[0],
        noticeFor: string | null,
    ) {
        const saveId = ++latestSave.current;
        setNoticeName(null);
        try {
            await updateUser.mutateAsync(changes);
        } catch {
            // The mutation reports the failure; no success to show.
            return;
        }
        const sentName = changes.displayName?.trim();
        if (sentName !== undefined) setConfirmedName(sentName);
        if (saveId === latestSave.current) setNoticeName(noticeFor);
    }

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

        await save({ displayName }, displayName.trim());
    };

    const handleAvatarChange = async (avatarUrl: string | null) => {
        // Only the avatar is sent: the whole profile is saved only when the
        // name in the field is the one the server holds.
        await save(
            { avatarUrl },
            currentName === serverName ? currentName : null,
        );
    };

    return (
        <GameSettingsCard>
            <form
                className="ph-no-capture ph-mask flex flex-col gap-3"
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
                        onChange={(event) => setDraftName(event.target.value)}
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
                {saved ? (
                    <GameNotice
                        icon={<Check aria-hidden />}
                        role="status"
                        tone="grass"
                    >
                        Profil je spremljen.
                    </GameNotice>
                ) : null}
            </form>
        </GameSettingsCard>
    );
}
