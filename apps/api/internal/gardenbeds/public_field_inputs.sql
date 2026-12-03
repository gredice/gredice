SELECT bed.garden_id, field.id, field.raised_bed_id, field.position_index,
       field.created_at AS "createdAt", field.updated_at AS "updatedAt",
       event.id AS "eventId", event.type AS "eventType", event.version AS "eventVersion",
       event.created_at AS "eventCreatedAt", event.data AS "eventData"
FROM gardens garden
JOIN raised_beds bed ON bed.garden_id = garden.id AND NOT bed.is_deleted
JOIN raised_bed_fields field ON field.raised_bed_id = bed.id AND NOT field.is_deleted
JOIN events event ON event.aggregate_id = field.raised_bed_id::text || '|' || field.position_index::text
    AND event.type IN (
        'raisedBedField.delete', 'raisedBedField.plantPlace', 'raisedBedField.plantSchedule',
        'raisedBedField.plantUpdate', 'raisedBedField.plantBlock', 'raisedBedField.plantReplaceSort',
        'raisedBedField.weedState.set'
    )
WHERE garden.is_public AND NOT garden.is_deleted
ORDER BY field.id, event.created_at, event.id
