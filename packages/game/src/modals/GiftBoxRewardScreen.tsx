'use client';

import { Button } from '@gredice/ui/Button';
import { OperationImage } from '@gredice/ui/OperationImage';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Confetti from 'react-confetti-boom';
import { useOperations } from '../hooks/useOperations';
import { usePlantSort } from '../hooks/usePlantSorts';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
    gameMotionIndex,
    gamePopClassName,
    gameRiseInClassName,
} from '../shared-ui/game-motion';
import {
    gameCandyClassName,
    gameSocketClassName,
} from '../shared-ui/game-pieces/GamePieces';

type GiftBoxReward = {
    kind: 'plant' | 'operation';
    entityTypeName: 'plantSort' | 'operation';
    entityId: string;
    title: string;
};

type GiftBoxRewardScreenProps = {
    reward: GiftBoxReward;
    onClose: () => void;
};

export function GiftBoxRewardScreen({
    reward,
    onClose,
}: GiftBoxRewardScreenProps) {
    const rewardTitle =
        reward.title ||
        (reward.kind === 'plant' ? 'Nova biljka' : 'Nova radnja');
    const operationId =
        reward.entityTypeName === 'operation'
            ? Number(reward.entityId)
            : undefined;
    const plantSortId =
        reward.entityTypeName === 'plantSort'
            ? Number(reward.entityId)
            : undefined;
    const { data: plantSort } = usePlantSort(plantSortId);
    const { data: operations } = useOperations();
    const operation = operations?.find((item) => item.id === operationId);
    const reducedMotion = usePrefersReducedMotion();

    return (
        <Stack spacing={8} className="items-center text-center p-8 relative">
            {/* No burst under reduced motion (GAME_UI.md "Motion"). */}
            {!reducedMotion && (
                <div
                    aria-hidden
                    className="pointer-events-none absolute inset-0 hidden motion-safe:block"
                >
                    <Confetti mode="fall" particleCount={60} />
                </div>
            )}

            {/* The reward pops out of the box; its texts follow. */}
            <div
                className={cx(
                    gameSocketClassName,
                    'relative z-10 size-40',
                    gamePopClassName,
                )}
            >
                {reward.kind === 'plant' ? (
                    <PlantOrSortImage
                        width={120}
                        height={120}
                        className="rounded-lg"
                        plantSort={plantSort ?? null}
                    />
                ) : operation ? (
                    <OperationImage operation={operation} size={120} />
                ) : (
                    <div className="text-6xl">🧑‍🌾</div>
                )}
            </div>

            <Stack spacing={2}>
                <Typography
                    level="h4"
                    className={cx('font-extrabold', gameRiseInClassName)}
                    style={gameMotionIndex(1)}
                >
                    {rewardTitle}
                </Typography>
                <Typography
                    level="body1"
                    className={cx('text-muted-foreground', gameRiseInClassName)}
                    style={gameMotionIndex(2)}
                >
                    Poklon je dodan u tvoj ruksak.
                </Typography>
            </Stack>

            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName(
                    cx('min-h-12 px-6', gameRiseInClassName),
                )}
                style={gameMotionIndex(3)}
                data-tone="grass"
                onClick={onClose}
            >
                U redu
            </Button>
        </Stack>
    );
}
