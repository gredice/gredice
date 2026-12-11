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

export const publicProfileTables = [
    ...publicCatalogTables,
    'accounts',
    'users',
    'account_users',
    'account_achievements',
    'gardens',
    'garden_previews',
    'community_edit_requests',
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
