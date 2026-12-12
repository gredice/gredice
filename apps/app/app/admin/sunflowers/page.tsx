import {
    getAdminFilterOptions,
    getAdminSunflowerEvents,
} from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import {
    isValidFilterValue,
    parseSelection,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter/model';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { ListSearch } from '../../../components/admin/ListSearch';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../lib/auth/auth';
import { listValue } from '../../../lib/utils/listQuery';
import { getTimeFilterRange } from '../../../lib/utils/timeFilters';
import { KnownPages } from '../../../src/KnownPages';
import { SunflowersFilters } from './SunflowersFilters';
import { sunflowerActivity } from './sunflowerActivity';
import { sunflowerFields } from './sunflowerFields';

export const dynamic = 'force-dynamic';

export default async function SunflowersPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    await auth(['admin']);

    const params = await searchParams;
    const from = listValue(params.from) || 'last-30-days';
    const range = getTimeFilterRange(from);
    const accountId = listValue(params.accountId);
    const userId = listValue(params.userId);
    const account = parseSelection(accountId);
    const member = parseSelection(userId);
    const [accounts, users] = await Promise.all([
        getAdminFilterOptions('account', { ids: account.values }),
        getAdminFilterOptions('user', { ids: member.values }),
    ]);
    const q = listValue(params.q);
    const amount = listValue(params.amount);
    const reason = listValue(params.reason);
    // Stale saved exclusions must not silently expand the result set.
    const valid =
        isValidFilterValue(
            { ...sunflowerFields.accountId, options: accounts },
            accountId,
        ) &&
        isValidFilterValue(
            { ...sunflowerFields.userId, options: users },
            userId,
        ) &&
        isValidFilterValue(sunflowerFields.amount, amount) &&
        isValidFilterValue(sunflowerFields.reason, reason) &&
        isValidFilterValue(TIME_FILTER_OPTIONS, from);
    const events = valid
        ? await getAdminSunflowerEvents({ ...range, account, member })
        : [];
    const { parsedEvents, totalEarned, totalSpent } = sunflowerActivity(
        events,
        { q, amount, reason },
    );
    const allPeriods = new URLSearchParams({ from: 'all' });
    if (q) allPeriods.set('q', q);

    return (
        <Stack spacing={4}>
            <ListSearch placeholder="Traži po korisniku, računu ili razlogu" />
            <SunflowersFilters users={users} accounts={accounts} />
            <Row spacing={2} aria-live="polite" aria-atomic="true">
                <Chip color="primary">{parsedEvents.length}</Chip>
                <Chip color="success">+{totalEarned}</Chip>
                <Chip color="error">-{totalSpent}</Chip>
            </Row>

            <Card>
                <CardOverflow>
                    {parsedEvents.length === 0 ? (
                        <div className="p-4">
                            <NoDataPlaceholder>
                                Nema promjena suncokreta za odabrane filtre.
                            </NoDataPlaceholder>
                            {(from !== 'all' ||
                                userId ||
                                accountId ||
                                amount ||
                                reason) && (
                                <Link
                                    className="block p-3 text-center text-sm font-medium text-primary underline"
                                    href={`${KnownPages.Sunflowers}?${allPeriods}`}
                                >
                                    Očisti filtre i prikaži sva razdoblja
                                </Link>
                            )}
                        </div>
                    ) : (
                        <ul className="divide-y">
                            {parsedEvents.map((event) => {
                                const accountUsers =
                                    event.account?.accountUsers ?? [];
                                const isSpent = event.amount < 0;
                                const eventTypeLabel = isSpent
                                    ? 'Potrošeno'
                                    : 'Zarađeno';

                                return (
                                    <li
                                        key={event.id}
                                        className="px-3 py-3 transition-colors hover:bg-muted/40 sm:px-4"
                                    >
                                        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                                            <Stack
                                                spacing={2}
                                                className="min-w-0 flex-1"
                                            >
                                                <div className="flex min-w-0 flex-wrap items-center gap-2">
                                                    <Chip
                                                        color={
                                                            isSpent
                                                                ? 'error'
                                                                : 'success'
                                                        }
                                                        size="sm"
                                                        variant="soft"
                                                    >
                                                        {eventTypeLabel}
                                                    </Chip>
                                                    <Chip
                                                        color="neutral"
                                                        size="sm"
                                                        variant="outlined"
                                                    >
                                                        Iznos: {event.amount}
                                                    </Chip>
                                                    <Link
                                                        href={KnownPages.Account(
                                                            event.aggregateId,
                                                        )}
                                                        className="min-w-0 break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
                                                    >
                                                        {event.aggregateId}
                                                    </Link>
                                                </div>

                                                <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                                                    <Stack
                                                        spacing={1}
                                                        className="min-w-0"
                                                    >
                                                        <Typography
                                                            level="body3"
                                                            semiBold
                                                            className="text-muted-foreground"
                                                        >
                                                            Korisnici računa
                                                        </Typography>
                                                        {accountUsers.length ===
                                                        0 ? (
                                                            <Typography level="body2">
                                                                -
                                                            </Typography>
                                                        ) : (
                                                            <div className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                                                                {accountUsers.map(
                                                                    (
                                                                        accountUser,
                                                                    ) => {
                                                                        const user =
                                                                            accountUser.user;
                                                                        const label =
                                                                            user.displayName?.trim() ||
                                                                            user.userName ||
                                                                            user.id;
                                                                        return (
                                                                            <Link
                                                                                href={KnownPages.User(
                                                                                    user.id,
                                                                                )}
                                                                                key={`${event.id}-${user.id}`}
                                                                                className="min-w-0 break-words text-sm text-primary underline-offset-4 hover:underline [overflow-wrap:anywhere]"
                                                                            >
                                                                                {
                                                                                    label
                                                                                }
                                                                            </Link>
                                                                        );
                                                                    },
                                                                )}
                                                            </div>
                                                        )}
                                                    </Stack>

                                                    <Stack
                                                        spacing={1}
                                                        className="min-w-0"
                                                    >
                                                        <Typography
                                                            level="body3"
                                                            semiBold
                                                            className="text-muted-foreground"
                                                        >
                                                            Razlog
                                                        </Typography>
                                                        <Typography
                                                            level="body2"
                                                            className="min-w-0 whitespace-pre-wrap break-words"
                                                        >
                                                            {event.reason}
                                                        </Typography>
                                                    </Stack>
                                                </div>
                                            </Stack>

                                            <Stack
                                                spacing={1}
                                                className="min-w-0 lg:items-end lg:text-right"
                                            >
                                                <Typography
                                                    level="body3"
                                                    semiBold
                                                    className="text-muted-foreground"
                                                >
                                                    Datum kreiranja
                                                </Typography>
                                                <Typography
                                                    level="body2"
                                                    className="whitespace-nowrap"
                                                >
                                                    <LocalDateTime>
                                                        {event.createdAt}
                                                    </LocalDateTime>
                                                </Typography>
                                            </Stack>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </CardOverflow>
            </Card>
        </Stack>
    );
}
