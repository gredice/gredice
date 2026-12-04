SELECT
    count(*) FILTER (WHERE entity_type = 'plant') AS plants,
    count(*) FILTER (WHERE entity_type = 'plantSort') AS plant_sorts,
    (SELECT count(*) FROM events WHERE type = 'raisedBedField.plantPlace') AS planted_plants
FROM entities
WHERE entity_type IN ('plant', 'plantSort')
    AND state = 'published'
    AND NOT is_deleted;
