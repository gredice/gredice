export type PublicDirectoryEntityType =
    | 'catalog'
    | 'faq'
    | 'faq-category'
    | 'block'
    | 'brand'
    | 'hqLocations'
    | 'occasions'
    | 'plant'
    | 'plantDisease'
    | 'plantPest'
    | 'plantSort'
    | 'operation'
    | 'seed'
    | 'sunflowerPackage';

export type RevalidationPath = {
    path: string;
    type?: 'page' | 'layout';
};

// Invalidate by route pattern, including previously generated aliases and
// cached misses. A rename or unpublish needn't know the old URL.
const revalidationPathsByEntityType: Record<
    PublicDirectoryEntityType,
    RevalidationPath[]
> = {
    // Custom directory types can be referenced by any formatted entity.
    catalog: [{ path: '/', type: 'layout' }],
    faq: [{ path: '/', type: 'layout' }],
    'faq-category': [{ path: '/', type: 'layout' }],
    block: [
        { path: '/blokovi' },
        { path: '/blokovi/ljubimci' },
        { path: '/blokovi/[alias]', type: 'page' },
    ],
    hqLocations: [{ path: '/' }, { path: '/dostava' }, { path: '/cjenik' }],
    occasions: [
        { path: '/legalno', type: 'layout' },
        { path: '/privacy', type: 'layout' },
        { path: '/sitemap.xml' },
    ],
    brand: [
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
        { path: '/sjeme' },
        { path: '/sjeme/[slug]', type: 'page' },
        { path: '/sjeme/brendovi' },
        { path: '/sjeme/brend/[slug]', type: 'page' },
    ],
    plant: [
        { path: '/bolesti' },
        { path: '/bolesti/[alias]', type: 'page' },
        { path: '/stetnici' },
        { path: '/stetnici/[alias]', type: 'page' },
        { path: '/sjeme/brendovi' },
        { path: '/kalendar-sjetve' },
        { path: '/' },
        { path: '/biljke' },
        { path: '/biljke/[alias]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
        { path: '/blokovi' },
        { path: '/blokovi/biljke' },
        { path: '/blokovi/biljke/[alias]', type: 'page' },
        { path: '/radnje/[alias]', type: 'page' },
        { path: '/cjenik' },
        { path: '/sjeme' },
        { path: '/sjeme/[slug]', type: 'page' },
        { path: '/sjeme/brend/[slug]', type: 'page' },
    ],
    plantDisease: [
        { path: '/bolesti' },
        { path: '/bolesti/[alias]', type: 'page' },
        { path: '/biljke/[alias]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
    ],
    plantPest: [
        { path: '/stetnici' },
        { path: '/stetnici/[alias]', type: 'page' },
        { path: '/biljke/[alias]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
    ],
    plantSort: [
        { path: '/biljke' },
        { path: '/sjeme/brendovi' },
        { path: '/kalendar-sjetve' },
        { path: '/cjenik' },
        { path: '/' },
        { path: '/biljke/[alias]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
        { path: '/blokovi/biljke/[alias]', type: 'page' },
        { path: '/sjeme' },
        { path: '/sjeme/[slug]', type: 'page' },
        { path: '/sjeme/brend/[slug]', type: 'page' },
    ],
    operation: [
        { path: '/bolesti/[alias]', type: 'page' },
        { path: '/stetnici/[alias]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
        { path: '/radnje' },
        { path: '/radnje/[alias]', type: 'page' },
        { path: '/biljke/[alias]', type: 'page' },
        { path: '/sjetva' },
        { path: '/cjenik' },
    ],
    seed: [
        { path: '/sjeme' },
        { path: '/sjeme/[slug]', type: 'page' },
        { path: '/sjeme/brendovi' },
        { path: '/sjeme/brend/[slug]', type: 'page' },
        { path: '/biljke/[alias]/sorte/[sortAlias]', type: 'page' },
    ],
    sunflowerPackage: [{ path: '/suncokreti' }, { path: '/cjenik' }],
};

export function collectRevalidationPaths(
    entityTypes: PublicDirectoryEntityType[],
) {
    const paths: RevalidationPath[] = [];
    const pathKeys = new Set<string>();

    for (const entityType of entityTypes) {
        for (const revalidationPath of revalidationPathsByEntityType[
            entityType
        ]) {
            const key = `${revalidationPath.type ?? 'path'}:${revalidationPath.path}`;
            if (!pathKeys.has(key)) {
                pathKeys.add(key);
                paths.push(revalidationPath);
            }
        }
    }

    return paths;
}
