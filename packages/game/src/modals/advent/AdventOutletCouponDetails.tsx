import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { AdventReward } from '../../hooks/adventCampaignRequests';

export function AdventOutletCouponDetails({
    coupon,
    timeZone,
}: {
    coupon: Extract<AdventReward, { kind: 'outlet-seedling-coupon' }>;
    timeZone: string;
}) {
    const lastValidDay = new Intl.DateTimeFormat('hr-HR', {
        dateStyle: 'long',
        timeZone,
    }).format(new Date(Date.parse(coupon.expiresAt) - 1));

    return (
        <Stack spacing={2}>
            <Typography level="body2">
                Kupon donosi {coupon.discountPercent} % popusta na jednu Outlet
                presadnicu. Popust se primjenjuje automatski pri rezervaciji.
                Kupon vrijedi do kraja dana {lastValidDay}
            </Typography>
            <a href="/outlet" className="text-sm underline">
                Pogledaj Outlet presadnice
            </a>
        </Stack>
    );
}
