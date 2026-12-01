import {
    type FavoriteEntityType,
    type FavoriteItem,
    listFavorites,
    type SetFavoriteInput,
    setFavorite,
} from '@gredice/client';
import {
    type QueryClient,
    skipToken,
    useIsMutating,
    useMutation,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { useMemo } from 'react';
import { useOptionalGameState } from '../useGameState';
import { useCurrentUser } from './useCurrentUser';
import { tutorialChecklistKeys } from './useTutorialChecklist';

export const favoritesQueryKey = ['favorites'];
const pendingFavoriteWrites = new WeakMap<
    QueryClient,
    Map<string, Set<string>>
>();

function useLocalFavoritesKey() {
    const scope = useOptionalGameState((state) => {
        if (state.localSandboxStorageKey !== null) {
            return `sandbox:${state.localSandboxStorageKey}`;
        }
        return state.isMock ? `mock:${state.mockGardenProfile}` : null;
    }, null);

    return scope === null ? null : ['local-favorites', scope];
}

function matchesFavorite(
    favorite: FavoriteItem,
    input: Pick<SetFavoriteInput, 'entityType' | 'entityId'>,
) {
    return (
        favorite.entityType === input.entityType &&
        favorite.entityId === input.entityId
    );
}

function applyFavoriteState(
    favorites: FavoriteItem[] = [],
    input: SetFavoriteInput,
    favoriteToRestore?: FavoriteItem,
): FavoriteItem[] {
    if (!input.favorited) {
        return favorites.filter(
            (favorite) => !matchesFavorite(favorite, input),
        );
    }

    if (favorites.some((favorite) => matchesFavorite(favorite, input))) {
        return favorites;
    }

    const now = new Date().toISOString();
    return [
        favoriteToRestore ?? {
            id: -Date.now(),
            entityType: input.entityType,
            entityId: input.entityId,
            createdAt: now,
            updatedAt: now,
        },
        ...favorites,
    ];
}

export function sortFavoritesFirst<T extends { id: number }>(
    items: T[],
    favoriteIds: Set<number>,
) {
    return [...items].sort((left, right) => {
        const leftFavorite = favoriteIds.has(left.id) ? 1 : 0;
        const rightFavorite = favoriteIds.has(right.id) ? 1 : 0;

        return rightFavorite - leftFavorite;
    });
}

export function useFavorites(enabled = true) {
    const localQueryKey = useLocalFavoritesKey();
    const authenticatedQueryEnabled = enabled && localQueryKey === null;
    const { data: currentUser } = useCurrentUser(authenticatedQueryEnabled);

    return useQuery({
        queryKey: localQueryKey ?? favoritesQueryKey,
        queryFn: localQueryKey ? skipToken : () => listFavorites(),
        enabled: authenticatedQueryEnabled && Boolean(currentUser),
        retry: false,
        staleTime: 1000 * 60 * 5,
    });
}

export function useFavoriteIds(entityType: FavoriteEntityType) {
    const { data: favorites } = useFavorites();

    return useMemo(
        () =>
            new Set(
                (favorites ?? [])
                    .filter((favorite) => favorite.entityType === entityType)
                    .map((favorite) => favorite.entityId),
            ),
        [entityType, favorites],
    );
}

export function useSetFavorite(
    entityType: FavoriteEntityType,
    entityId: number,
) {
    const queryClient = useQueryClient();
    const localQueryKey = useLocalFavoritesKey();
    const queryKey = localQueryKey ?? favoritesQueryKey;
    const scope = JSON.stringify(queryKey);
    const entityKey = `${entityType}:${entityId}`;
    const target = { entityType, entityId };
    const mutationKey = [...queryKey, 'write', entityType, entityId];
    const pendingCount = useIsMutating({ mutationKey, exact: true });

    function finishWrite(writes: Set<string>) {
        writes.delete(entityKey);
        if (writes.size !== 0) {
            return;
        }

        pendingFavoriteWrites.get(queryClient)?.delete(scope);
        if (!localQueryKey) {
            queryClient.invalidateQueries({ queryKey: favoritesQueryKey });
            queryClient.invalidateQueries({ queryKey: tutorialChecklistKeys });
        }
    }

    const mutation = useMutation({
        mutationKey,
        ...(localQueryKey ? { networkMode: 'always' } : {}),
        mutationFn: async (favorited: boolean) => {
            const input = { ...target, favorited };
            if (localQueryKey) {
                queryClient.setQueryData<FavoriteItem[]>(
                    localQueryKey,
                    (favorites) => applyFavoriteState(favorites, input),
                );
                return;
            }

            return setFavorite(input);
        },
        onMutate: async (favorited) => {
            let scopes = pendingFavoriteWrites.get(queryClient);
            if (!scopes) {
                scopes = new Map();
                pendingFavoriteWrites.set(queryClient, scopes);
            }
            let writes = scopes.get(scope);
            if (!writes) {
                writes = new Set();
                scopes.set(scope, writes);
            }
            if (writes.has(entityKey)) {
                throw new Error('A favorite update is already pending');
            }
            writes.add(entityKey);

            let previousFavorite: FavoriteItem | undefined;
            try {
                if (!localQueryKey) {
                    await queryClient.cancelQueries({
                        queryKey: favoritesQueryKey,
                    });
                    const favorites =
                        queryClient.getQueryData<FavoriteItem[]>(
                            favoritesQueryKey,
                        );
                    previousFavorite = favorites?.find((favorite) =>
                        matchesFavorite(favorite, target),
                    );
                    queryClient.setQueryData<FavoriteItem[]>(
                        favoritesQueryKey,
                        applyFavoriteState(favorites, { ...target, favorited }),
                    );
                }
            } catch (error) {
                finishWrite(writes);
                throw error;
            }

            return { previousFavorite, writes };
        },
        onError: (_error, _favorited, context) => {
            if (!localQueryKey && context) {
                queryClient.setQueryData<FavoriteItem[]>(
                    favoritesQueryKey,
                    (favorites) =>
                        applyFavoriteState(
                            favorites,
                            {
                                ...target,
                                favorited: Boolean(context.previousFavorite),
                            },
                            context.previousFavorite,
                        ),
                );
            }
        },
        onSettled: (_data, _error, _favorited, context) => {
            if (context) {
                finishWrite(context.writes);
            }
        },
    });

    return { mutate: mutation.mutate, isPending: pendingCount > 0 };
}
