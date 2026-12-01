'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { GameGiftIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useGiftBoxStatus } from '../hooks/useGiftBoxStatus';
import { useOpenGiftBox } from '../hooks/useOpenGiftBox';
import { GameModal } from '../shared-ui/game-modal';
import { gameCandyClassName } from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { useGiftBoxParam } from '../useUrlState';
import { formatAdventOpening } from './advent/adventOpeningTime';
import { GiftBoxRewardScreen } from './GiftBoxRewardScreen';

export function GiftBoxModal() {
    const [giftBoxParam, setGiftBoxParam] = useGiftBoxParam();
    const { data: garden, isLoading } = useCurrentGarden();
    const liveGarden = useGameState(
        (state) => state.authenticatedGardenQueriesEnabled && !state.isMock,
    );
    const gardenId = liveGarden && !garden?.isSandbox ? garden?.id : undefined;
    const giftBoxStatus = useGiftBoxStatus(gardenId, giftBoxParam);
    const openGiftBox = useOpenGiftBox();
    const status = giftBoxStatus.isSuccess ? giftBoxStatus.data : undefined;
    const canOpenGift =
        status?.status === 'available' || status?.status === 'opened';
    const isCurrentOpening =
        openGiftBox.variables?.gardenId === gardenId &&
        openGiftBox.variables?.blockId === giftBoxParam;
    const reward = isCurrentOpening ? openGiftBox.data?.reward : undefined;
    const openingPending = isCurrentOpening && openGiftBox.isPending;
    const errorMessage = isCurrentOpening
        ? openGiftBox.error?.message
        : undefined;

    const handleClose = () => {
        void setGiftBoxParam(null);
        openGiftBox.reset();
    };
    const blockName = garden?.stacks
        ?.flatMap((stack) => stack.blocks)
        .find((block) => block.id === giftBoxParam)?.name;

    const handleOpenGift = () => {
        if (canOpenGift && gardenId !== undefined && giftBoxParam) {
            openGiftBox.mutate({ gardenId, blockId: giftBoxParam });
        }
    };

    return (
        <GameModal
            open={Boolean(giftBoxParam)}
            onOpenChange={(open) => !open && handleClose()}
            title="Poklon kutija"
            headerIcon={<GameGiftIcon />}
            headerIconTone="ripe"
        >
            {reward ? (
                <GiftBoxRewardScreen reward={reward} onClose={handleClose} />
            ) : (
                <Stack spacing={6} className="relative">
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
                        {status?.status === 'locked' ? (
                            <Typography level="body2" secondary role="status">
                                Poklon kutija se otvara{' '}
                                <time dateTime={status.unlocksAt}>
                                    {formatAdventOpening(
                                        status.unlocksAt,
                                        status.timeZone,
                                    )}
                                </time>
                                {status.timeZone === 'Europe/Zagreb'
                                    ? ' po zagrebačkom vremenu'
                                    : ''}
                                .
                            </Typography>
                        ) : canOpenGift ? (
                            <Typography level="body2" secondary>
                                {status?.status === 'opened'
                                    ? 'Poklon je spremljen u tvoj ruksak.'
                                    : 'Otvori svoj poklon i preuzmi novo iznenađenje u ruksak.'}
                            </Typography>
                        ) : giftBoxStatus.isError ? (
                            <Typography level="body2" secondary role="alert">
                                {giftBoxStatus.error.message}
                            </Typography>
                        ) : isLoading || gardenId !== undefined ? (
                            <Typography level="body2" secondary role="status">
                                Provjera dostupnosti poklona…
                            </Typography>
                        ) : (
                            <Typography level="body2" secondary>
                                Poklon kutija nije dostupna u ovom vrtu.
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

                    <Button
                        type="button"
                        variant="plain"
                        className={gameCandyClassName(
                            'min-h-11 self-start px-5',
                        )}
                        data-tone="grass"
                        onClick={
                            giftBoxStatus.isError
                                ? () => void giftBoxStatus.refetch()
                                : handleOpenGift
                        }
                        disabled={
                            giftBoxStatus.isError
                                ? giftBoxStatus.isFetching
                                : !canOpenGift || openingPending
                        }
                    >
                        {giftBoxStatus.isError
                            ? 'Pokušaj ponovno'
                            : status?.status === 'opened'
                              ? 'Prikaži nagradu'
                              : 'Otvori poklon'}
                    </Button>
                </Stack>
            )}
        </GameModal>
    );
}
