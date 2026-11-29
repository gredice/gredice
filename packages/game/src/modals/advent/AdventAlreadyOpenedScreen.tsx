'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { Check } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { usePlantSort } from '../../hooks/usePlantSorts';
import {
    GameMedallion,
    gameCandyClassName,
    gameChipClassName,
    gameSocketClassName,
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

type AdventAlreadyOpenedScreenProps = {
    day: number;
    awards: AdventAward[];
    onClose: () => void;
};

function PlantAwardSmallImage({ plantSortId }: { plantSortId?: number }) {
    const { data: plantSort } = usePlantSort(plantSortId);
    return (
        <PlantOrSortImage
            width={40}
            height={40}
            className="rounded-md"
            plantSort={plantSort ?? null}
        />
    );
}

function SmallAwardImage({ award }: { award: AdventAward }) {
    switch (award.kind) {
        case 'sunflowers':
            return (
                <div className="relative flex items-center gap-2">
                    <Image
                        src={sunflowerMascotArtwork}
                        alt="Suncokret"
                        width={40}
                        height={40}
                    />
                    <span
                        className={cx(gameChipClassName, 'px-2 py-0.5 text-sm')}
                    >
                        x{award.amount}
                    </span>
                </div>
            );
        case 'plant':
            return <PlantAwardSmallImage plantSortId={award.plantSortId} />;
        case 'decoration':
        case 'tree-decoration':
            if (award.blockId) {
                return (
                    <BlockImage
                        blockName={award.blockId}
                        width={40}
                        height={40}
                        className="rounded-lg"
                    />
                );
            }
            return <div className="text-3xl">🎄</div>;
        case 'gift':
            if (award.gift === 'christmas-tree') {
                return <div className="text-3xl">🎄</div>;
            }
            return <div className="text-3xl">🎁</div>;
        default:
            return <div className="text-3xl">🎁</div>;
    }
}

export function AdventAlreadyOpenedScreen({
    day,
    awards,
    onClose,
}: AdventAlreadyOpenedScreenProps) {
    const isLastDay = day === 24;

    return (
        <Stack spacing={8} className="items-center text-center p-8">
            {/* Checkmark icon */}
            <GameMedallion size="xl" tone="grass">
                <Check className="size-8 stroke-[3]" />
            </GameMedallion>

            {/* Message */}
            <Stack spacing={4}>
                <Typography level="h4" className="font-extrabold">
                    Dan {day}
                </Typography>
                <Typography level="body2">
                    Nagrade za ovaj dan su već skupljene!
                </Typography>
            </Stack>

            {/* Awards list */}
            {awards.length > 0 && (
                <Stack spacing={4} className="w-full">
                    <Typography
                        level="body2"
                        className="text-muted-foreground font-extrabold"
                    >
                        Nagrade:
                    </Typography>
                    <div className="flex flex-wrap justify-center gap-3">
                        {awards.map((award) => (
                            <div
                                key={`${award.kind}-${award.blockId ?? award.amount ?? ''}`}
                                className={cx(gameSocketClassName, 'p-3')}
                            >
                                <SmallAwardImage award={award} />
                            </div>
                        ))}
                    </div>
                </Stack>
            )}

            {/* Come back message */}
            {!isLastDay && (
                <Typography level="body2">
                    Vrati se već sutra po nove nagrade! 🎁
                </Typography>
            )}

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
