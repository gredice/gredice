import { type FormEvent, useState } from 'react';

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

const MIN_BIRTH_YEAR = 1900;

const fullDateFormatter = new Intl.DateTimeFormat('hr-HR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
});

const currentYear = new Date().getUTCFullYear();

export function UserBirthdayCard() {
    const { data: user } = useCurrentUser();
    const updateUser = useUpdateUser();
    const [birthdayMessage, setBirthdayMessage] = useState<string | null>(null);
    const [birthdayError, setBirthdayError] = useState<string | null>(null);

    if (!user) {
        return null;
    }

    const birthday = user.birthday ?? null;
    const lastRewardDisplay = user.birthdayLastRewardAt
        ? fullDateFormatter.format(user.birthdayLastRewardAt)
        : null;
    const nextChangeDate = user.birthdayLastUpdatedAt
        ? (() => {
              const date = new Date(user.birthdayLastUpdatedAt.getTime());
              date.setUTCFullYear(date.getUTCFullYear() + 1);
              return date;
          })()
        : null;
    const nextChangeDisplay = nextChangeDate
        ? fullDateFormatter.format(nextChangeDate)
        : null;
    const birthdayLocked = nextChangeDate ? nextChangeDate > new Date() : false;

    const handleBirthdayUpdate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setBirthdayError(null);
        setBirthdayMessage(null);

        const formData = new FormData(event.currentTarget);
        const dayValue = formData.get('birthdayDay')?.toString().trim();
        const monthValue = formData.get('birthdayMonth')?.toString().trim();
        const yearValue = formData.get('birthdayYear')?.toString().trim();

        if (!dayValue || !monthValue) {
            setBirthdayError('Unesi i dan i mjesec rođendana.');
            return;
        }

        const day = Number(dayValue);
        const month = Number(monthValue);
        const year = yearValue ? Number(yearValue) : undefined;

        if (
            Number.isNaN(day) ||
            Number.isNaN(month) ||
            day <= 0 ||
            month <= 0
        ) {
            setBirthdayError('Datum rođendana mora biti broj.');
            return;
        }

        if (
            year &&
            (Number.isNaN(year) || year < MIN_BIRTH_YEAR || year > currentYear)
        ) {
            setBirthdayError('Godina rođendana nije valjana.');
            return;
        }

        try {
            const result = await updateUser.mutateAsync({
                birthday: {
                    day,
                    month,
                    ...(year ? { year } : {}),
                },
            });

            if (result?.birthdayReward) {
                setBirthdayMessage(
                    result.birthdayReward.late
                        ? `Darujemo ti mali 🎁 s malim zakašnjenjem. Sretan rođendan!`
                        : `Darujemo ti mali 🎁! Sretan rođendan!`,
                );
            } else {
                setBirthdayMessage('Rođendan je spremljen.');
            }
        } catch (error) {
            setBirthdayError(
                error instanceof Error
                    ? error.message
                    : 'Spremanje rođendana nije uspjelo.',
            );
        }
    };

    return (
        <GameSettingsCard>
            <form
                className="flex flex-col gap-3"
                onSubmit={handleBirthdayUpdate}
            >
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)] gap-3 sm:grid-cols-[minmax(5.5rem,1fr)_minmax(5.5rem,1fr)_minmax(10rem,2fr)]">
                    <GameInput
                        name="birthdayDay"
                        label="Dan *"
                        type="number"
                        min={1}
                        max={31}
                        required
                        placeholder="npr. 12"
                        defaultValue={birthday?.day?.toString() ?? ''}
                        disabled={birthdayLocked || updateUser.isPending}
                    />
                    <GameInput
                        name="birthdayMonth"
                        label="Mjesec *"
                        type="number"
                        min={1}
                        max={12}
                        required
                        placeholder="npr. 7"
                        defaultValue={birthday?.month?.toString() ?? ''}
                        disabled={birthdayLocked || updateUser.isPending}
                    />
                    <GameInput
                        name="birthdayYear"
                        label="Godina"
                        type="number"
                        min={MIN_BIRTH_YEAR}
                        max={currentYear}
                        placeholder="npr. 1992"
                        defaultValue={
                            birthday?.year != null
                                ? birthday.year.toString()
                                : ''
                        }
                        disabled={birthdayLocked || updateUser.isPending}
                    />
                </div>
                <div className="flex flex-col gap-1">
                    <span className={gameSettingsHintClassName}>
                        {birthdayLocked && nextChangeDisplay
                            ? `Rođendan možeš ponovno promijeniti ${nextChangeDisplay}.`
                            : `Na tvoj rođendan darujemo ti mali 🎁.`}
                    </span>
                    {lastRewardDisplay && (
                        <span className={gameSettingsHintClassName}>
                            Posljednji rođendanski poklon: {lastRewardDisplay}
                        </span>
                    )}
                </div>
                {birthdayMessage && (
                    <GameNotice role="status" tone="grass">
                        {birthdayMessage}
                    </GameNotice>
                )}
                {birthdayError && (
                    <GameNotice role="alert" tone="ripe">
                        {birthdayError}
                    </GameNotice>
                )}
                <div className={gameSettingsRuleClassName} />
                <div className="flex justify-end">
                    <GameCandyButton
                        aria-busy={updateUser.isPending || undefined}
                        disabled={updateUser.isPending || birthdayLocked}
                        type="submit"
                    >
                        Spremi rođendan
                    </GameCandyButton>
                </div>
            </form>
        </GameSettingsCard>
    );
}
