'use client';

import {
    advent2026GiftBoxUnlockAt,
    isAdventGiftBoxEntityId,
} from '@gredice/js/adventGiftBoxes';
import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { GameSunflowerIcon } from '@gredice/ui/GameIcons';
import { Navigate } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerSantaMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import Confetti from 'react-confetti-boom';
import type {
    AdventReceipt,
    AdventReward,
} from '../../hooks/adventCampaignRequests';
import { useBlockData } from '../../hooks/useBlockData';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { usePrefersReducedMotion } from '../../hooks/usePrefersReducedMotion';
import {
    GameCount,
    gameMotionIndex,
    gamePopClassName,
    gameRiseInClassName,
} from '../../shared-ui/game-motion';
import {
    gameCandyClassName,
    gameChipClassName,
} from '../../shared-ui/game-pieces/GamePieces';
import { AdventOutletCouponDetails } from './AdventOutletCouponDetails';
import { AdventRewardDestination } from './AdventRewardDestination';
import { formatAdventOpening } from './adventOpeningTime';

type AdventAwardScreenProps = {
    receipt: AdventReceipt;
    index: number;
    timeZone: string;
    nextOpensAt: string | null;
    finalRewardEarned: boolean;
    simulated?: boolean;
    showDestination?: boolean;
    onContinue: () => void;
};

function AwardImage({
    reward,
}: {
    reward: Exclude<AdventReward, { kind: 'sunflowers' }>;
}) {
    const { data: plantSort } = usePlantSort(
        reward.kind === 'inventory' && reward.entityTypeName === 'plantSort'
            ? Number(reward.entityId)
            : undefined,
    );
    const { data: blocks } = useBlockData();

    if (reward.kind === 'outlet-seedling-coupon') {
        return (
            <span className="text-6xl" aria-hidden>
                🎁
            </span>
        );
    }

    if (reward.entityTypeName === 'plantSort') {
        return (
            <PlantOrSortImage
                width={120}
                height={120}
                className="rounded-lg"
                plantSort={plantSort ?? null}
            />
        );
    }

    const blockName = blocks?.find(
        (block) => block.id.toString() === reward.entityId,
    )?.information.name;
    return blockName ? (
        <BlockImage
            blockName={blockName}
            width={120}
            height={120}
            className="rounded-lg"
        />
    ) : (
        <div className="text-6xl" aria-hidden>
            🎁
        </div>
    );
}

export function AdventAwardScreen({
    receipt,
    index,
    timeZone,
    nextOpensAt,
    finalRewardEarned,
    simulated = false,
    showDestination = false,
    onContinue,
}: AdventAwardScreenProps) {
    const reducedMotion = usePrefersReducedMotion();
    const reward = receipt.rewards[index];
    if (!reward) return null;

    const total = receipt.rewards.length;
    return (
        <Stack spacing={8} className="items-center text-center p-8 relative">
            {index === 0 && !reducedMotion && (
                <div aria-hidden className="hidden motion-safe:block">
                    <Confetti mode="fall" particleCount={50} />
                </div>
            )}

            {/* The award pops out of the door; its texts follow. */}
            <div className={cx('relative z-10', gamePopClassName)}>
                {reward.kind === 'sunflowers' ? (
                    <Image
                        src={sunflowerSantaMascotArtwork}
                        alt=""
                        width={136}
                        height={136}
                        loading="eager"
                    />
                ) : (
                    <AwardImage reward={reward} />
                )}
            </div>

            <Stack
                spacing={2}
                role="status"
                className={gameRiseInClassName}
                style={gameMotionIndex(1)}
            >
                <Typography
                    level="h4"
                    className={
                        reward.kind === 'sunflowers'
                            ? cx(
                                  gameChipClassName,
                                  'inline-flex items-center gap-2 self-center py-1 pr-6 pl-2 text-4xl',
                              )
                            : 'font-extrabold'
                    }
                >
                    {reward.kind === 'sunflowers' ? (
                        <>
                            <GameSunflowerIcon
                                aria-hidden
                                className="size-11"
                            />
                            <GameCount rollIn value={String(reward.amount)} />
                            <span className="sr-only"> suncokreta</span>
                        </>
                    ) : (
                        reward.title
                    )}
                </Typography>
                {reward.kind === 'outlet-seedling-coupon' ? (
                    <AdventOutletCouponDetails
                        coupon={reward}
                        timeZone={timeZone}
                    />
                ) : (
                    <Typography level="body1" className="text-muted-foreground">
                        {simulated
                            ? 'Ogledna nagrada za provjeru kalendara.'
                            : reward.kind === 'sunflowers'
                              ? 'Suncokreti su dodani na račun.'
                              : 'Nagrada je dodana u ruksak.'}
                    </Typography>
                )}
                {reward.kind === 'inventory' &&
                    reward.entityTypeName === 'block' &&
                    isAdventGiftBoxEntityId(reward.entityId) && (
                        <Typography level="body2">
                            Postavi kutiju iz ruksaka u vrt. Možeš je otvoriti
                            od{' '}
                            {formatAdventOpening(
                                advent2026GiftBoxUnlockAt,
                                timeZone,
                            )}
                            .
                        </Typography>
                    )}
                {reward.kind === 'inventory' && reward.amount > 1 && (
                    <Typography level="body2">
                        Količina: {reward.amount}
                    </Typography>
                )}
                {total > 1 && (
                    <Typography level="body2">
                        Nagrada {index + 1} od {total}
                    </Typography>
                )}
                {index + 1 === total && nextOpensAt && (
                    <Typography level="body2">
                        Sljedeće otvaranje:{' '}
                        {formatAdventOpening(nextOpensAt, timeZone)}.
                    </Typography>
                )}
                {index + 1 === total && finalRewardEarned && (
                    <Typography level="body2">
                        {simulated
                            ? 'Otvorio si svih 24 ogledna polja i ostvario ogledni završni poklon.'
                            : 'Otvorio si svih 24 polja i ostvario pravo na fizički poklon. Poslat ćemo ti anketu za dostavu ili preuzimanje.'}
                    </Typography>
                )}
            </Stack>

            {showDestination && reward.kind !== 'outlet-seedling-coupon' && (
                <AdventRewardDestination kind={reward.kind} />
            )}

            <Button
                variant="plain"
                size="lg"
                className={gameCandyClassName(
                    cx('min-h-12 px-6', gameRiseInClassName),
                )}
                style={gameMotionIndex(2)}
                data-tone="grass"
                onClick={onContinue}
                endDecorator={<Navigate className="size-5 shrink-0" />}
            >
                {index + 1 < total ? 'Sljedeća nagrada' : 'Natrag na kalendar'}
            </Button>
        </Stack>
    );
}
