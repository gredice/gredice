package publicgarden

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/jackc/pgx/v5"
)

//go:embed featured_rank.sql
var featuredRankSQL string

//go:embed featured_metadata.sql
var featuredMetadataSQL string

const FeaturedGardenIDsCacheKey = "publicGardens:featuredIds:v1"

type featuredGarden struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

type featuredSummary struct {
	Garden               featuredGarden `json:"garden"`
	Owner                *member        `json:"owner"`
	DayPreviewImageURL   *string        `json:"dayPreviewImageUrl"`
	NightPreviewImageURL *string        `json:"nightPreviewImageUrl"`
}

type FeaturedSummaries struct {
	Items []featuredSummary `json:"items"`
}

type featuredGardenID struct {
	ID int `json:"id"`
}

type featuredContender struct {
	id        int
	likeCount int
}

func ReadFeaturedSummaries(ctx context.Context, db Database, cache plantCountsCache) (FeaturedSummaries, bool, error) {
	raw, hit, err := cache.Load(ctx, FeaturedGardenIDsCacheKey, func(loadContext context.Context) ([]byte, error) {
		return rankFeaturedGardens(loadContext, db, cache)
	})
	if err != nil {
		return FeaturedSummaries{}, false, err
	}
	var ranked []featuredGardenID
	if err := json.Unmarshal(raw, &ranked); err != nil {
		return FeaturedSummaries{}, false, fmt.Errorf("decode public featured garden IDs: %w", err)
	}
	ids := make([]int, len(ranked))
	for i, item := range ranked {
		ids[i] = item.ID
	}
	summaries, err := readFeaturedMetadata(ctx, db, ids)
	return FeaturedSummaries{Items: summaries}, hit, err
}

func rankFeaturedGardens(ctx context.Context, db Database, cache plantCountsCache) ([]byte, error) {
	rows, err := db.Query(ctx, featuredRankSQL, pgx.QueryExecModeExec)
	if err != nil {
		return nil, fmt.Errorf("query featured garden ranking: %w", err)
	}
	contenders, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (featuredContender, error) {
		var contender featuredContender
		err := row.Scan(&contender.id, &contender.likeCount)
		return contender, err
	})
	if err != nil {
		return nil, fmt.Errorf("scan featured garden ranking: %w", err)
	}
	if len(contenders) == 0 {
		return []byte("[]"), nil
	}
	counts, _, err := readCachedActivePlantCounts(ctx, db, cache)
	if err != nil {
		return nil, err
	}
	slices.SortStableFunc(contenders, func(a, b featuredContender) int {
		if a.likeCount != b.likeCount {
			return b.likeCount - a.likeCount
		}
		return counts[b.id] - counts[a.id]
	})
	ranked := make([]featuredGardenID, min(len(contenders), 10))
	for i := range ranked {
		ranked[i].ID = contenders[i].id
	}
	return json.Marshal(ranked)
}

func readFeaturedMetadata(ctx context.Context, db Database, ids []int) ([]featuredSummary, error) {
	items := make([]featuredSummary, 0, len(ids))
	if len(ids) == 0 {
		return items, nil
	}
	rows, err := db.Query(ctx, featuredMetadataSQL, pgx.QueryExecModeExec, ids, achievementKeys)
	if err != nil {
		return nil, fmt.Errorf("query featured garden metadata: %w", err)
	}
	defer rows.Close()
	for rows.Next() {
		var item featuredSummary
		var userID *string
		var owner sourceMember
		if err := rows.Scan(&item.Garden.ID, &item.Garden.Name, &userID, &owner.DisplayName,
			&owner.AvatarURL, &owner.AchievementCount, &item.DayPreviewImageURL,
			&item.NightPreviewImageURL); err != nil {
			return nil, fmt.Errorf("scan featured garden metadata: %w", err)
		}
		if userID != nil {
			owner.UserID = *userID
			formatted, err := publicMember(owner)
			if err != nil {
				return nil, err
			}
			item.Owner = &formatted
		}
		items = append(items, item)
	}
	return items, rows.Err()
}
