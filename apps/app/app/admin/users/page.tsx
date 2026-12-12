import { getUsers } from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../lib/auth/auth';
import { listHref } from '../../../lib/utils/listQuery';
import { memberQuery, recordSearch } from '../../../lib/utils/recordSearch';
import {
    getTimeFilterRange,
    inTimeFilterRange,
} from '../../../lib/utils/timeFilters';
import { KnownPages } from '../../../src/KnownPages';
import { MemberListTools } from './MemberListTools';
import { getUserRoleMeta } from './userRoles';

export const dynamic = 'force-dynamic';

export default async function UsersPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    await auth(['admin']);
    const query = memberQuery(await searchParams);
    const range = getTimeFilterRange(query.from || 'last-30-days');
    const search = recordSearch(query.q, query.role);
    const matches = (await getUsers()).filter(search.matchesUser);
    const filteredUsers = matches.filter((user) =>
        inTimeFilterRange(user.createdAt, range),
    );

    return (
        <Stack spacing={4}>
            <MemberListTools
                query={query}
                visible={filteredUsers.length}
                matches={matches.length}
            />
            <Card>
                <CardOverflow>
                    <div className="min-w-0">
                        {filteredUsers.length === 0 ? (
                            <div className="p-4">
                                <NoDataPlaceholder>
                                    Nema korisnika
                                </NoDataPlaceholder>
                            </div>
                        ) : (
                            <ul className="divide-y">
                                {filteredUsers.map((user) => {
                                    const role = getUserRoleMeta(user.role);

                                    return (
                                        <li
                                            key={user.id}
                                            className="px-3 py-3 transition-colors hover:bg-muted/40 sm:px-4"
                                        >
                                            <div className="flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span
                                                        title={role.label}
                                                        role="img"
                                                        aria-label={role.label}
                                                        className="shrink-0 text-muted-foreground"
                                                    >
                                                        {role.icon}
                                                    </span>
                                                    <Link
                                                        prefetch={false}
                                                        href={listHref(
                                                            KnownPages.User(
                                                                user.id,
                                                            ),
                                                            query,
                                                        )}
                                                        className="flex min-h-11 min-w-0 flex-col justify-center break-all text-sm font-medium text-primary underline-offset-4 hover:underline"
                                                    >
                                                        <span>
                                                            {user.displayName ||
                                                                user.userName}
                                                        </span>
                                                        <span className="text-xs font-normal text-muted-foreground">
                                                            {user.displayName &&
                                                            user.displayName !==
                                                                user.userName
                                                                ? `${user.userName} · `
                                                                : ''}
                                                            {role.label} ·{' '}
                                                            {user.id}
                                                        </span>
                                                    </Link>
                                                </div>
                                                <Typography
                                                    component="span"
                                                    level="body3"
                                                    className="pl-7 text-muted-foreground sm:pl-0 sm:text-right"
                                                >
                                                    Kreiran:{' '}
                                                    <span className="whitespace-nowrap">
                                                        <LocalDateTime
                                                            time={false}
                                                        >
                                                            {user.createdAt}
                                                        </LocalDateTime>
                                                    </span>
                                                </Typography>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>
                </CardOverflow>
            </Card>
        </Stack>
    );
}
