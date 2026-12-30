import { Container } from '@gredice/ui/Container';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NewsArchiveHero } from '../../components/NewsArchiveHero';
import { WeeklyChangelogArchive } from '../../components/WeeklyChangelogArchive';
import { WeeklyChangelogTimeline } from '../../components/WeeklyChangelogTimeline';
import {
    getDailyChangelogEntries,
    getPrimaryNewsTags,
    uniqueNewsValues,
} from '../../lib/news';
import { changelogArchiveMetadata } from '../../lib/newsArchiveMetadata';
import { buildChangelogWeeks } from '../../lib/weeklyChangelog';

export const revalidate = 86_400;
export const metadata: Metadata = changelogArchiveMetadata;

export default async function WhatsNewPage() {
    const entries = await getDailyChangelogEntries();
    const tags = uniqueNewsValues(entries, (item) => item.tags);
    const primaryTags = getPrimaryNewsTags(entries);
    const primaryTagKeys = new Set(
        primaryTags.map((value) => value.toLocaleLowerCase('hr-HR')),
    );
    const dropdownTags = tags.filter(
        (value) => !primaryTagKeys.has(value.toLocaleLowerCase('hr-HR')),
    );
    const weeks = buildChangelogWeeks(entries);

    const archive = { dropdownTags, primaryTags, weeks };

    return (
        <Container className="grid grid-cols-1 gap-5 pb-12 sm:gap-9">
            <NewsArchiveHero weekly />
            <Suspense fallback={<WeeklyChangelogTimeline {...archive} />}>
                <WeeklyChangelogArchive {...archive} />
            </Suspense>
        </Container>
    );
}
