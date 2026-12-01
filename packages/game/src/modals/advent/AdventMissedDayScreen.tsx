'use client';

import { Button } from '@gredice/ui/Button';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { gameCandyClassName } from '../../shared-ui/game-pieces/GamePieces';

type AdventMissedDayScreenProps = {
    day: number;
    onClose: () => void;
};

export function AdventMissedDayScreen({
    day,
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
                    Ovo polje je isteklo. Poklon je bio dostupan na dan kojem
                    polje pripada.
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
                Natrag na kalendar
            </Button>
        </Stack>
    );
}
