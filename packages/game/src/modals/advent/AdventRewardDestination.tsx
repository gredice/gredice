'use client';

import { Typography } from '@gredice/ui/Typography';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { gardenOverview2DPath } from '../../gardenViewMode';
import type { AdventReward } from '../../hooks/adventCampaignRequests';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';

export function AdventRewardDestination({
    kind,
}: {
    kind: Exclude<AdventReward['kind'], 'outlet-seedling-coupon'>;
}) {
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const { data: garden, isPending } = useCurrentGarden();

    if (kind === 'inventory' && !garden) {
        return isPending ? null : (
            <Typography level="body2">
                Nagrada je spremljena u ruksaku tvog računa. Ruksak možeš
                otvoriti kad odabereš vrt.
            </Typography>
        );
    }

    return (
        <GameCandyButton
            tone={kind === 'sunflowers' ? 'sunflower' : 'grass'}
            size="md"
            onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.delete('advent');
                if (kind === 'sunflowers') {
                    next.set('pregled', 'suncokreti');
                } else {
                    next.set('ruksak', 'true');
                    next.delete('ruksak-kartica');
                }
                const destination =
                    pathname === '/' ? '/' : gardenOverview2DPath;
                router.replace(`${destination}?${next}` as Route);
            }}
        >
            {kind === 'sunflowers' ? 'Pregled suncokreta' : 'Otvori ruksak'}
        </GameCandyButton>
    );
}
