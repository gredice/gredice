import { type components, directoriesClient } from '@gredice/client';
import { GameSearchIcon } from '@gredice/ui/GameIcons';
import { Warning } from '@gredice/ui/icons';
import { PageHeader } from '@gredice/ui/PageHeader';
import {
    normalizeSearchCategory,
    searchCategoryParam,
    searchPageLimit,
} from '@gredice/ui/PublicChrome';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { Card } from '../../components/shared/Card';
import { SearchInteractive } from './SearchInteractive';
import { SearchPageControls } from './SearchPageControls';

export const dynamic = 'force-dynamic';

const pageDescription =
    'Pronađi biljke, sorte, radnje, bolesti, štetnike, blokove i sjeme na Gredice webu.';

export const metadata = {
    title: 'Pretraga',
    description: pageDescription,
    robots: {
        index: false,
        follow: true,
    },
    alternates: {
        canonical: '/pretraga',
    },
};

type SearchResult = components['schemas']['directory-search-result'];

function getStringParam(value: string | string[] | undefined) {
    if (Array.isArray(value)) {
        return value[0] ?? '';
    }
    return value ?? '';
}

async function loadResults(
    query: string,
    category: ReturnType<typeof normalizeSearchCategory>,
    cursor?: string,
) {
    if (query.trim().length < 2) {
        return { results: [] as SearchResult[], nextCursor: null, error: null };
    }

    try {
        const { data, error } = await directoriesClient().GET('/search', {
            params: {
                query: {
                    q: query,
                    category: searchCategoryParam(category),
                    limit: searchPageLimit,
                    cursor,
                },
            },
        });

        if (error) {
            return {
                results: [],
                nextCursor: null,
                error: 'Nešto nije u redu s pretragom. Pokušaj ponovno za nekoliko trenutaka.',
            };
        }

        return {
            results: data?.items ?? [],
            nextCursor: data?.nextCursor ?? null,
            error: null,
        };
    } catch {
        return {
            results: [],
            nextCursor: null,
            error: 'Nešto nije u redu s pretragom. Pokušaj ponovno za nekoliko trenutaka.',
        };
    }
}

export default async function SearchPage({
    searchParams,
}: PageProps<'/pretraga'>) {
    const params = await searchParams;
    const query = getStringParam(params.pretraga);
    const selectedCategory = normalizeSearchCategory(params.kategorija);
    const cursors = [params.cursor ?? []].flat();
    const { results, nextCursor, error } = await loadResults(
        query,
        selectedCategory,
        cursors.at(-1),
    );
    const trimmedQuery = query.trim();
    const performanceTelemetry =
        process.env.VERCEL_ENV === 'production'
            ? { release: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8) }
            : undefined;

    return (
        <Stack spacing={5} className="py-4">
            <PageHeader header="Pretraga" subHeader={pageDescription} padded />

            <Stack spacing={3}>
                <SearchPageControls
                    query={query}
                    selectedCategory={selectedCategory}
                    trackPerformance={Boolean(performanceTelemetry)}
                />

                {error ? (
                    <Card className="p-4">
                        <Row spacing={4} alignItems="center">
                            <Warning className="size-5 text-orange-500" />
                            <Typography>{error}</Typography>
                        </Row>
                    </Card>
                ) : null}

                <SearchInteractive
                    query={query}
                    selectedCategory={selectedCategory}
                    results={trimmedQuery.length >= 2 ? results : []}
                    cursors={cursors}
                    nextCursor={trimmedQuery.length >= 2 ? nextCursor : null}
                    hasError={Boolean(error)}
                    performanceTelemetry={performanceTelemetry}
                />

                {!trimmedQuery ? (
                    <Card className="p-6 text-center">
                        <GameSearchIcon
                            aria-hidden
                            className="mx-auto mb-4 size-20"
                        />
                        <Typography>Upiši pojam za pretragu.</Typography>
                    </Card>
                ) : trimmedQuery.length < 2 ? (
                    <Card className="p-6 text-center">
                        <Typography>
                            Upiši barem 2 znaka za pretragu.
                        </Typography>
                    </Card>
                ) : results.length === 0 && !error ? (
                    <Card className="p-6 text-center">
                        <Typography>Nema rezultata za zadani pojam.</Typography>
                    </Card>
                ) : null}
            </Stack>
        </Stack>
    );
}
