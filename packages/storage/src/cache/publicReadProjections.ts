import { cacheKeys } from './directoriesCached';
import {
    publicCatalogTables,
    publicGardenTables,
    publicLeaderboardTables,
    publicProfileDataTables,
    publicProfileLabelTables,
    publicProfileTables,
} from './publicReadTables';

export function publicReadDependencies(tables: readonly string[]) {
    return JSON.stringify([...new Set(tables)].sort());
}

const counts = ['gardens', 'raised_beds', 'raised_bed_fields', 'events:garden'];
const cards = [
    'gardens',
    'accounts',
    'users',
    'account_users',
    'account_achievements',
    'garden_likes',
    'garden_previews',
];

const profileKey = (version: 2 | 3) =>
    new RegExp(
        `^profile:v${version}:([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$`,
        'u',
    );
const legacyProfileKey = profileKey(2);
const profileDataKey = profileKey(3);
const leaderboardKey = 'users:public-leaderboard:v1';
const profileDataDependencies = publicReadDependencies(publicProfileDataTables);
const profileDependencies = publicReadDependencies(publicProfileTables);

export function publicProfileId(key: string, deps: string) {
    if (deps === profileDataDependencies) return profileDataKey.exec(key)?.[1];
    if (deps === profileDependencies) return legacyProfileKey.exec(key)?.[1];
    return undefined;
}

// Reviewed for the full published list, ascending-ID pages and typed details.
const publishedDirectoryTypes = [
    'plant',
    'plantSort',
    'plantDisease',
    'plantPest',
    'seed',
    'brand',
    'operation',
    'block',
    'faq',
    'occasions',
    'hqLocations',
];

const directoryEntityKey =
    /^directory-entity:v1:\["([A-Za-z]+)",([1-9]\d{0,9})\]$/u;
const publishedDirectoryEntity = {
    test(key: string) {
        const match = directoryEntityKey.exec(key);
        return (
            match !== null &&
            publishedDirectoryTypes.includes(match[1]) &&
            Number(match[2]) <= 2_147_483_647
        );
    },
};

const directoryPageKey =
    /^directory-page:v1:\["([A-Za-z]+)",([1-9]\d{0,2})(?:,([1-9]\d{0,9}))?\]$/u;
const publishedDirectoryPage = {
    test(key: string) {
        // The API reads 1–100 rows plus one lookahead. Only continuation
        // pages include a cursor, which must be a positive PostgreSQL int.
        const match = directoryPageKey.exec(key);
        if (!match) return false;
        const [, type, limit, afterId] = match;
        return (
            publishedDirectoryTypes.includes(type) &&
            Number(limit) >= 2 &&
            Number(limit) <= 101 &&
            (afterId === undefined || Number(afterId) <= 2_147_483_647)
        );
    },
};

// Pin each reviewed public projection to its exact dependency set and caller
// key version. Bump that key for incompatible data or visibility changes.
// See docs/infrastructure-cost-verification.md for review and rollback rules.
type Projection = string | { test(key: string): boolean };
const sharedProjections = new Map<string, Projection[]>([
    [publicReadDependencies(['farms']), ['weather:farms:v1']],
    [
        publicReadDependencies(['time_slots', 'pickup_locations']),
        [
            // UTC start day, 1–33 envelope days, mode, location and public statuses.
            /^delivery-slots:v1:\[-?\d+,(?:[1-9]|[12]\d|3[0-3]),(?:null|"delivery"|"pickup"),(?:null|[1-9]\d*),\["scheduled"(?:,"closed")?(?:,"archived")?\]\]$/u,
        ],
    ],
    [
        publicReadDependencies(publicCatalogTables),
        [
            ...publishedDirectoryTypes.map(cacheKeys.entityTypeName),
            publishedDirectoryPage,
            publishedDirectoryEntity,
            // Only published target IDs and their parent IDs. Contributor
            // profiles and section credits are resolved separately.
            /^www:directory-credit-targets:v1:(?:plant|plantSort|plantDisease|plantPest|operation|block)$/u,
            // A normalized word, no filters, 1 or 20 results plus lookahead.
            // Cursors and deployment-specific block artwork stay build-local.
            /^\["directory-search","v1","[a-z]{2,32}",\[\],\[\],(?:2|21),null,null\]$/u,
            'cjenik:active-packages:v1',
            // SHA-256 of up to 100 sorted, unique, positive int32 sort IDs.
            /^published-plant-sort-visuals:v1:[a-f0-9]{64}$/u,
        ],
    ],
    [
        publicReadDependencies(['cms_pages']),
        [
            cacheKeys.cmsPagesList('published'),
            'cms:published-slugs:v1',
            // Normalized nested paths only. Longer paths remain build-local.
            /^cms:published-page:v1:(?=.{1,200}$)[a-z0-9]+(?:[/-][a-z0-9]+)*$/u,
            'cms:news-list:v2',
            /^cms:news-article:v1:(?=.{1,200}$)novosti\/(?!(?:sto-je-novo|archive-filter)$)(?:sto-je-novo\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/u,
        ],
    ],
    [
        publicReadDependencies([
            'entities',
            'entity_types',
            'events:plant-placements',
        ]),
        ['statistics:plants:v1'],
    ],
    // Both public users routes ignore viewer identity. Bump both keys when
    // the recognized achievement keys used for scoring change. The dependency
    // fingerprint keeps legacy and narrowed leaderboard payloads separate.
    [publicReadDependencies(publicLeaderboardTables), [leaderboardKey]],
    [profileDependencies, [leaderboardKey, legacyProfileKey]],
    // publicIdToUserId returns a canonical lowercase UUID.
    [profileDataDependencies, [profileDataKey]],
    [
        publicReadDependencies(publicProfileLabelTables),
        // One sorted batch for the six most recently improved pages.
        [/^profile-labels:v1:-?[1-9]\d{0,9}(?:,-?[1-9]\d{0,9}){0,5}$/u],
    ],
    [
        publicReadDependencies([
            'community_edit_requests',
            'community_edit_request_changes',
            'users',
        ]),
        [
            /^community-contributors:v2:(?:1024|32):(?:0|[1-9]\d*)$/u,
            /^community-contributors:v2:entity:[1-9]\d*$/u,
        ],
    ],
    // Both the original and narrowed garden dependencies are safe, but
    // their revisions and payloads are never interchangeable.
    [
        publicReadDependencies(publicGardenTables),
        [
            'garden:featured-ids:v1',
            'garden:featured-summaries:v1',
            'garden:public-sitemap:v1',
        ],
    ],
    [
        publicReadDependencies([...counts, 'users', 'garden_likes']),
        ['garden:featured-ids:v1'],
    ],
    [
        publicReadDependencies([...counts, ...cards]),
        ['garden:featured-summaries:v1'],
    ],
    [
        publicReadDependencies([
            'gardens',
            'garden_blocks',
            'garden_stacks',
            'raised_beds',
            'raised_bed_plantings',
        ]),
        ['garden:public-sitemap:v1'],
    ],
    [publicReadDependencies(['gardens']), ['garden:public-ids:v1']],
    [
        // The anonymous scene excludes card metadata and private work details.
        // Keep this review independent of the route's declared dependencies.
        publicReadDependencies([
            'gardens',
            'accounts',
            'farms',
            'garden_stacks',
            'garden_blocks',
            'raised_beds',
            'raised_bed_fields',
            'events:garden',
            'operations',
        ]),
        [
            {
                test(key) {
                    const match =
                        /^garden:public-scene:v3:([1-9]\d{0,9})$/u.exec(key);
                    return match !== null && Number(match[1]) <= 2_147_483_647;
                },
            },
        ],
    ],
    [
        publicReadDependencies(cards),
        [
            'garden:public-card-index:v1',
            /^garden:public-card:v1:[1-9]\d*$/u,
            // Only the unfiltered first page or full public list.
            /^garden:public-cards:v1:\[(?:null|[1-9]\d*),null,null,null\]$/u,
        ],
    ],
    [
        publicReadDependencies(counts),
        [/^garden:public-counts:v1:[1-9]\d*(?:,[1-9]\d*)*$/u],
    ],
    [
        publicReadDependencies([
            'outlet_offers',
            'outlet_offer_reservations',
            'events:outlet',
        ]),
        ['outlet-public-inventory:v1'],
    ],
    [
        publicReadDependencies([
            'entities',
            'entity_types',
            'attribute_definitions',
            'attribute_values',
            'entity_revisions',
        ]),
        [
            // Service date, UTC day and SHA-256 of the ordered public catalogue.
            /^cjenik:history:v1:30:2026-09-10:\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]):[a-f0-9]{64}$/u,
        ],
    ],
    [
        publicReadDependencies(['events:price-list']),
        [
            'published-price-list:v1:latest',
            // Canonical serial IDs, split at 2 billion to cap at 2,147,483,647.
            /^published-price-list:v1:(?:[1-9]\d{0,8}|1\d{9})$/u,
            /^published-price-list:v1:2(?:0\d{8}|1[0-3]\d{7}|14[0-6]\d{6}|147[0-3]\d{5}|1474[0-7]\d{4}|14748[0-2]\d{3}|147483[0-5]\d{2}|1474836[0-3]\d|14748364[0-7])$/u,
            /^published-price-list-archive:v2:\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])T00:00:00\.000Z$/u,
        ],
    ],
]);

export function isSharedPublicProjection(key: string, deps: string) {
    return (
        sharedProjections
            .get(deps)
            ?.some((match) =>
                typeof match === 'string' ? match === key : match.test(key),
            ) ?? false
    );
}
