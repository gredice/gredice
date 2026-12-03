export const publicGardenRaisedBedsQuery = `
select bed.id,
       bed.name,
       bed.physical_id as "physicalId",
       bed.block_id as "blockId",
       bed.status,
       bed.orientation,
       to_char(bed.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
       to_char(bed.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "updatedAt",
       (
           select json_build_object(
               'id', weed.id,
               'type', weed.type,
               'version', weed.version,
               'aggregateId', weed.aggregate_id,
               'data', weed.data,
               'createdAt', to_char(weed.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
           )
           from events weed
           where weed.aggregate_id = bed.id::text
             and weed.type = 'raisedBed.weedState.set'
             and weed.data->>'level' in ('none', 'light', 'heavy')
           order by weed.created_at desc, weed.id desc
           limit 1
       ) as "weedEvent",
       coalesce((
           select json_agg(json_build_object(
               'id', field.id,
               'raisedBedId', field.raised_bed_id,
               'positionIndex', field.position_index,
               'createdAt', to_char(field.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
               'updatedAt', to_char(field.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
               'isDeleted', field.is_deleted,
               'events', coalesce((
                   select json_agg(json_build_object(
                       'id', event.id,
                       'type', event.type,
                       'version', event.version,
                       'aggregateId', event.aggregate_id,
                       'data', event.data,
                       'createdAt', to_char(event.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
                   ) order by event.created_at, event.id)
                   from events event
                   where event.aggregate_id = field.raised_bed_id::text || '|' || field.position_index::text
                     and event.type in (
                         'raisedBedField.delete',
                         'raisedBedField.plantPlace',
                         'raisedBedField.plantSchedule',
                         'raisedBedField.plantUpdate',
                         'raisedBedField.plantBlock',
                         'raisedBedField.plantReplaceSort',
                         'raisedBedField.weedState.set'
                     )
               ), '[]'::json)
           ) order by field.id)
           from raised_bed_fields field
           where field.raised_bed_id = bed.id and not field.is_deleted
       ), '[]'::json) as fields
from gardens garden
join raised_beds bed on bed.garden_id = garden.id and not bed.is_deleted
where garden.id = $1 and garden.is_public and not garden.is_deleted
order by bed.id
`;
