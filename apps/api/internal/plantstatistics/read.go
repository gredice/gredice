package plantstatistics

import (
	"context"
	_ "embed"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed counts.sql
var countsSQL string

const CacheKey = "publicPlantStatistics:v1"
const CacheTTLSeconds = 45 * 60

func ReadCacheValue(ctx context.Context, pool *pgxpool.Pool) ([]byte, error) {
	var counts [3]int64
	err := pool.QueryRow(ctx, countsSQL, pgx.QueryExecModeExec).
		Scan(&counts[0], &counts[1], &counts[2])
	if err != nil {
		return nil, err
	}
	return json.Marshal(counts)
}
