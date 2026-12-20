'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { GameGiftIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useState } from 'react';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useGiftBoxStatus } from '../hooks/useGiftBoxStatus';
import { useOpenGiftBox } from '../hooks/useOpenGiftBox';
import { GameModal } from '../shared-ui/game-modal';
import {
    gameFadeInClassName,
    gameWiggleClassName,
} from '../shared-ui/game-motion';
import { gameCandyClassName } from '../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../useGameState';
import { formatAdventOpening } from './advent/adventOpeningTime';
import { GiftBoxRewardScreen } from './GiftBoxRewardScreen';

export function GiftBoxPanel({
    giftBoxParam,
    onClose,
}: {
    giftBoxParam: string | null;
    onClose: () => void;
}) {
    // While the dialog closes it keeps the box it showed, and the reward if
    // it was opened, so it does not flip back to the closed box as it fades.
    const [shownParam, setShownParam] = useState(giftBoxParam);
    if (giftBoxParam && giftBoxParam !== shownParam) {
        setShownParam(giftBoxParam);
    }
    const boxParam = giftBoxParam ?? shownParam;
    const { data: garden, isLoading } = useCurrentGarden();
    const liveGarden = useGameState(
        (state) => state.authenticatedGardenQueriesEnabled && !state.isMock,
    );
    const gardenId = liveGarden && !garden?.isSandbox ? garden?.id : undefined;
    // The status is fetched afresh each time the dialog opens.
    const giftBoxStatus = useGiftBoxStatus(gardenId, giftBoxParam);
    const openGiftBox = useOpenGiftBox();
    const liveStatus = giftBoxStatus.isSuccess ? giftBoxStatus.data : undefined;
    const [shownStatus, setShownStatus] = useState(liveStatus);
    if (giftBoxParam && shownStatus !== liveStatus) setShownStatus(liveStatus);
    const status = giftBoxParam ? liveStatus : shownStatus;
    const canOpenGift =
        status?.status === 'available' || status?.status === 'opened';
    const isCurrentOpening =
        openGiftBox.variables?.gardenId === gardenId &&
        openGiftBox.variables?.blockId === boxParam;
    const currentReward = isCurrentOpening
        ? openGiftBox.data?.reward
        : undefined;
    const [shownReward, setShownReward] = useState(currentReward);
    if (giftBoxParam && shownReward !== currentReward) {
        setShownReward(currentReward);
    }
    const reward = giftBoxParam ? currentReward : shownReward;
    const openingPending = isCurrentOpening && openGiftBox.isPending;
    // Errors are kept while the dialog closes as well, so it does not turn
    // back to "checking" as it fades.
    const liveErrorMessage = isCurrentOpening
        ? openGiftBox.error?.message
        : undefined;
    const [shownErrorMessage, setShownErrorMessage] =
        useState(liveErrorMessage);
    if (giftBoxParam && shownErrorMessage !== liveErrorMessage) {
        setShownErrorMessage(liveErrorMessage);
    }
    const errorMessage = giftBoxParam ? liveErrorMessage : shownErrorMessage;
    const liveStatusError = giftBoxStatus.isError
        ? giftBoxStatus.error.message
        : undefined;
    const [shownStatusError, setShownStatusError] = useState(liveStatusError);
    if (giftBoxParam && shownStatusError !== liveStatusError) {
        setShownStatusError(liveStatusError);
    }
    const statusError = giftBoxParam ? liveStatusError : shownStatusError;
    const statusFailed = statusError !== undefined;

    const handleClose = () => {
        onClose();
        openGiftBox.reset();
    };
    const blockName = garden?.stacks
        ?.flatMap((stack) => stack.blocks)
        .find((block) => block.id === boxParam)?.name;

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
                        {/* The box's size is kept while it loads. It wiggles
                            while it is being opened. */}
                        {!boxParam || isLoading ? (
                            <span className="size-40"></span>
                        ) : blockName ? (
                            <span
                                className={cx(
                                    'inline-flex',
                                    gameFadeInClassName,
                                    openingPending && gameWiggleClassName,
                                )}
                            >
                                <BlockImage
                                    blockName={blockName}
                                    width={160}
                                    height={160}
                                    className="rounded-lg"
                                />
                            </span>
                        ) : (
                            <span
                                className={cx(
                                    'size-20 text-[80px]',
                                    openingPending && gameWiggleClassName,
                                )}
                            >
                                🎁
                            </span>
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
                        ) : statusFailed ? (
                            <Typography level="body2" secondary role="alert">
                                {statusError}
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
                            statusFailed
                                ? () => void giftBoxStatus.refetch()
                                : handleOpenGift
                        }
                        disabled={
                            statusFailed
                                ? giftBoxStatus.isFetching
                                : !canOpenGift || openingPending
                        }
                    >
                        {statusFailed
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
