import { Card, CardOverflow } from '@gredice/ui/Card';
import { Typography } from '@gredice/ui/Typography';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AdminLinkPending } from '../navigation/AdminLinkPending';
import { DashboardChange } from './DashboardChange';
import { formatDashboardNumber } from './dashboardFormat';

export function DashboardStatTile({
    label,
    value,
    previousValue,
    detail,
    href,
}: {
    label: string;
    value: number | string;
    /** Count at the start of the selected period, used for the change line. */
    previousValue?: number;
    detail?: ReactNode;
    href?: Route;
}) {
    const tile = (
        <Card
            className={
                href
                    ? 'h-full transition-colors hover:bg-accent hover:text-accent-foreground'
                    : 'h-full'
            }
        >
            <CardOverflow className="h-full">
                <div className="flex h-full flex-col gap-1 p-3">
                    <Typography level="body3" className="text-muted-foreground">
                        {label}
                    </Typography>
                    <Typography level="h4" component="p" semiBold>
                        {typeof value === 'number'
                            ? formatDashboardNumber(value)
                            : value}
                    </Typography>
                    {typeof value === 'number' &&
                    typeof previousValue === 'number' ? (
                        <DashboardChange
                            current={value}
                            previous={previousValue}
                        />
                    ) : null}
                    {detail ? (
                        <Typography
                            level="body3"
                            className="text-muted-foreground"
                        >
                            {detail}
                        </Typography>
                    ) : null}
                </div>
            </CardOverflow>
        </Card>
    );

    return href ? (
        <Link
            href={href}
            prefetch={false}
            className="relative block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
            {tile}
            <AdminLinkPending />
        </Link>
    ) : (
        tile
    );
}
