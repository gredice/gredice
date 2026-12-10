import { clientAuthenticated } from '@gredice/client';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useIsLocalHudPreview } from '../localPreview';
import { isDeterministicEmptyMockGardenProfile } from '../mockGardenProfilePolicy';
import { useOptionalGameState } from '../useGameState';
import { useCurrentUser } from './useCurrentUser';

export const useShoppingCartQueryKey = ['shopping-cart'];

export function useShoppingCart(enabled = true) {
    return useShoppingCartQueries(enabled).cart;
}

export function useShoppingCartQueries(enabled = true) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const isMock = useOptionalGameState((state) => state.isMock, false);
    const mockGardenProfile = useOptionalGameState(
        (state) => state.mockGardenProfile,
        'default',
    );
    const isDeterministicEmptyMock =
        isMock && isDeterministicEmptyMockGardenProfile(mockGardenProfile);
    const user = useCurrentUser(enabled && !isDeterministicEmptyMock);
    const cartQueryScope = isLocalHudPreview
        ? 'local-hud-preview'
        : isDeterministicEmptyMock
          ? mockGardenProfile
          : undefined;
    const cart = useQuery({
        queryKey: cartQueryScope
            ? [...useShoppingCartQueryKey, cartQueryScope]
            : useShoppingCartQueryKey,
        initialData: isLocalHudPreview ? null : undefined,
        queryFn: isLocalHudPreview
            ? skipToken
            : async () => {
                  if (isDeterministicEmptyMock) {
                      return null;
                  }
                  const response =
                      await clientAuthenticated().api['shopping-cart'].$get();
                  if (response.status === 401) {
                      return null;
                  }
                  if (response.status !== 200) {
                      throw new Error('Failed to fetch shopping cart');
                  }
                  return await response.json();
              },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes
        enabled:
            enabled &&
            !isLocalHudPreview &&
            (isDeterministicEmptyMock || !!user.data),
    });
    return { cart, user };
}

export type ShoppingCartData = NonNullable<
    Awaited<ReturnType<typeof useShoppingCart>['data']>
>;
export type ShoppingCartItemData = ShoppingCartData['items'][0];
