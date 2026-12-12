import { getAdminFeedbackPage } from '@gredice/storage';
import { Card, CardOverflow } from '@gredice/ui/Card';
import { Chip } from '@gredice/ui/Chip';
import { Stack } from '@gredice/ui/Stack';
import Link from 'next/link';
import { ListPager } from '../../../components/admin/ListPager';
import { TableFilter } from '../../../components/shared/filters';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../lib/auth/auth';
import {
    type ListSearchParams,
    listPage,
    listValue,
} from '../../../lib/utils/listQuery';
import { KnownPages } from '../../../src/KnownPages';

import { FeedbackRow } from './FeedbackRow';
import { feedbackScoreLabel } from './feedbackScoreLabel';

export const dynamic = 'force-dynamic';

export default async function FeedbackPage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);
    const params = await searchParams;
    const query = {
        topic: listValue(params.topic),
        score: listValue(params.score),
        page: listPage(params),
    };
    const { items, topics, scores, hasNext } =
        await getAdminFeedbackPage(query);
    return (
        <Stack spacing={4}>
            <div className="flex flex-wrap items-center gap-2">
                <TableFilter
                    filters={[
                        {
                            key: 'topic',
                            label: 'Tema',
                            options: [
                                { value: '', label: 'Sve teme' },
                                ...topics.map((value) => ({
                                    value,
                                    label: value,
                                })),
                            ],
                        },
                        {
                            key: 'score',
                            label: 'Ocjena',
                            options: [
                                { value: '', label: 'Sve ocjene' },
                                ...scores.map((value) => ({
                                    value,
                                    label: feedbackScoreLabel(value),
                                })),
                                { value: 'unrated', label: 'Bez ocjene' },
                            ],
                        },
                    ]}
                />
                <Chip size="sm">Prikazano: {items.length}</Chip>
            </div>
            <Card>
                <CardOverflow>
                    {!items.length ? (
                        <div className="p-4">
                            <NoDataPlaceholder>
                                Nema povratnih informacija za ovaj odabir.
                            </NoDataPlaceholder>
                            {(query.topic || query.score || query.page > 1) && (
                                <Link
                                    href={KnownPages.Feedback}
                                    className="mx-auto flex min-h-11 w-fit items-center text-sm font-medium text-primary underline"
                                >
                                    Prikaži sve povratne informacije
                                </Link>
                            )}
                        </div>
                    ) : (
                        <ul className="divide-y">
                            {items.map((feedback) => (
                                <FeedbackRow
                                    key={feedback.id}
                                    feedback={feedback}
                                />
                            ))}
                        </ul>
                    )}
                    <ListPager
                        path={KnownPages.Feedback}
                        query={query}
                        hasNext={hasNext}
                    />
                </CardOverflow>
            </Card>
        </Stack>
    );
}
