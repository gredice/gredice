'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { GameGiftIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useEffect, useMemo, useState } from 'react';
import Confetti from 'react-confetti-boom';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useOpenGiftBox } from '../hooks/useOpenGiftBox';
import { GameModal } from '../shared-ui/game-modal';
import { gameCandyClassName } from '../shared-ui/game-pieces/GamePieces';
import { useGiftBoxParam } from '../useUrlState';
import { GiftBoxRewardScreen } from './GiftBoxRewardScreen';

const ADVENT_YEAR = 2025;
const ADVENT_END_DATE = new Date(ADVENT_YEAR, 11, 25);

export function GiftBoxModal() {
    const [giftBoxParam, setGiftBoxParam] = useGiftBoxParam();
    const { data: garden, isLoading } = useCurrentGarden();
    const openGiftBox = useOpenGiftBox();
    const [giftOpened, setGiftOpened] = useState(false);
    const [reward, setReward] = useState<{
        kind: 'plant' | 'operation';
        entityTypeName: 'plantSort' | 'operation';
        entityId: string;
        title: string;
    } | null>(null);
    const isOpen = Boolean(giftBoxParam);
    const canOpenGift = useMemo(() => new Date() >= ADVENT_END_DATE, []);
    const handleClose = () => {
        setGiftBoxParam(null);
        setGiftOpened(false);
        setReward(null);
        openGiftBox.reset();
    };

    useEffect(() => {
        if (
            openGiftBox.isSuccess &&
            openGiftBox.data &&
            'reward' in openGiftBox.data &&
            openGiftBox.data.reward
        ) {
            setGiftOpened(true);
            setReward(openGiftBox.data.reward);
        }
    }, [openGiftBox.data, openGiftBox.isSuccess]);

    const blockName = garden?.stacks
        ?.flatMap((stack) => stack.blocks)
        .find((block) => block.id === giftBoxParam)?.name;

    const errorMessage =
        openGiftBox.error instanceof Error ? openGiftBox.error.message : null;

    const handleOpenGift = () => {
        if (!garden || !giftBoxParam) {
            return;
        }
        openGiftBox.mutate({ gardenId: garden.id, blockId: giftBoxParam });
    };

    return (
        <GameModal
            open={isOpen}
            onOpenChange={(open) => !open && handleClose()}
            title="Poklon kutija"
            headerIcon={<GameGiftIcon />}
            headerIconTone="ripe"
        >
            {reward ? (
                <GiftBoxRewardScreen reward={reward} onClose={handleClose} />
            ) : (
                <Stack spacing={6} className="relative">
                    {giftOpened && <Confetti mode="fall" particleCount={40} />}
                    <div className="flex justify-center rounded-[1.375rem] border-2 border-tertiary/60 bg-tertiary/20 bg-[radial-gradient(circle_at_50%_60%,rgb(255_211_28_/_0.45)_0,rgb(255_241_184_/_0.35)_38%,transparent_70%)] py-4 dark:bg-[radial-gradient(circle_at_50%_60%,rgb(255_211_28_/_0.28)_0,rgb(255_179_0_/_0.1)_38%,transparent_70%)]">
                        {!giftBoxParam || isLoading ? (
                            <span className="size-28"></span>
                        ) : blockName ? (
                            <BlockImage
                                blockName={blockName}
                                width={160}
                                height={160}
                                className="rounded-lg"
                            />
                        ) : (
                            <span className="size-20 text-[80px]">🎁</span>
                        )}
                    </div>

                    <Stack spacing={2}>
                        <Typography
                            level="body1"
                            className="text-lg font-extrabold"
                        >
                            Sretan Božić! 🎄
                        </Typography>
                        {giftOpened ? (
                            <Typography level="body2" secondary>
                                Poklon je otvoren i spremljen u tvoj ruksak.
                            </Typography>
                        ) : (
                            <Typography level="body2" secondary>
                                Otvori svoj poklon i preuzmi novo iznenađenje u
                                ruksak.
                            </Typography>
                        )}
                        {!canOpenGift && (
                            <Typography level="body2" secondary>
                                Poklon kutije možeš otvoriti nakon adventa
                                (25.12.).
                            </Typography>
                        )}
                        {errorMessage && (
                            <Typography
                                level="body2"
                                className="text-red-500 dark:text-red-400"
                            >
                                {errorMessage}
                            </Typography>
                        )}
                    </Stack>

                    {giftOpened ? (
                        <Button
                            type="button"
                            variant="plain"
                            className={gameCandyClassName(
                                'min-h-11 self-start px-5',
                            )}
                            data-tone="grass"
                            onClick={handleClose}
                        >
                            U redu
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="plain"
                            className={gameCandyClassName(
                                'min-h-11 self-start px-5',
                            )}
                            data-tone="grass"
                            onClick={handleOpenGift}
                            disabled={!canOpenGift || openGiftBox.isPending}
                        >
                            Otvori poklon
                        </Button>
                    )}
                </Stack>
            )}
        </GameModal>
    );
}
