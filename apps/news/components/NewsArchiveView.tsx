'use client';

import { useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { normalizeNewsFilterValue } from '../lib/newsFilters';
import { NewsArchiveNavigation } from './NewsArchiveNavigation';
import { NewsCategoryFilter } from './NewsCategoryFilter';

type NewsArchiveViewProps = {
    categories: { name: string; count: number; content: ReactNode }[];
    children: ReactNode;
};

// Keep direct links and browser history in sync without streaming the same posts again.
export function NewsArchiveView(props: NewsArchiveViewProps) {
    const search = useSearchParams();
    return (
        <NewsArchiveContent
            {...props}
            activeCategory={search.get('category') ?? undefined}
        />
    );
}

export function NewsArchiveContent({
    activeCategory,
    categories,
    children,
}: NewsArchiveViewProps & { activeCategory?: string }) {
    const key = normalizeNewsFilterValue(activeCategory);
    const selected = categories.find(
        ({ name }) => normalizeNewsFilterValue(name) === key,
    );

    return (
        <>
            <NewsArchiveNavigation active={selected ? undefined : 'news'}>
                <NewsCategoryFilter
                    activeCategory={selected?.name}
                    categories={categories}
                />
            </NewsArchiveNavigation>
            {selected?.content ?? children}
        </>
    );
}
