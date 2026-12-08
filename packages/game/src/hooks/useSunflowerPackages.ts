import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const sunflowerPackageKeys = [
    'accounts',
    'current',
    'sunflowers',
    'packages',
];

export async function fetchSunflowerPackageCatalog() {
    const endpoint =
        clientAuthenticated().api.accounts.current.sunflowers.packages;
    const groups = {
        initialOffer: [] as string[],
        main: [] as string[],
        upsell: [] as string[],
    };
    let requiresSignIn = false;
    const packages = await collectCursorPages(async (cursor) => {
        const response = await endpoint.$get({ query: { cursor } });
        if (cursor === undefined && response.status === 401) {
            requiresSignIn = true;
            return { items: [], nextCursor: null };
        }
        if (!response.ok) {
            throw new Error(
                `Failed to fetch sunflower packages: ${response.status} ${response.statusText}`,
            );
        }
        const page = await response.json();
        groups.initialOffer.push(...page.groups.initialOffer);
        groups.main.push(...page.groups.main);
        groups.upsell.push(...page.groups.upsell);
        return page;
    });

    return requiresSignIn ? null : { packages, groups };
}

export type SunflowerPackageCatalog = NonNullable<
    Awaited<ReturnType<typeof fetchSunflowerPackageCatalog>>
>;
export type SunflowerPackageData = SunflowerPackageCatalog['packages'][0];

export function useSunflowerPackages() {
    return useQuery({
        queryKey: sunflowerPackageKeys,
        queryFn: fetchSunflowerPackageCatalog,
        retry: false,
        staleTime: 1000 * 60 * 5,
    });
}
