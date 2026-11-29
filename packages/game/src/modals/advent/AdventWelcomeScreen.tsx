'use client';

import { Button } from '@gredice/ui/Button';
import { Navigate } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { SantaCapIcon } from '../../icons/SantaCap';
import { KnownPages } from '../../knownPages';
import { gameCandyClassName } from '../../shared-ui/game-pieces/GamePieces';
import { adventTitleFont } from './fonts';

type AdventWelcomeScreenProps = {
    onContinue: () => void;
};

export function AdventWelcomeScreen({ onContinue }: AdventWelcomeScreenProps) {
    return (
        <Stack spacing={4} className="items-center text-center p-4">
            {/* Mascot with Santa cap */}
            <div className="relative">
                <SantaCapIcon className="absolute top-[-10px] left-1/2 translate-x-[-8px] size-16 z-10 rotate-12" />
                <Image
                    src={sunflowerMascotArtwork}
                    alt="Suncokret"
                    width={160}
                    height={160}
                    loading="eager"
                    className="relative"
                />
            </div>

            {/* Title */}
            <Typography
                level="h2"
                className={`text-2xl font-extrabold ${adventTitleFont.className}`}
            >
                Adventski kalendar
            </Typography>

            {/* Description */}
            <Typography level="body2" className="max-w-xs">
                Otvori jedno polje svaki dan i pripremi se za najbolja
                iznenađenja 🤩
            </Typography>

            <Typography level="body3" className="max-w-xs">
                Sudjelovanjem prihvaćaš{' '}
                <a
                    className="underline"
                    href={KnownPages.AdventRules2025}
                    target="_blank"
                    rel="noreferrer"
                >
                    Pravila natječaja
                </a>
                .
            </Typography>

            {/* Continue button */}
            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName('min-h-12 px-6')}
                data-tone="grass"
                onClick={onContinue}
                endDecorator={<Navigate className="size-5 shrink-0" />}
            >
                Nastavi
            </Button>
        </Stack>
    );
}
