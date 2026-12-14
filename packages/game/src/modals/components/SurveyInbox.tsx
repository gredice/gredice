import { clientAuthenticated } from '@gredice/client';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useCurrentAccount } from '../../hooks/useCurrentAccount';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useIsLocalHudPreview } from '../../localPreview';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';

export function SurveyInbox() {
    const { data: user } = useCurrentUser();
    const { data: account } = useCurrentAccount();
    const preview = useIsLocalHudPreview();
    const query = useInfiniteQuery({
        queryKey: ['assigned-surveys', user?.id, account?.id],
        enabled: !preview && Boolean(user && account),
        initialPageParam: '',
        queryFn: async ({ pageParam }) => {
            const response =
                await clientAuthenticated().api.surveys.assignments.$get({
                    query: { limit: '5', cursor: pageParam || undefined },
                });
            if (!response.ok) throw new Error('Ankete nije moguće učitati.');
            return response.json();
        },
        getNextPageParam: (last) => last.nextCursor ?? undefined,
        retry: false,
    });
    const items = query.data?.pages.flatMap((page) => page.items) ?? [];
    if (preview || !user || !account || (!items.length && !query.isError))
        return null;
    return (
        <section className="space-y-2 border-b p-3" aria-label="Ankete">
            <h3 className="font-semibold">Ankete</h3>
            {items.map((item) => (
                <GameSettingsRow
                    key={item.id}
                    label={item.title}
                    description={[
                        item.purpose,
                        item.status === 'started'
                            ? 'Započeta · odgovori se ne spremaju do slanja'
                            : 'Nova anketa',
                        item.expiresAt
                            ? 'Do ' +
                              new Date(item.expiresAt).toLocaleDateString(
                                  'hr-HR',
                              )
                            : null,
                    ]
                        .filter(Boolean)
                        .join(' · ')}
                >
                    <GameCandyButton
                        aria-label={`Otvori ${item.title}`}
                        tone="cream"
                        onClick={() =>
                            window.location.assign(
                                `/ankete/${encodeURIComponent(item.id)}`,
                            )
                        }
                    >
                        Otvori
                    </GameCandyButton>
                </GameSettingsRow>
            ))}
            {query.isError ? (
                <GameCandyButton
                    tone="cream"
                    onClick={() => void query.refetch()}
                >
                    Pokušaj učitati ankete
                </GameCandyButton>
            ) : (
                query.hasNextPage && (
                    <GameCandyButton
                        tone="cream"
                        disabled={query.isFetchingNextPage}
                        onClick={() => void query.fetchNextPage()}
                    >
                        Još anketa
                    </GameCandyButton>
                )
            )}
        </section>
    );
}
