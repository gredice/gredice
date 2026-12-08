import { collectCursorPages } from '@gredice/js/paginationClient';
import type { InferResponseType } from './api-client';
import { clientAuthenticated } from './api-client';

type CatalogueClient = ReturnType<
    typeof clientAuthenticated
>['api']['accounts']['current']['garden-pack-catalogue'];
type CataloguePage = InferResponseType<CatalogueClient['$get'], 200>;
export type GardenPackCatalogueOffer = CataloguePage['items'][number];
export type GardenPackCatalogueResponse = Pick<
    CataloguePage,
    'enabled' | 'accountId'
> & { offers: GardenPackCatalogueOffer[] };
export const gardenPackCatalogueKeys = ['garden-pack-catalogue'];
export async function getGardenPackCatalogueOffers(
    signal?: AbortSignal,
): Promise<GardenPackCatalogueResponse> {
    const endpoint =
        clientAuthenticated().api.accounts.current['garden-pack-catalogue'];
    const loadPage = async (cursor?: string) => {
        const response = await endpoint.$get(
            { query: { cursor } },
            { init: { signal } },
        );
        if (!response.ok)
            throw new Error('Ponudu paketa trenutačno nije moguće učitati.');
        return response.json();
    };
    const first = await loadPage();
    const offers = await collectCursorPages(async (cursor) => {
        const page = cursor ? await loadPage(cursor) : first;
        if (page.accountId !== first.accountId)
            throw new Error('Account changed while loading the catalogue.');
        return page;
    });
    return { enabled: first.enabled, accountId: first.accountId, offers };
}
