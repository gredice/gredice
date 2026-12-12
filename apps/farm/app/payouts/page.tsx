import {
    type FarmerEarning,
    getFarmerBalance,
    getFarmPayoutRequests,
    getFarmsForUser,
} from '@gredice/storage';
import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import { Chip } from '@gredice/ui/Chip';
import { Down, Wallet } from '@gredice/ui/icons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import LoginDialog from '../../components/auth/LoginDialog';
import { FarmPage } from '../../components/FarmPage';
import { FarmPageHeader } from '../../components/FarmPageHeader';
import { HomeButton } from '../../components/HomeButton';
import { auth } from '../../lib/auth/auth';
import { requestPayoutAction } from '../(actions)/payoutActions';
import { FarmPayoutFarmSelect } from './FarmPayoutFarmSelect';
import { formatPayout } from './formatPayout';
import { PayoutRequestForm } from './PayoutRequestForm';

export const dynamic = 'force-dynamic';

type PayoutsPageProps = {
    searchParams: Promise<{ farmId?: string }>;
};

function parseFarmId(value: string | undefined) {
    if (!value) {
        return undefined;
    }

    const farmId = Number.parseInt(value, 10);
    return Number.isFinite(farmId) ? farmId : undefined;
}

const payoutStatusLabel: Record<
    string,
    {
        label: string;
        color: 'neutral' | 'warning' | 'info' | 'success' | 'error';
    }
> = {
    pending: { label: 'Čeka odobrenje', color: 'info' },
    approved: { label: 'Odobreno', color: 'info' },
    paid: { label: 'Isplaćeno', color: 'success' },
    rejected: { label: 'Odbijeno', color: 'error' },
};

const earningTypeLabel: Record<string, string> = {
    sowing: 'Sijanje (direktno)',
    sowingGreenhouse: 'Sijanje (staklenički rasad)',
};

function getEarningLabel(earning: FarmerEarning) {
    return (
        earningTypeLabel[earning.entityTypeName] ??
        earning.entityLabel ??
        earning.entityTypeName
    );
}

function getEarningKey(earning: FarmerEarning) {
    return [
        earning.entityTypeName,
        earning.entityId ?? 'none',
        earning.entityLabel ?? '',
        earning.durationMinutes,
        earning.pricePerUnit,
        earning.currency,
    ].join(':');
}

function formatDuration(minutes: number) {
    const roundedMinutes = Math.ceil(Math.max(0, minutes));
    const hours = Math.floor(roundedMinutes / 60);
    const remainingMinutes = roundedMinutes % 60;

    if (hours > 0 && remainingMinutes > 0) {
        return `${hours} h ${remainingMinutes} min`;
    }

    if (hours > 0) {
        return `${hours} h`;
    }

    return `${remainingMinutes} min`;
}

function mergeEarnings(earnings: FarmerEarning[]) {
    const merged = new Map<string, FarmerEarning>();

    for (const earning of earnings) {
        const key = getEarningKey(earning);
        const existing = merged.get(key);
        if (existing) {
            existing.operationCount += earning.operationCount;
            existing.totalDurationMinutes += earning.totalDurationMinutes;
            existing.totalEarned += earning.totalEarned;
            continue;
        }

        merged.set(key, { ...earning });
    }

    return Array.from(merged.values()).sort((left, right) =>
        getEarningLabel(left).localeCompare(getEarningLabel(right), 'hr', {
            numeric: true,
        }),
    );
}

async function PayoutsContent({ selectedFarmId }: { selectedFarmId?: number }) {
    const { userId } = await auth(['farmer', 'admin']);

    const farms = await getFarmsForUser(userId);
    const selectedFarm =
        farms.find((farm) => farm.id === selectedFarmId) ?? farms[0];

    if (!selectedFarm) {
        return (
            <FarmPage>
                <FarmPageHeader
                    title="Isplate"
                    back={
                        <HomeButton
                            className="-ml-2"
                            href="/more"
                            title="Povratak na Više"
                        />
                    }
                />
                <p className="farm-empty">Nema dodijeljenih farmi.</p>
            </FarmPage>
        );
    }

    const [balance, allPayouts] = await Promise.all([
        getFarmerBalance(userId, selectedFarm.id),
        getFarmPayoutRequests(selectedFarm.id),
    ]);

    const totalEarned = balance.totalEarned;
    const totalOperationEarned = balance.totalOperationEarned;
    const totalAdjustment = balance.totalAdjustment;
    const totalPaid = balance.totalPaid;
    const totalPending = balance.totalPending;
    const availableBalance = balance.availableBalance;
    const currency = balance.currency;

    const earningsByType = mergeEarnings(balance.earningsByType);
    const totalOperationCount = earningsByType.reduce(
        (total, earning) => total + earning.operationCount,
        0,
    );
    const totalDurationMinutes = earningsByType.reduce(
        (total, earning) => total + earning.totalDurationMinutes,
        0,
    );
    const minuteWage =
        totalDurationMinutes > 0
            ? totalOperationEarned / totalDurationMinutes
            : null;
    const hourlyWage = minuteWage === null ? null : minuteWage * 60;

    const amount = (value: number) => formatPayout(value, currency);
    // Earnings are already restricted to the current payout period.
    // Previously paid requests must not be subtracted again.
    const lines = [
        ['Zarađeno za radnje', amount(totalOperationEarned)],
        ['Korekcije', amount(totalAdjustment)],
        ['Zahtjevi u obradi', amount(totalPending ? -totalPending : 0)],
        ['Raspoloživo', amount(availableBalance)],
    ];

    return (
        <FarmPage>
            <FarmPageHeader
                title="Isplate"
                back={
                    <HomeButton
                        className="-ml-2"
                        href="/more"
                        title="Povratak na Više"
                    />
                }
                subtitle={farms.length === 1 ? selectedFarm.name : undefined}
                actions={
                    farms.length > 1 ? (
                        <FarmPayoutFarmSelect
                            farms={farms.map(({ id, name }) => ({ id, name }))}
                            selectedFarmId={selectedFarm.id}
                        />
                    ) : undefined
                }
            />
            <div className="grid gap-5 min-[960px]:grid-cols-2">
                <div className="min-w-0 space-y-4">
                    <PayoutRequestForm
                        key={selectedFarm.id}
                        farmId={selectedFarm.id}
                        farmName={selectedFarm.name}
                        availableBalance={availableBalance}
                        totalPending={totalPending}
                        currency={currency}
                        requestAction={requestPayoutAction}
                    />
                    <h2 className="farm-section-title">Tekući obračun</h2>
                    <dl className="farm-list text-sm">
                        {lines.map(([label, value]) => (
                            <div
                                key={label}
                                className="flex flex-wrap items-center justify-between gap-2 p-3.5 last:bg-muted/40 last:font-semibold"
                            >
                                <dt className="text-muted-foreground">
                                    {label}
                                </dt>
                                <dd className="font-semibold tabular-nums">
                                    {value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <details className="farm-panel group text-sm">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 p-4 font-semibold [&::-webkit-details-marker]:hidden">
                            Radnje, sati i zarada
                            <Down
                                aria-hidden
                                className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                            />
                        </summary>
                        <dl className="divide-y border-t">
                            {earningsByType.map((item) => (
                                <div
                                    key={getEarningKey(item)}
                                    className="flex flex-wrap items-start justify-between gap-2 px-4 py-3"
                                >
                                    <dt className="min-w-0 [overflow-wrap:anywhere]">
                                        {getEarningLabel(item)}
                                        <small className="mt-1 block text-xs text-muted-foreground">
                                            {item.operationCount} ×{' '}
                                            {amount(item.pricePerUnit)} ·{' '}
                                            {formatDuration(
                                                item.totalDurationMinutes,
                                            )}
                                        </small>
                                    </dt>
                                    <dd className="font-semibold tabular-nums">
                                        {amount(item.totalEarned)}
                                    </dd>
                                </div>
                            ))}
                            {balance.adjustmentCount > 0 && (
                                <div className="flex flex-wrap justify-between gap-2 p-4">
                                    <dt>
                                        Korekcije ({balance.adjustmentCount})
                                    </dt>
                                    <dd>{amount(totalAdjustment)}</dd>
                                </div>
                            )}
                            <div className="flex flex-wrap justify-between gap-2 p-4 font-semibold">
                                <dt>
                                    Radnje ({totalOperationCount}) ·{' '}
                                    {formatDuration(totalDurationMinutes)}
                                </dt>
                                <dd>{amount(totalEarned)}</dd>
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 p-4">
                                <dt>Prosjek po satu</dt>
                                <dd>
                                    {hourlyWage === null
                                        ? '—'
                                        : amount(hourlyWage)}
                                </dd>
                            </div>
                            <div className="flex flex-wrap justify-between gap-2 p-4">
                                <dt>Prosjek po minuti</dt>
                                <dd>
                                    {minuteWage === null
                                        ? '—'
                                        : amount(minuteWage)}
                                </dd>
                            </div>
                        </dl>
                    </details>
                </div>
                <section className="min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                        <h2 className="farm-section-title">Povijest isplata</h2>
                        <span className="text-sm text-muted-foreground">
                            Ukupno isplaćeno · {amount(totalPaid)}
                        </span>
                    </div>
                    {allPayouts.length === 0 ? (
                        <p className="farm-empty">
                            Još nema zahtjeva za isplatu.
                        </p>
                    ) : (
                        <ul className="farm-list">
                            {allPayouts.map((payout) => {
                                const status = payoutStatusLabel[payout.status];
                                return (
                                    <li
                                        id={`isplata-${payout.id}`}
                                        key={payout.id}
                                        tabIndex={-1}
                                        className="scroll-mt-24 space-y-2 p-3.5 text-sm target:bg-muted/60"
                                    >
                                        <div className="flex flex-wrap items-center gap-3">
                                            <span className="hidden size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-primary min-[360px]:flex">
                                                <Wallet className="size-5" />
                                            </span>
                                            <div className="flex-1">
                                                <p className="font-semibold tabular-nums">
                                                    {formatPayout(
                                                        Number(
                                                            payout.requestedAmount,
                                                        ),
                                                        payout.currency,
                                                    )}
                                                </p>
                                                <div className="text-xs text-muted-foreground">
                                                    <LocalDateTime time={false}>
                                                        {payout.paidAt ??
                                                            payout.rejectedAt ??
                                                            payout.createdAt}
                                                    </LocalDateTime>
                                                </div>
                                            </div>
                                            <Chip
                                                color={
                                                    status?.color ?? 'neutral'
                                                }
                                                size="sm"
                                                variant="soft"
                                            >
                                                {status?.label ?? payout.status}
                                            </Chip>
                                        </div>
                                        {payout.rejectionReason && (
                                            <p className="text-sm [overflow-wrap:anywhere]">
                                                Razlog odbijanja ·{' '}
                                                {payout.rejectionReason}
                                            </p>
                                        )}
                                        {payout.bankReference && (
                                            <p className="font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]">
                                                Referenca ·{' '}
                                                {payout.bankReference}
                                            </p>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </section>
            </div>
        </FarmPage>
    );
}

export default async function PayoutsPage({ searchParams }: PayoutsPageProps) {
    const { farmId } = await searchParams;
    const selectedFarmId = parseFarmId(farmId);
    const authFarmer = auth.bind(null, ['farmer', 'admin']);

    return (
        <>
            <AuthProtectedSection auth={authFarmer}>
                <PayoutsContent selectedFarmId={selectedFarmId} />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </>
    );
}
