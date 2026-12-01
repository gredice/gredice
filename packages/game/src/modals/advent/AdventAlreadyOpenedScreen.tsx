'use client';

import { BlockImage } from '@gredice/ui/BlockImage';
import { Button } from '@gredice/ui/Button';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Stack } from '@gredice/ui/Stack';
import { sunflowerMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import { Typography } from '@gredice/ui/Typography';
import Image from 'next/image';
import type {
    AdventReceipt,
    AdventReward,
} from '../../hooks/adventCampaignRequests';
import { useBlockData } from '../../hooks/useBlockData';
import { usePlantSort } from '../../hooks/usePlantSorts';
import { AdventOutletCouponDetails } from './AdventOutletCouponDetails';

type AdventAlreadyOpenedScreenProps = {
    receipt: AdventReceipt;
    timeZone: string;
    simulated?: boolean;
    onClose: () => void;
};

function SmallAwardImage({
    reward,
}: {
    reward: Exclude<
        AdventReward,
        { kind: 'outlet-seedling-coupon' | 'sunflowers' }
    >;
}) {
    const { data: plantSort } = usePlantSort(
        reward.kind === 'inventory' && reward.entityTypeName === 'plantSort'
            ? Number(reward.entityId)
            : undefined,
    );
    const { data: blocks } = useBlockData();

    if (reward.entityTypeName === 'plantSort') {
        return (
            <PlantOrSortImage
                width={40}
                height={40}
                className="rounded-md"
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
            width={40}
            height={40}
            className="rounded-lg"
        />
    ) : (
        <span className="text-3xl" aria-hidden>
            🎁
        </span>
    );
}

export function AdventAlreadyOpenedScreen({
    receipt,
    timeZone,
    simulated = false,
    onClose,
}: AdventAlreadyOpenedScreenProps) {
    return (
        <Stack spacing={8} className="items-center text-center p-8">
            <div className="text-6xl" aria-hidden>
                ✅
            </div>

            <Stack spacing={4}>
                <Typography level="h4" className="font-bold">
                    Dan {receipt.day}
                </Typography>
                <Typography level="body2">
                    {simulated
                        ? 'Ogledne nagrade za ovaj dan.'
                        : 'Nagrade za ovaj dan su spremljene.'}
                </Typography>
            </Stack>

            <ul className="flex flex-wrap justify-center gap-3">
                {receipt.rewards.map((reward) =>
                    reward.kind === 'outlet-seedling-coupon' ? (
                        <li
                            key={reward.kind}
                            className="bg-muted rounded-lg p-3"
                        >
                            <Typography level="body2" semiBold>
                                {reward.title}
                            </Typography>
                            <AdventOutletCouponDetails
                                coupon={reward}
                                timeZone={timeZone}
                            />
                        </li>
                    ) : (
                        <li
                            key={
                                reward.kind === 'sunflowers'
                                    ? 'sunflowers'
                                    : `${reward.entityTypeName}-${reward.entityId}`
                            }
                            className="bg-muted rounded-lg p-3 flex items-center justify-center gap-2"
                        >
                            {reward.kind === 'sunflowers' ? (
                                <Image
                                    src={sunflowerMascotArtwork}
                                    alt=""
                                    width={40}
                                    height={40}
                                />
                            ) : (
                                <SmallAwardImage reward={reward} />
                            )}
                            <span>
                                {reward.kind === 'sunflowers'
                                    ? `${reward.amount} suncokreta${simulated ? '' : ' na računu'}`
                                    : `${reward.title} × ${reward.amount} u ruksaku`}
                            </span>
                        </li>
                    ),
                )}
            </ul>

            <Button
                variant="solid"
                size="lg"
                className="bg-[#8B0000] hover:bg-[#6B0000] text-white"
                onClick={onClose}
            >
                Natrag na kalendar
            </Button>
        </Stack>
    );
}
