'use client';

import { Card, CardOverflow } from '@gredice/ui/Card';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { lazy, Suspense } from 'react';
import type { getAnalyticsData } from './actions';
import { DashboardChartTable } from './DashboardChartTable';
import { dashboardChartColors } from './dashboardChartColors';
import {
    formatDashboardLongDay,
    formatDashboardNumber,
    formatDashboardPercent,
} from './dashboardFormat';

const ActiveUsersChart = lazy(() => import('./ActiveUsersChart'));

export type ActiveUsers = Awaited<
    ReturnType<typeof getAnalyticsData>
>['analytics']['activeUsers'];

const series = [
    {
        key: 'daily',
        label: 'DAU',
        window: '24 h',
        colorClassName: dashboardChartColors.primary,
        stroke: 'hsl(var(--brand))',
    },
    {
        key: 'weekly',
        label: 'WAU',
        window: '7 dana',
        colorClassName: dashboardChartColors.secondary,
        stroke: 'var(--color-amber-600)',
    },
    {
        key: 'monthly',
        label: 'MAU',
        window: '30 dana',
        colorClassName: dashboardChartColors.tertiary,
        stroke: 'var(--color-sky-600)',
    },
] as const;

export function ActiveUsersCard({
    activeUsers,
    users,
}: {
    activeUsers: ActiveUsers;
    users: number;
}) {
    const { history } = activeUsers;
    const hasActivity = history.some((point) => point.monthly > 0);
    return (
        <Card className="h-full">
            <CardOverflow>
                <div className="flex flex-col gap-2 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <Typography level="h3" semiBold className="text-sm">
                            Aktivni korisnici
                        </Typography>
                        <Typography
                            level="body3"
                            className="text-muted-foreground"
                        >
                            Trenutačno · udio od {formatDashboardNumber(users)}{' '}
                            korisnika
                        </Typography>
                    </div>
                    <ul className="grid grid-cols-3 gap-2">
                        {series.map((row) => {
                            const value = activeUsers[row.key];
                            const ratio =
                                users > 0 ? Math.min(value / users, 1) : 0;
                            return (
                                <li
                                    key={row.key}
                                    className="flex flex-wrap items-center gap-x-2"
                                >
                                    <span className="inline-flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
                                        <span
                                            aria-hidden
                                            className={cx(
                                                'size-2.5 rounded-xs',
                                                row.colorClassName,
                                            )}
                                        />
                                        <span className="font-medium text-foreground">
                                            {row.label}
                                        </span>
                                        <span>· {row.window}</span>
                                    </span>
                                    <span className="flex items-baseline gap-1 tabular-nums">
                                        <span className="text-lg font-semibold">
                                            {formatDashboardNumber(value)}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {formatDashboardPercent(ratio)}
                                        </span>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>
                    {hasActivity ? (
                        <div className="min-w-0">
                            <Suspense
                                fallback={
                                    <div className="h-32 rounded bg-muted motion-safe:animate-pulse" />
                                }
                            >
                                <ActiveUsersChart
                                    history={history}
                                    series={series}
                                />
                            </Suspense>
                            <DashboardChartTable
                                title="Aktivni korisnici po danu"
                                series={series}
                                columns={history.map((point) => ({
                                    key: point.date,
                                    description: formatDashboardLongDay(
                                        point.date,
                                        true,
                                    ),
                                    values: point,
                                }))}
                                formatValue={formatDashboardNumber}
                            />
                        </div>
                    ) : (
                        <p className="flex h-32 items-center justify-center text-center text-xs text-muted-foreground">
                            {history.length
                                ? 'Nema aktivnih korisnika u odabranom periodu.'
                                : 'Nema podataka za odabrani period.'}
                        </p>
                    )}
                </div>
            </CardOverflow>
        </Card>
    );
}
