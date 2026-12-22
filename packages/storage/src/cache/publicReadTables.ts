/** Physical tables that can change a public WWW response. Keep parent tables of
 * cascading foreign keys here and in the dependent projection as well. */
export const publicCatalogTables = [
    'entities',
    'entity_types',
    'entity_type_categories',
    'attribute_values',
    'attribute_definitions',
    'attribute_definition_categories',
    'entity_search_documents',
] as const;

// Scores follow the earliest membership. Accepted edits count requests only.
// The request's entity FK is NO ACTION, so catalogue writes cannot remove edits.
export const publicLeaderboardTables = [
    'accounts',
    'users',
    'account_users',
    'account_achievements',
    'community_edit_requests',
] as const;

// Only applied requests supply contribution counts and page references.
export const publicProfileDataTables = [
    'accounts',
    'users',
    'account_users',
    'account_achievements',
    'gardens',
    'garden_previews',
    'community_edit_requests',
] as const;

// getEntityDisplayLabels reads these tables even for soft-deleted entities.
export const publicProfileLabelTables = [
    'entities',
    'entity_types',
    'attribute_values',
    'attribute_definitions',
] as const;

// Preserve the original dependencies for legacy leaderboards, v2 and gardens.
export const publicProfileTables = [
    ...publicCatalogTables,
    ...publicProfileDataTables,
    'community_edit_request_changes',
] as const;

export const publicGardenTables = [
    ...publicProfileTables,
    'farms',
    'farm_users',
    'garden_stacks',
    'garden_blocks',
    'garden_likes',
    'raised_beds',
    'raised_bed_fields',
    'raised_bed_plantings',
    'raised_bed_planting_fields',
    'raised_bed_sensors',
    'events:garden',
    'operations',
    'operation_prices',
] as const;

export const trackedPublicTables = new Set<string>([
    ...publicGardenTables,
    'events:outlet',
    'events:price-list',
    'events:plant-placements',
    'cms_pages',
    'harvest_trace_links',
    'entity_revisions',
    'pickup_locations',
    'time_slots',
    'weather_history',
    'outlet_offers',
    'outlet_offer_reservations',
]);
