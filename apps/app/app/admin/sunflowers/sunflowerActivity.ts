import {
    type getAdminSunflowerEvents,
    knownEventTypes,
    normalizeDirectorySearchText,
} from '@gredice/storage';
import { isActive, matchesScalar } from '@gredice/ui/TableFilter/model';

function parseSunflowerData(data: unknown) {
    const value =
        data && typeof data === 'object' && 'amount' in data ? data.amount : 0;
    const amount = typeof value === 'string' ? Number.parseFloat(value) : value;
    const reason =
        data && typeof data === 'object' && 'reason' in data ? data.reason : '';
    return {
        amount:
            typeof amount === 'number' && Number.isFinite(amount) ? amount : 0,
        reason: typeof reason === 'string' ? reason : '',
    };
}

export function sunflowerActivity(
    events: Awaited<ReturnType<typeof getAdminSunflowerEvents>>,
    filters: { q: string; amount: string; reason: string },
) {
    const search = normalizeDirectorySearchText(filters.q);
    const parsedEvents = events.flatMap((event) => {
        const data = parseSunflowerData(event.data);
        const amount =
            event.type === knownEventTypes.accounts.spendSunflowers
                ? -Math.abs(data.amount)
                : data.amount;
        if (isActive(filters.amount) && !matchesScalar(amount, filters.amount))
            return [];
        if (
            isActive(filters.reason) &&
            !matchesScalar(data.reason, filters.reason)
        )
            return [];
        if (
            search &&
            !normalizeDirectorySearchText(
                [
                    event.aggregateId,
                    data.reason,
                    ...(event.account?.accountUsers.flatMap(({ user }) => [
                        user.id,
                        user.displayName,
                        user.userName,
                    ]) ?? []),
                ].join(' '),
            ).includes(search)
        )
            return [];
        return [{ ...event, amount, reason: data.reason || '-' }];
    });
    const totalEarned = parsedEvents.reduce(
        (sum, event) => sum + Math.max(event.amount, 0),
        0,
    );
    const totalSpent = parsedEvents.reduce(
        (sum, event) => sum + Math.max(-event.amount, 0),
        0,
    );
    return { parsedEvents, totalEarned, totalSpent };
}
