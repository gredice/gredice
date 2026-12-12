import { Card, CardOverflow } from '@gredice/ui/Card';
import { Typography } from '@gredice/ui/Typography';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { listHref } from '../../../lib/utils/listQuery';
import { AdminLinkPending } from '../navigation/AdminLinkPending';
import { formatDashboardNumber } from './dashboardFormat';

export function DashboardStatTile({
    label,
    value,
    created,
    period,
    allStatuses,
    detail,
    href,
}: {
    label: string;
    value: number | string;
    created?: number;
    period?: string;
    allStatuses?: boolean;
    detail?: ReactNode;
    href?: Route;
}) {
    const total =
        typeof value === 'number' ? formatDashboardNumber(value) : value;
    const status = allStatuses ? 'all' : '';
    const linkStyle =
        'relative flex min-h-11 flex-wrap items-center justify-between gap-x-2 rounded-sm text-sm text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
    return (
        <Card className="h-full">
            <CardOverflow className="h-full">
                <div className="flex h-full flex-col gap-1 p-3">
                    <Typography
                        level="body3"
                        className="font-medium text-muted-foreground"
                    >
                        {label}
                    </Typography>
                    {href ? (
                        <Link
                            className={linkStyle}
                            prefetch={false}
                            href={listHref(href, { from: 'all', status })}
                        >
                            <span className="sr-only">{label} · </span>
                            Ukupno{' '}
                            <strong className="text-xl tabular-nums">
                                {total}
                            </strong>
                            <AdminLinkPending />
                        </Link>
                    ) : (
                        <Typography level="h4" component="p" semiBold>
                            {total}
                        </Typography>
                    )}
                    {created !== undefined &&
                        (href && period ? (
                            <Link
                                className={`${linkStyle} border-t`}
                                prefetch={false}
                                href={listHref(href, { from: period, status })}
                            >
                                <span className="sr-only">{label} · </span>
                                Novi u razdoblju{' '}
                                <strong className="tabular-nums">
                                    {formatDashboardNumber(created)}
                                </strong>
                                <AdminLinkPending />
                            </Link>
                        ) : (
                            <span className="text-xs text-muted-foreground">
                                Novi u razdoblju ·{' '}
                                {formatDashboardNumber(created)}
                            </span>
                        ))}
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
}
