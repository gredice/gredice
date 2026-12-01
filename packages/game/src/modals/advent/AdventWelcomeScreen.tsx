'use client';

import { Button } from '@gredice/ui/Button';
import { Navigate } from '@gredice/ui/icons';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerSantaMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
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
            {/* Suncokret in his Santa hat */}
            <Image
                src={sunflowerSantaMascotArtwork}
                alt="Suncokret"
                width={176}
                height={176}
                loading="eager"
            />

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
