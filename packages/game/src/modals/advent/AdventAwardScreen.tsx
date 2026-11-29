'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import Confetti from 'react-confetti-boom';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { SantaCapIcon } from '../../icons/SantaCap';
import {
    gameCandyClassName,
    gameChipClassName,
} from '../../shared-ui/game-pieces/GamePieces';

type AdventAward = {
    kind: 'sunflowers' | 'plant' | 'decoration' | 'tree-decoration' | 'gift';
    amount?: number;
    plantSortId?: number;
    blockId?: string;
    day?: number;
    title?: string;
    gift?: string;
    delivery?: string;
};

type AdventAwardDescription = {
    title: string;
    description: string;
};

type AdventAwardScreenProps = {
    award: AdventAward;
    description: AdventAwardDescription;
    onContinue: () => void;
};

function PlantAwardImage({ plantSortId }: { plantSortId?: number }) {
    const { data: plantSort } = usePlantSort(plantSortId);
    return (
        <PlantOrSortImage
            width={120}
            height={120}
            className="rounded-lg"
            plantSort={plantSort ?? null}
        />
    );
}

function AwardImage({ award }: { award: AdventAward }) {
    switch (award.kind) {
        case 'sunflowers':
            return (
                <div className="relative">
                    <SantaCapIcon className="absolute -top-4 left-1/2 -translate-x-1/2 w-16 h-12 z-10 -rotate-12" />
                    <Image
                        src={sunflowerMascotArtwork}
                        alt="Suncokret"
                        width={120}
                        height={120}
                        loading="eager"
                    />
                </div>
            );
        case 'plant':
            return <PlantAwardImage plantSortId={award.plantSortId} />;
        case 'decoration':
        case 'tree-decoration':
            if (award.blockId) {
                return (
                    <BlockImage
                        blockName={award.blockId}
                        width={120}
                        height={120}
                        className="rounded-lg"
                    />
                );
            }
            return <div className="text-6xl">🎄</div>;
        case 'gift':
            if (award.gift === 'christmas-tree') {
                return <div className="text-6xl">🎄</div>;
            }
            return <div className="text-6xl">🎁</div>;
        default:
            return <div className="text-6xl">🎁</div>;
    }
}

export function AdventAwardScreen({
    award,
    description,
    onContinue,
}: AdventAwardScreenProps) {
    return (
        <Stack spacing={8} className="items-center text-center p-8 relative">
            <Confetti mode="fall" particleCount={50} />

            {/* Award image */}
            <div className="relative z-10">
                <AwardImage award={award} />
            </div>

            {/* Amount for sunflowers */}
            {award.kind === 'sunflowers' && award.amount && (
                <Typography
                    level="h1"
                    className={cx(
                        gameChipClassName,
                        'inline-flex items-center gap-2 py-1 pr-6 pl-2 text-4xl',
                    )}
                >
                    <GameSunflowerIcon aria-hidden className="size-11" />
                    {award.amount}
                </Typography>
            )}

            {/* Description */}
            <Stack spacing={2}>
                {award.kind !== 'sunflowers' && (
                    <Typography level="h4" className="font-extrabold">
                        {description.title}
                    </Typography>
                )}
                <Typography level="body1" className="text-muted-foreground">
                    {description.description}
                </Typography>
            </Stack>

            {/* Continue button */}
            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName('min-h-12 px-6')}
                data-tone="grass"
                onClick={onContinue}
                endDecorator={<Navigate className="size-5 shrink-0" />}
            >
                Preuzmi
            </Button>
        </Stack>
    );
}
