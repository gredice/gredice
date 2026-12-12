import {
    isActive,
    isValidFilterValue,
    matchesGroup,
    matchesScalar,
    normalizeFilterText,
    parseGroup,
    parseSelection,
} from '@gredice/ui/TableFilter/model';
import {
    normalizeLegacyDate,
    readFilters,
} from '../../../../components/shared/filters/filterQuery';
import {
    getTimeFilterRange,
    inTimeFilterRange,
} from '../../../../lib/utils/timeFilters';
import { getDeliveryRequestGroupKey } from './DeliveryRequestGroups';
import type { DeliveryRequestDetails } from './DeliveryRequestListTypes';
import {
    deliveryRequestDefaults,
    deliveryRequestFields,
} from './deliveryRequestFilterOptions';

type DeliveryRow = Pick<
    DeliveryRequestDetails,
    'id' | 'operationId' | 'state' | 'mode' | 'createdAt'
> & {
    accountId?: DeliveryRequestDetails['accountId'];
    slot?: Pick<
        NonNullable<DeliveryRequestDetails['slot']>,
        'id' | 'startAt'
    > | null;
    address?: Pick<
        NonNullable<DeliveryRequestDetails['address']>,
        'city' | 'contactName'
    > | null;
    location?: Pick<
        NonNullable<DeliveryRequestDetails['location']>,
        'city' | 'name'
    > | null;
};

function city(request: DeliveryRow) {
    return request.mode === 'pickup'
        ? request.location?.city
        : request.address?.city;
}

function activeState(state: string) {
    return state !== 'fulfilled' && state !== 'cancelled';
}

type Predicate = (row: DeliveryRow) => boolean;

function condition(key: string, value: string, now: Date): Predicate {
    if (key === 'status' || key === 'mode') {
        const { excluded, values } = parseSelection(value);
        return (row) => {
            const matches = values.some((item) => {
                if (key === 'mode') return row.mode === item;
                return item === 'active'
                    ? activeState(row.state)
                    : row.state === item;
            });
            return matches !== excluded;
        };
    }
    if (key === 'city') return (row) => matchesScalar(city(row), value);
    if (key === 'slot') {
        if (value === 'missing') return (row) => !row.slot?.startAt;
        if (value === 'present') return (row) => !!row.slot?.startAt;
    }

    const range = getTimeFilterRange(value, now);
    // An unrecognized period must never expand a group action to every date.
    if (!range.fromDate && !range.toDate) return () => false;
    switch (key) {
        case 'from':
            return (row) => inTimeFilterRange(row.createdAt, range);
        case 'slot':
            return (row) => inTimeFilterRange(row.slot?.startAt, range);
        case 'legacySlot':
            return (row) =>
                inTimeFilterRange(row.slot?.startAt ?? row.createdAt, range);
        default:
            return () => false;
    }
}

export function filterDeliveryRequests<Request extends DeliveryRow>(
    requests: Request[],
    searchParams: Record<string, string | string[] | undefined>,
    now = new Date(),
) {
    const params = new URLSearchParams();
    const keys = [
        'q',
        'rules',
        'date',
        ...deliveryRequestFields.map(({ key }) => key),
    ];
    let invalid = Boolean(
        searchParams.date === 'slot' && searchParams.legacySlot,
    );
    for (const key of keys) {
        const value = searchParams[key];
        if (Array.isArray(value)) invalid = true;
        else if (value) params.set(key, value);
    }
    const normalized = normalizeLegacyDate(params);
    const values = readFilters(
        deliveryRequestFields,
        deliveryRequestDefaults,
        normalized,
    );
    const rules = normalized.get('rules');
    const group = rules ? parseGroup(rules, deliveryRequestFields) : null;
    const words = normalizeFilterText(normalized.get('q') ?? '')
        .split(/\s+/u)
        .map((word) => word.replace(/^#(?=\d)/, ''))
        .filter(Boolean);
    const filters: Predicate[] = [];
    let status: Predicate | undefined;
    let mode: Predicate | undefined;
    for (const field of deliveryRequestFields) {
        const value = values[field.key];
        if (!isActive(value)) continue;
        if (!isValidFilterValue(field, value)) {
            invalid = true;
            break;
        }
        const predicate = condition(field.key, value, now);
        if (field.key === 'status') status = predicate;
        else if (field.key === 'mode') mode = predicate;
        else filters.push(predicate);
    }

    const hiddenByGroup = new Map<string, number>();
    const legacy = isActive(values.legacySlot);
    if (invalid || (rules && !group)) {
        return {
            visible: [],
            hiddenByGroup,
            legacy,
            invalid: true,
            counts: undefined,
        };
    }

    if (group) {
        // Compute each Zagreb date range once, even in a nested rule.
        const predicates = new Map<string, Predicate>();
        filters.push((row) =>
            matchesGroup(group, (key, value) => {
                const id = `${key}:${value}`;
                let test = predicates.get(id);
                if (!test) {
                    test = condition(key, value, now);
                    predicates.set(id, test);
                }
                return test(row);
            }),
        );
    }
    if (words.length) {
        filters.push((row) => {
            const name =
                row.mode === 'pickup'
                    ? row.location?.name
                    : row.address?.contactName;
            const text = normalizeFilterText(
                [row.id, row.operationId, name, city(row)].join(' '),
            );
            return words.every((word) => text.includes(word));
        });
    }

    const counts = new Map<string, number>();
    function increment(key: string) {
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const visible = requests.filter((row) => {
        // Count each option under every other filter, including search and rules.
        if (filters.every((test) => test(row))) {
            const statusMatches = !status || status(row);
            const modeMatches = !mode || mode(row);
            if (modeMatches) {
                increment(`status:${row.state}`);
                if (activeState(row.state)) increment('status:active');
            }
            if (statusMatches && row.mode) increment(`mode:${row.mode}`);
            if (statusMatches && modeMatches) return true;
        }
        // Keep only a count of the hidden members. No hidden ID reaches review.
        const key = getDeliveryRequestGroupKey(row);
        hiddenByGroup.set(key, (hiddenByGroup.get(key) ?? 0) + 1);
        return false;
    });
    return {
        visible,
        hiddenByGroup,
        legacy,
        invalid: false,
        counts: Object.fromEntries(counts),
    };
}
