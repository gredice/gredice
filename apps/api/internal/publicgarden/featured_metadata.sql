SELECT garden.id, garden.name, owner.user_id, owner.display_name, owner.avatar_url,
       coalesce(owner.achievement_count, 0), day.image_url, night.image_url
FROM unnest($1::integer[]) WITH ORDINALITY AS ranked(garden_id, position)
JOIN gardens garden ON garden.id = ranked.garden_id AND garden.is_public AND NOT garden.is_deleted
LEFT JOIN LATERAL (
    SELECT u.id AS user_id, u.display_name, u.avatar_url,
           (
               SELECT count(*)::integer FROM account_achievements AS rewards
               WHERE rewards.account_id = (
                   SELECT account_id FROM account_users
                   WHERE user_id = u.id
                   ORDER BY created_at, id
                   LIMIT 1
               ) AND rewards.status = 'approved' AND rewards.achievement_key = ANY($2::text[])
           ) AS achievement_count
    FROM account_users membership
    JOIN users u ON u.id = membership.user_id AND NOT u.is_temporary
    WHERE membership.account_id = garden.account_id
    ORDER BY membership.created_at, membership.id
    LIMIT 1
) AS owner ON true
LEFT JOIN garden_previews day ON day.garden_id = garden.id AND day.phase = 'day'
LEFT JOIN garden_previews night ON night.garden_id = garden.id AND night.phase = 'night'
ORDER BY ranked.position;
