'use client';

import { Button } from '@gredice/ui/Button';
import { Navigate } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { SantaCapIcon } from '../../icons/SantaCap';
import { gameCandyClassName } from '../../shared-ui/game-pieces/GamePieces';
import { AdventLegalLinks } from './AdventLegalLinks';
import { adventTitleFont } from './fonts';

type AdventWelcomeScreenProps = {
    onContinue: () => void;
    rulesUrl: string;
    privacyUrl: string;
    simulated?: boolean;
};

export function AdventWelcomeScreen({
    onContinue,
    rulesUrl,
    privacyUrl,
    simulated = false,
}: AdventWelcomeScreenProps) {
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
                {simulated
                    ? 'Otvori današnje polje za ogledni dnevni poklon. Za ogledni završni poklon otvori sva 24 polja.'
                    : 'Otvori jedno polje svaki dan i odmah dobivaš dnevni poklon. Za fizički poklon iznenađenja otvori svih 24 polja.'}
            </Typography>

            <AdventLegalLinks rulesUrl={rulesUrl} privacyUrl={privacyUrl} />

            {/* Continue button */}
            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName('min-h-12 px-6')}
                data-tone="grass"
                onClick={onContinue}
                endDecorator={<Navigate className="size-5 shrink-0" />}
            >
                Prikaži kalendar
            </Button>
        </Stack>
    );
}
