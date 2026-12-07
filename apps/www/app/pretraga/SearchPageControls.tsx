'use client';

import {
    normalizeSearchCategory,
    SearchCategoryFilters,
    type SearchCategoryValue,
} from '@gredice/ui/PublicChrome';
import { usePostHog } from '@posthog/next';
import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useRef } from 'react';
import { PageFilterInputNoSSR } from '../../components/shared/PageFilterInputNoSSR';
import { startSearchPerformance } from './searchPerformance';

export function SearchPageControls({
    query,
    selectedCategory,
    trackPerformance,
}: {
    query: string;
    selectedCategory: SearchCategoryValue;
    trackPerformance: boolean;
}) {
    const posthog = usePostHog();
    const router = useRouter();
    const pathname = usePathname();
    const params = useSearchParams();
    const previousCategory = useRef(selectedCategory);

    const navigateCategory = (nextCategory: SearchCategoryValue) => {
        if (previousCategory.current !== nextCategory) {
            posthog?.capture('public_search_category_filter_changed', {
                category: nextCategory,
                previousCategory: previousCategory.current,
                queryLength: query.trim().length,
            });
        }
        previousCategory.current = nextCategory;

        const nextParams = new URLSearchParams(params.toString());
        if (nextCategory === 'all') {
            nextParams.delete('kategorija');
        } else {
            nextParams.set('kategorija', nextCategory);
        }
        nextParams.delete('stranica');

        const nextHref = (
            nextParams.toString() ? `${pathname}?${nextParams}` : pathname
        ) as Route;
        if (trackPerformance && nextParams.toString() !== params.toString()) {
            startSearchPerformance('filter', {
                query: nextParams.get('pretraga') ?? '',
                category: nextCategory,
                page: 1,
            });
        }
        router.replace(nextHref);
    };

    return (
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
            <PageFilterInputNoSSR
                searchParamName="pretraga"
                fieldName="global-search"
                initialValue={query}
                className="w-full min-w-0 xl:w-[42rem] xl:flex-none"
                navigateOnChange
                onChangeCapture={(event) => {
                    if (
                        !trackPerformance ||
                        !(event.target instanceof HTMLInputElement)
                    ) {
                        return;
                    }
                    const value = event.target.value;
                    if (
                        value === (params.get('pretraga') ?? '') &&
                        !params.has('stranica')
                    ) {
                        return;
                    }
                    startSearchPerformance('query_change', {
                        query: value,
                        category: normalizeSearchCategory(
                            params.get('kategorija') ?? undefined,
                        ),
                        page: 1,
                    });
                }}
                onSubmitCapture={(event) => {
                    if (!trackPerformance || event.defaultPrevented) return;
                    const value = new FormData(event.currentTarget).get(
                        'pretraga',
                    );
                    if (typeof value !== 'string') return;
                    startSearchPerformance('submit', {
                        query: value,
                        category: 'all',
                        page: 1,
                    });
                }}
                placeholder="Pretraga..."
                resetSearchParamNamesOnChange={['stranica']}
            />
            <SearchCategoryFilters
                activeCategory={selectedCategory}
                onSelect={navigateCategory}
                className="min-w-0 px-0 py-0 xl:shrink-0"
                withBorder={false}
            />
        </div>
    );
}
