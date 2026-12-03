WITH public_gardens AS MATERIALIZED (
    SELECT id, account_id, name, is_sandbox, background_palette, home_camera, created_at, updated_at
    FROM gardens WHERE is_public AND NOT is_deleted
), public_accounts AS (
    SELECT DISTINCT account_id FROM public_gardens
), memberships AS MATERIALIZED (
    SELECT m.account_id, m.created_at, m.id, u.id AS user_id, u.avatar_url, u.display_name
    FROM public_accounts a JOIN account_users m ON m.account_id = a.account_id
    JOIN users u ON u.id = m.user_id AND NOT u.is_temporary
), user_rewards AS (
    SELECT u.user_id, count(r.account_id) AS achievement_count
    FROM (SELECT DISTINCT user_id FROM memberships) u
    JOIN LATERAL (
        SELECT primary_member.account_id FROM account_users primary_member
        WHERE primary_member.user_id = u.user_id
        ORDER BY primary_member.created_at, primary_member.id LIMIT 1
    ) primary_member ON true
    LEFT JOIN account_achievements r ON r.account_id = primary_member.account_id
        AND r.status = 'approved' AND r.achievement_key = ANY($1::text[])
    GROUP BY u.user_id
), account_members AS (
    SELECT m.account_id, json_agg(json_build_object(
        'id', m.user_id, 'avatarUrl', m.avatar_url, 'displayName', m.display_name,
        'achievementCount', coalesce(r.achievement_count, 0)
    ) ORDER BY m.created_at, m.id) AS members
    FROM memberships m LEFT JOIN user_rewards r ON r.user_id = m.user_id
    GROUP BY m.account_id
), likes AS (
    SELECT l.garden_id, count(*) AS like_count
    FROM public_gardens garden JOIN garden_likes l ON l.garden_id = garden.id
    GROUP BY l.garden_id
), preview_images AS (
    SELECT p.garden_id, coalesce(to_jsonb(p)->>'phase', 'day') AS phase,
           json_build_object('url', p.image_url, 'width', p.width, 'height', p.height,
               'capturedAt', to_char(p.captured_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) AS image
    FROM public_gardens garden JOIN garden_previews p ON p.garden_id = garden.id
), previews AS (
    SELECT garden_id,
           (json_agg(image) FILTER (WHERE phase = 'day')) -> 0 AS day_image,
           (json_agg(image) FILTER (WHERE phase = 'night')) -> 0 AS night_image
    FROM preview_images GROUP BY garden_id
)
SELECT garden.id, garden.name, garden.is_sandbox, garden.background_palette, garden.home_camera,
       to_char(garden.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
       to_char(garden.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "updatedAt",
       previews.day_image AS day, previews.night_image AS night,
       coalesce(likes.like_count, 0)::integer AS "likeCount", coalesce(account_members.members, '[]'::json) AS members
FROM public_gardens garden
LEFT JOIN account_members ON account_members.account_id = garden.account_id
LEFT JOIN previews ON previews.garden_id = garden.id
LEFT JOIN likes ON likes.garden_id = garden.id
ORDER BY garden.updated_at DESC, garden.id
