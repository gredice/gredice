WITH contenders AS (
    SELECT garden.id, garden.updated_at, count(likes.id)::integer AS like_count
    FROM gardens garden
    LEFT JOIN garden_likes likes ON likes.garden_id = garden.id
    WHERE garden.is_public AND NOT garden.is_deleted
    GROUP BY garden.id
    ORDER BY like_count DESC
    FETCH FIRST 10 ROWS WITH TIES
)
SELECT id, like_count FROM contenders ORDER BY like_count DESC, updated_at DESC, id;
