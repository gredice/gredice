package publicgarden

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/jackc/pgx/v5"
	"gredice.local/api/internal/gardenbeds"
)

//go:embed directory.sql
var directorySQL string

const ActivePlantCountsCacheKey = "publicGardens:activePlantCounts:v1"

const ActivePlantCountsTTLSeconds = 45 * 60

type directoryItem struct {
	ID                int             `json:"id"`
	Name              string          `json:"name"`
	IsSandbox         bool            `json:"isSandbox"`
	Owner             *member         `json:"owner"`
	Members           []member        `json:"members"`
	BackgroundPalette string          `json:"backgroundPalette"`
	HomeCamera        json.RawMessage `json:"homeCamera"`
	PreviewImage      json.RawMessage `json:"previewImage"`
	PreviewImages     previews        `json:"previewImages"`
	ActivePlantCount  int             `json:"activePlantCount"`
	LikeCount         int             `json:"likeCount"`
	CreatedAt         string          `json:"createdAt"`
	UpdatedAt         string          `json:"updatedAt"`
}

type Directory struct {
	Items []directoryItem `json:"items"`
}

type plantCountsCache interface {
	Load(context.Context, string, func(context.Context) ([]byte, error)) ([]byte, bool, error)
}

func ReadDirectory(ctx context.Context, db Database, cache plantCountsCache) (Directory, bool, error) {
	items, err := readDirectoryMetadata(ctx, db)
	if err != nil || len(items) == 0 {
		return Directory{Items: items}, false, err
	}
	counts, hit, err := readCachedActivePlantCounts(ctx, db, cache)
	if err != nil {
		return Directory{}, false, err
	}
	for i := range items {
		items[i].ActivePlantCount = counts[items[i].ID]
	}
	return Directory{Items: items}, hit, nil
}

func readCachedActivePlantCounts(ctx context.Context, db Database, cache plantCountsCache) (map[int]int, bool, error) {
	raw, hit, err := cache.Load(ctx, ActivePlantCountsCacheKey, func(loadContext context.Context) ([]byte, error) {
		counts, err := gardenbeds.PublicActiveCounts(loadContext, db)
		if err != nil {
			return nil, err
		}
		pairs := make([][2]int, 0, len(counts))
		for id, count := range counts {
			pairs = append(pairs, [2]int{id, count})
		}
		slices.SortFunc(pairs, func(a, b [2]int) int { return a[0] - b[0] })
		return json.Marshal(pairs)
	})
	if err != nil {
		return nil, false, err
	}
	var pairs [][2]int
	if err := json.Unmarshal(raw, &pairs); err != nil {
		return nil, false, fmt.Errorf("decode public plant counts: %w", err)
	}
	counts := make(map[int]int, len(pairs))
	for _, pair := range pairs {
		counts[pair[0]] = pair[1]
	}
	return counts, hit, nil
}

func readDirectoryMetadata(ctx context.Context, db Database) ([]directoryItem, error) {
	rows, err := db.Query(ctx, directorySQL, pgx.QueryExecModeExec, achievementKeys)
	if err != nil {
		return nil, fmt.Errorf("query public garden directory: %w", err)
	}
	defer rows.Close()
	items := make([]directoryItem, 0)
	for rows.Next() {
		var item directoryItem
		var rawMembers []byte
		if err := rows.Scan(&item.ID, &item.Name, &item.IsSandbox, &item.BackgroundPalette,
			&item.HomeCamera, &item.CreatedAt, &item.UpdatedAt, &item.PreviewImages.Day,
			&item.PreviewImages.Night, &item.LikeCount, &rawMembers); err != nil {
			return nil, fmt.Errorf("scan public garden directory: %w", err)
		}
		var source []sourceMember
		if err := json.Unmarshal(rawMembers, &source); err != nil {
			return nil, fmt.Errorf("decode public garden directory members: %w", err)
		}
		item.Members, err = publicMembers(source)
		if err != nil {
			return nil, err
		}
		if len(item.Members) != 0 {
			item.Owner = &item.Members[0]
		}
		item.PreviewImage = item.PreviewImages.Day
		items = append(items, item)
	}
	return items, rows.Err()
}
