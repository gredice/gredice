'use client';

import { Button } from '@gredice/ui/Button';
import { LoaderSpinner } from '@gredice/ui/icons';
import { Typography } from '@gredice/ui/Typography';
import { useInfiniteQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultOperationsListSort } from '../../app/admin/operations/operationsListConfig';
import {
    groupOperationsByDay,
    isOperationsListGroupedSortKey,
    operationsListDayBubbles,
    operationsListDayCounts,
    operationsListDayKey,
} from '../../app/admin/operations/operationsListGrouping';
import {
    createOperationsListQueryKey,
    createOperationsListSearchParams,
    operationsListFilters,
} from '../../app/admin/operations/operationsListQuery';
import type {
    OperationsListPage,
    OperationsListRecordType,
    OperationsListSort,
} from '../../app/admin/operations/operationsListTypes';
import { KnownPages } from '../../src/KnownPages';
import { NoDataPlaceholder } from '../shared/placeholders/NoDataPlaceholder';
import { OperationListItem } from './OperationListItem';
import { OperationsDayGroup } from './OperationsDayGroup';
import { OperationsListToolbar } from './OperationsListToolbar';

async function fetchOperationsPage({
    direction,
    fromFilter,
    limit,
    cursor,
    operationEntityIds,
    recordType,
    sortKey,
}: {
    direction: OperationsListSort['direction'];
    fromFilter: string;
    limit: number;
    cursor?: string;
    operationEntityIds: number[];
    recordType: OperationsListRecordType;
    sortKey: OperationsListSort['key'];
}) {
    const searchParams = createOperationsListSearchParams({
        direction,
        fromFilter,
        limit,
        cursor,
        operationEntityIds,
        recordType,
        sortKey,
    });
    const response = await fetch(
        `/api/admin/operations?${searchParams.toString()}`,
        { cache: 'no-store' },
    );

    if (!response.ok) {
        throw new Error('Failed to load operations.');
    }

    const page: OperationsListPage = await response.json();
    return page;
}

export function OperationsList({
    fromFilter,
    initialPage,
    operationEntityIds,
    recordType,
}: {
    fromFilter: string;
    initialPage: OperationsListPage;
    operationEntityIds: number[];
    recordType: OperationsListRecordType;
}) {
    const searchParams = useSearchParams();
    const list = operationsListFilters(Object.fromEntries(searchParams));
    const sentinelRef = useRef<HTMLDivElement | null>(null);
    const [sort, setSort] = useState<OperationsListSort>(
        defaultOperationsListSort,
    );
    const [dayExpansionOverrides, setDayExpansionOverrides] = useState<
        Map<string, boolean>
    >(() => new Map());
    // The farm day is resolved after mount so server and client markup stay identical.
    const [todayKey, setTodayKey] = useState<string | null>(null);
    const shouldUseInitialPage =
        sort.key === defaultOperationsListSort.key &&
        sort.direction === defaultOperationsListSort.direction;
    const operationsQuery = useInfiniteQuery({
        queryKey: createOperationsListQueryKey({
            fromFilter,
            operationEntityIds,
            recordType,
            sort,
        }),
        queryFn: ({ pageParam }) =>
            fetchOperationsPage({
                direction: sort.direction,
                fromFilter,
                limit: initialPage.pageSize,
                cursor: pageParam ?? undefined,
                operationEntityIds,
                recordType,
                sortKey: sort.key,
            }),
        initialData: shouldUseInitialPage
            ? {
                  pages: [initialPage],
                  pageParams: [null],
              }
            : undefined,
        initialPageParam: null as string | null,
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
        staleTime: 5000,
    });
    const pages = operationsQuery.data?.pages ?? [];
    const operations = useMemo(
        () => pages.flatMap((page) => page.items),
        [pages],
    );
    const totalCount = pages[0]?.totalCount ?? initialPage.totalCount;
    const isGrouped = isOperationsListGroupedSortKey(sort.key);
    const dayGroups = useMemo(
        () => (isGrouped ? groupOperationsByDay(operations, sort.key) : []),
        [isGrouped, operations, sort.key],
    );

    // Days without an explicit choice start open only for today.
    function isDayExpanded(dayKey: string) {
        const override = dayExpansionOverrides.get(dayKey);

        if (override !== undefined) {
            return override;
        }

        return dayKey === todayKey;
    }

    function toggleDay(dayKey: string) {
        const nextExpanded = !isDayExpanded(dayKey);

        setDayExpansionOverrides((previous) =>
            new Map(previous).set(dayKey, nextExpanded),
        );
    }

    useEffect(() => {
        function refreshTodayKey() {
            setTodayKey(operationsListDayKey(new Date()));
        }

        refreshTodayKey();
        const interval = window.setInterval(refreshTodayKey, 60_000);

        return () => window.clearInterval(interval);
    }, []);

    useEffect(() => {
        const sentinel = sentinelRef.current;

        if (
            !sentinel ||
            !operationsQuery.hasNextPage ||
            operationsQuery.isFetchingNextPage
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    void operationsQuery.fetchNextPage();
                }
            },
            { rootMargin: '360px 0px' },
        );

        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [
        operationsQuery.fetchNextPage,
        operationsQuery.hasNextPage,
        operationsQuery.isFetchingNextPage,
    ]);

    return (
        <div className="min-w-0">
            <OperationsListToolbar
                isRefreshing={
                    operationsQuery.isFetching &&
                    !operationsQuery.isFetchingNextPage
                }
                onSortChange={setSort}
                sort={sort}
                totalCount={totalCount}
            />

            {operationsQuery.isPending ? (
                <div className="flex items-center justify-center gap-2 p-8 text-muted-foreground">
                    <LoaderSpinner className="size-4 animate-spin" />
                    <Typography level="body2">Učitavanje zapisa</Typography>
                </div>
            ) : operationsQuery.isError ? (
                <div className="p-4">
                    <NoDataPlaceholder>
                        Nije moguće učitati zapise.
                    </NoDataPlaceholder>
                    <Button
                        type="button"
                        className="mx-auto mt-2 flex"
                        variant="outlined"
                        disabled={operationsQuery.isFetching}
                        onClick={() => operationsQuery.refetch()}
                    >
                        Pokušaj ponovno
                    </Button>
                </div>
            ) : operations.length === 0 ? (
                <div className="p-4">
                    <NoDataPlaceholder>
                        Nema zapisa za odabrane filtre.
                    </NoDataPlaceholder>
                    {(fromFilter !== 'all' ||
                        recordType !== 'all' ||
                        operationEntityIds.length > 0) && (
                        <Link
                            className="block p-3 text-center text-sm font-medium text-primary underline"
                            href={`${KnownPages.Operations}?from=all`}
                        >
                            Prikaži sve zapise
                        </Link>
                    )}
                </div>
            ) : (
                <ul className="divide-y">
                    {isGrouped
                        ? dayGroups.map((group) => (
                              <OperationsDayGroup
                                  key={group.dayKey}
                                  bubbles={operationsListDayBubbles(
                                      group.operations,
                                  )}
                                  counts={operationsListDayCounts(
                                      group.operations,
                                  )}
                                  dayKey={group.dayKey}
                                  isExpanded={isDayExpanded(group.dayKey)}
                                  onToggle={toggleDay}
                              >
                                  {group.operations.map((operation) => (
                                      <OperationListItem
                                          list={list}
                                          key={operation.rowId}
                                          operation={operation}
                                      />
                                  ))}
                              </OperationsDayGroup>
                          ))
                        : operations.map((operation) => (
                              <OperationListItem
                                  list={list}
                                  key={operation.rowId}
                                  operation={operation}
                              />
                          ))}
                </ul>
            )}

            <div ref={sentinelRef} className="h-px" aria-hidden />

            {operationsQuery.hasNextPage ? (
                <div className="border-t p-3">
                    <Button
                        type="button"
                        variant="outlined"
                        color="neutral"
                        fullWidth
                        loading={operationsQuery.isFetchingNextPage}
                        onClick={() => {
                            void operationsQuery.fetchNextPage();
                        }}
                    >
                        Učitaj još
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
