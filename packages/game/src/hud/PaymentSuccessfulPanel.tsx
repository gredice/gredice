'use client';

import { Button } from '@gredice/ui/Button';
import { GameReceiptIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import { BlockOptionsBurst } from '../blockOptions/BlockOptionsArt';
import { useGameAudio } from '../hooks/useGameAudio';
import { GameModal } from '../shared-ui/game-modal';
import {
    gameMotionIndex,
    gamePopClassName,
    gameWiggleClassName,
} from '../shared-ui/game-motion';
import {
    GameMedallion,
    gameCandyClassName,
} from '../shared-ui/game-pieces/GamePieces';

export function PaymentSuccessfulPanel({
    isSuccess,
    onClose,
}: {
    isSuccess: boolean;
    onClose: () => void;
}) {
    const { resumeIfNeeded } = useGameAudio();
    function handleOpenChange(newOpen: boolean) {
        if (newOpen) {
            return;
        }
        onClose();
        resumeIfNeeded();
    }

    const title = 'Plaćanje uspješno';
    const messages = {
        text: [
            'Hvala ti na tvojoj podršci! Tvoje plaćanje je uspješno obrađeno.',
            'Uskoro ćeš moći uživati u svom još ljepšem vrtu.',
            'Dobit ćeš obavijest kad tvoje narudžbe budu spremne.',
            'Nastavi uživati u Gredici i stvori svoj vrt iz snova! 🌻',
        ],
    };

    return (
        <GameModal
            title={title}
            open={isSuccess}
            onOpenChange={handleOpenChange}
            className="max-w-screen-md"
        >
            <div className="grid md:grid-cols-2 [grid-template-areas:'sunflower'_'content'] md:[grid-template-areas:'content_sunflower'] md:p-2 gap-4 md:gap-6">
                <Stack spacing={5} className="[grid-area:content]">
                    <Stack spacing={3}>
                        <Row spacing={3} className="mb-1">
                            {/* A game moment: the receipt pops in with the
                                one-shot confetti burst (none under reduced
                                motion). */}
                            <span className="relative shrink-0">
                                <GameMedallion
                                    className={gamePopClassName}
                                    size="lg"
                                    style={gameMotionIndex(2)}
                                    tone="grass"
                                >
                                    <GameReceiptIcon />
                                </GameMedallion>
                                <BlockOptionsBurst className="top-1/2 left-1/2" />
                            </span>
                            <Typography
                                level="h2"
                                className="min-w-0 text-3xl font-extrabold md:text-4xl"
                            >
                                {title}
                            </Typography>
                        </Row>
                        {messages.text.map((text) => (
                            <Typography key={`${text}`} level="body1">
                                {text}
                            </Typography>
                        ))}
                    </Stack>
                    <Button
                        variant="plain"
                        data-tone="grass"
                        className={gameCandyClassName('min-h-12 text-base')}
                        endDecorator={<Navigate className="size-5" />}
                        onClick={() => handleOpenChange(false)}
                    >
                        Kreni u avanturu
                    </Button>
                </Stack>
                <div className="flex h-full w-full flex-row items-end justify-center rounded-[1.375rem] border-2 border-tertiary/60 bg-tertiary/20 bg-[radial-gradient(circle_at_50%_88%,rgb(123_208_58_/_0.4)_0,rgb(229_247_210_/_0.45)_36%,transparent_70%)] pt-4 dark:bg-[radial-gradient(circle_at_50%_88%,rgb(123_208_58_/_0.32)_0,rgb(123_208_58_/_0.1)_36%,transparent_70%)] [grid-area:sunflower]">
                    <div className="size-40 relative">
                        {/* The mascot sways once after the receipt lands. */}
                        <Image
                            className={gameWiggleClassName}
                            style={{ animationDelay: '360ms' }}
                            src={sunflowerMascotArtwork}
                            alt="Suncokret"
                            width={160}
                            height={160}
                            loading="eager"
                        />
                    </div>
                </div>
            </div>
        </GameModal>
    );
}
