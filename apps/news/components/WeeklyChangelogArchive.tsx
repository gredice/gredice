'use client';

import { useSearchParams } from 'next/navigation';
import { normalizeNewsFilterValue } from '../lib/newsFilters';
import {
    type WeeklyChangelogProps,
    WeeklyChangelogTimeline,
} from './WeeklyChangelogTimeline';

export function WeeklyChangelogArchive(props: WeeklyChangelogProps) {
    const requested = useSearchParams().get('tag')?.trim() || undefined;
    const key = normalizeNewsFilterValue(requested);
    const activeTag = requested
        ? ([...props.primaryTags, ...props.dropdownTags].find(
              (tag) => normalizeNewsFilterValue(tag) === key,
          ) ?? requested)
        : undefined;

    return <WeeklyChangelogTimeline {...props} activeTag={activeTag} />;
}
