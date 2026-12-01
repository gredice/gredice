'use client';

import { Button } from '@gredice/ui/Button';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { gameCandyClassName } from '../../shared-ui/game-pieces/GamePieces';

type AdventMissedDayScreenProps = {
    day: number;
    today: number | null;
    onClose: () => void;
};

export function AdventMissedDayScreen({
    day,
    today,
    onClose,
}: AdventMissedDayScreenProps) {
    return (
        <Stack spacing={8} className="items-center text-center p-8">
            {/* Message */}
            <Stack spacing={4}>
                <Typography level="h4" className="font-extrabold">
                    Dan {day}
                </Typography>
                <Typography level="body2">
                    {today === null
                        ? 'Ovo je polje završilo. Poklon je bio dostupan samo na taj dan.'
                        : 'Ovo je polje završilo. Današnje polje možeš pogledati u kalendaru.'}
                </Typography>
            </Stack>

            {/* Close button */}
            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName('min-h-12 px-6')}
                data-tone="grass"
                onClick={onClose}
            >
                {today === null ? 'Natrag na kalendar' : 'Na današnje polje'}
            </Button>
        </Stack>
    );
}
