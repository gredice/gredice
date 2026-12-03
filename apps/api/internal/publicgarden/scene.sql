SELECT garden.account_id, garden.name, garden.is_sandbox, garden.background_palette,
       garden.home_camera, farm.id, farm.latitude, farm.longitude,
       to_char(garden.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       to_char(garden.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       preview.day_image, preview.night_image,
       (SELECT count(*) FROM garden_likes likes WHERE likes.garden_id = garden.id),
       coalesce((
           SELECT json_agg(json_build_object('x', s.position_x, 'y', s.position_y, 'blocks', s.blocks) ORDER BY s.id)
           FROM garden_stacks s
           WHERE s.garden_id = garden.id AND NOT s.is_deleted
       ), '[]'::json),
       coalesce((
           SELECT json_agg(json_build_object('id', b.id, 'name', b.name, 'message', b.message,
                           'rotation', coalesce(b.rotation, 0), 'variant', b.variant))
           FROM garden_blocks b
           WHERE b.garden_id = garden.id AND NOT b.is_deleted
       ), '[]'::json),
       coalesce((
           SELECT json_agg(json_build_object(
                    'id', u.id, 'avatarUrl', u.avatar_url, 'displayName', u.display_name,
                    'achievementCount', (
                       SELECT count(*) FROM account_achievements reward
                       WHERE reward.account_id = (
                           SELECT primary_member.account_id FROM account_users primary_member
                           WHERE primary_member.user_id = u.id
                           ORDER BY primary_member.created_at, primary_member.id LIMIT 1
                       ) AND reward.status = 'approved' AND reward.achievement_key = ANY($2::text[])
                    )
               ) ORDER BY membership.created_at, membership.id)
           FROM account_users membership JOIN users u ON u.id = membership.user_id
           WHERE membership.account_id = garden.account_id AND NOT u.is_temporary
       ), '[]'::json),
       coalesce((
           SELECT json_object_agg(b.id, (
               SELECT CASE WHEN jsonb_typeof(e.data -> 'reason') = 'string' THEN e.data ->> 'reason' END
               FROM events e
               WHERE e.aggregate_id = b.id::text AND e.type = 'raisedBed.abandon'
               ORDER BY e.created_at DESC, e.id DESC LIMIT 1
           ))
           FROM raised_beds b
           WHERE b.garden_id = garden.id AND b.status = 'abandoned' AND NOT b.is_deleted
       ), '{}'::json)
FROM gardens garden JOIN farms farm ON farm.id = garden.farm_id
LEFT JOIN LATERAL (
    SELECT (json_agg(value) FILTER (WHERE phase = 'day')) -> 0 AS day_image,
           (json_agg(value) FILTER (WHERE phase = 'night')) -> 0 AS night_image
    FROM (
         SELECT coalesce(to_jsonb(p)->>'phase', 'day') phase,
                json_build_object('url', p.image_url, 'width', p.width, 'height', p.height,
                     'capturedAt', to_char(p.captured_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) value
         FROM garden_previews p
         WHERE p.garden_id = garden.id
    ) images
) preview ON true
WHERE garden.id = $1 AND garden.is_public AND NOT garden.is_deleted
