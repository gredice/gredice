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
            {/* Sad emoji */}
            <div className="text-6xl">😢</div>

            {/* Message */}
            <Stack spacing={4}>
                <Typography level="h4" className="font-extrabold">
                    Dan {day}
                </Typography>
                <Typography level="body2">
                    Nažalost, nagrade za ovaj dan su istekle.
                </Typography>
                <Typography level="body2">
                    Ne brini, ima još vremena za pokupiti ostale nagrade! 🎁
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
                U redu
            </Button>
        </Stack>
    );
}
