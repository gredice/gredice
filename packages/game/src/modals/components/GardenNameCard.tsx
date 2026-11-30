import { type FormEvent, useEffect, useState } from 'react';
import { useRenameGarden } from '../../hooks/useRenameGarden';
import { GameInput } from '../../shared-ui/game-pieces/GameInput';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import {
    gameSettingsHintClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';

type GardenNameCardProps = {
    gardenId: number;
    gardenName: string;
    gardenCreatedAt?: string | Date;
};

const memberFormatter = new Intl.DateTimeFormat('hr-HR', {
    month: 'long',
    year: 'numeric',
});

export function GardenNameCard({
    gardenId,
    gardenName,
    gardenCreatedAt,
}: GardenNameCardProps) {
    const renameGarden = useRenameGarden(gardenId);
    const [name, setName] = useState(gardenName);

    useEffect(() => {
        setName(gardenName);
    }, [gardenName]);

    const trimmedName = name.trim();
    const isRenameDisabled =
        !trimmedName ||
        trimmedName === gardenName.trim() ||
        renameGarden.isPending;

    const handleRenameGarden = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const nextName = name.trim();
        if (!nextName) {
            return;
        }

        try {
            await renameGarden.mutateAsync({ name: nextName });
        } catch (error) {
            console.error('Failed to rename garden', error);
        }
    };

    const createdAtDisplay = gardenCreatedAt
        ? memberFormatter.format(new Date(gardenCreatedAt))
        : undefined;

    return (
        <GameSettingsCard>
            <form className="flex flex-col gap-3" onSubmit={handleRenameGarden}>
                <GameInput
                    name="gardenName"
                    label="Naziv vrta"
                    description="Ovo ime će biti prikazano i drugim korisnicima aplikacije Gredice."
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Unesite naziv vrta..."
                    required
                    disabled={renameGarden.isPending}
                />
                <div className={gameSettingsRuleClassName} />
                <div className="flex flex-wrap items-center justify-between gap-3">
                    {createdAtDisplay ? (
                        <span className={gameSettingsHintClassName}>
                            Kreiran: {createdAtDisplay}
                        </span>
                    ) : (
                        <span />
                    )}
                    <GameCandyButton
                        aria-busy={renameGarden.isPending || undefined}
                        disabled={isRenameDisabled}
                        type="submit"
                    >
                        Spremi
                    </GameCandyButton>
                </div>
            </form>
        </GameSettingsCard>
    );
}
