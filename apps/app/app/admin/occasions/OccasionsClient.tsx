import type { AdventCalendarTopUser } from '@gredice/storage';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';
import { TopAdventUsersCard } from '../../../components/admin/dashboard/TopAdventUsersCard';

type OccasionsClientProps = {
    topAdventUsers2025: AdventCalendarTopUser[];
    children: ReactNode;
};

export function OccasionsClient({
    topAdventUsers2025,
    children,
}: OccasionsClientProps) {
    return (
        <Stack spacing={8}>
            <Typography level="h1" semiBold>
                Prigode
            </Typography>
            <Stack spacing={4}>
                {children}
                <TopAdventUsersCard year={2025} users={topAdventUsers2025} />
            </Stack>
        </Stack>
    );
}
