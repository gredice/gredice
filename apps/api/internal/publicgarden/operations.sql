WITH selected AS MATERIALIZED (
    SELECT o.id, o.entity_id, o.raised_bed_id, o.raised_bed_field_id, o.planting_id, o.is_accepted, o.created_at, o.timestamp,
           coalesce(head.status, 'new') status, head.status_at, scheduled.scheduled_at, scheduled.event_id, scheduled.scheduled_date,
           completed.completed_at
    FROM operations o
    LEFT JOIN LATERAL (
         SELECT CASE e.type
                    WHEN 'operation.admin.update' THEN e.data -> 'task' ->> 'status'
                    WHEN 'operation.schedule' THEN 'planned'
                    WHEN 'operation.complete' THEN 'pendingVerification'
                    WHEN 'operation.block' THEN 'blocked'
                    WHEN 'operation.verify' THEN 'completed'
                    WHEN 'operation.fail' THEN 'failed'
                    WHEN 'operation.cancel' THEN 'canceled'
                END status, e.created_at status_at
         FROM events e
         WHERE e.aggregate_id = o.id::text AND e.type IN (
               'operation.admin.update', 'operation.schedule', 'operation.complete',
               'operation.block', 'operation.verify', 'operation.fail', 'operation.cancel')
         ORDER BY e.created_at DESC, e.id DESC LIMIT 1
    ) head ON true
    LEFT JOIN LATERAL (
         SELECT e.created_at scheduled_at, e.id event_id,
                CASE WHEN e.type = 'operation.admin.update' THEN e.data -> 'task' ->> 'scheduledDate'
                     ELSE e.data ->> 'scheduledDate' END scheduled_date
         FROM events e
         WHERE NOT $3 AND e.aggregate_id = o.id::text AND e.type IN ('operation.schedule', 'operation.admin.update')
         ORDER BY e.created_at DESC, e.id DESC LIMIT 1
    ) scheduled ON true
    LEFT JOIN LATERAL (
         SELECT CASE WHEN e.type = 'operation.admin.update' THEN (e.data -> 'task' ->> 'completedAt')::timestamp
                     ELSE e.created_at END completed_at
         FROM events e
         WHERE NOT $3 AND head.status = 'pendingVerification' AND e.aggregate_id = o.id::text
           AND e.type IN ('operation.complete', 'operation.admin.update')
           AND (e.type <> 'operation.admin.update' OR e.data -> 'task' ->> 'completedAt' IS NOT NULL)
           AND (e.created_at, e.id) >= (coalesce(scheduled.scheduled_at, timestamp '1970-01-01'), coalesce(scheduled.event_id, 0))
         ORDER BY e.created_at, e.id LIMIT 1
    ) completed ON true
    WHERE o.account_id = $1 AND o.garden_id = $2 AND NOT o.is_deleted
       AND CASE WHEN $3 THEN o.raised_bed_id IS NOT NULL AND head.status IN ('completed', 'pendingVerification')
                ELSE coalesce(head.status, 'new') NOT IN ('completed', 'blocked', 'failed', 'canceled') END
    ORDER BY CASE WHEN $3 THEN o.timestamp END DESC,
             CASE WHEN NOT $3 THEN coalesce(
                  completed.completed_at, nullif(scheduled.scheduled_date, '')::timestamp,
                  greatest(head.status_at, (
                       SELECT e.created_at
                       FROM events e
                       WHERE e.aggregate_id = o.id::text AND e.type = 'operation.assign'
                       ORDER BY e.created_at DESC, e.id DESC LIMIT 1
                  )), o.created_at) END DESC,
             CASE WHEN $3 THEN o.id END ASC, o.id DESC
    LIMIT CASE WHEN $3 THEN NULL ELSE 50 END
)
SELECT s.id, s.entity_id, s.raised_bed_id, s.raised_bed_field_id, s.planting_id, s.is_accepted,
       to_char(s.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       coalesce((
           SELECT json_agg(json_build_object('id', e.id, 'type', e.type,
                    'createdAt', to_char(e.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'data', e.data)
                  ORDER BY e.created_at, e.id)
           FROM events e
           WHERE e.aggregate_id = s.id::text AND (e.type IN (
               'operation.admin.update', 'operation.schedule', 'operation.complete',
               'operation.block', 'operation.verify', 'operation.fail', 'operation.cancel')
               OR NOT $3 AND e.type IN (
               'operation.acceptance', 'operation.assign', 'operation.entityChange', 'operation.completionEvidence.update'))
       ), '[]'::json)
FROM selected s
ORDER BY CASE WHEN $3 THEN s.timestamp END DESC,
         CASE WHEN NOT $3 THEN coalesce(
             s.completed_at, nullif(s.scheduled_date, '')::timestamp,
             greatest(s.status_at, (
                 SELECT e.created_at FROM events e
                 WHERE e.aggregate_id = s.id::text AND e.type = 'operation.assign'
                 ORDER BY e.created_at DESC, e.id DESC LIMIT 1
             )), s.created_at) END DESC,
         CASE WHEN $3 THEN s.id END ASC, s.id DESC
