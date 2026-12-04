package route

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/weatherforecast"
)

const (
	// Keep the TypeScript cache tuple and the placement-event invalidation key.
	statisticsCacheKey    = "publicPlantStatistics:v1"
	statisticsTTLSeconds  = 45 * 60
	statisticsLoadTimeout = 5 * time.Minute
)

const countSQL = `
SELECT
    count(*) FILTER (WHERE entity_type = 'plant'),
    count(*) FILTER (WHERE entity_type = 'plantSort'),
    (SELECT count(*) FROM events WHERE type = 'raisedBedField.plantPlace')
FROM entities
WHERE entity_type IN ('plant', 'plantSort')
  AND state = 'published'
  AND is_deleted = false
`

var statisticsPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	databaseURL := os.Getenv("POSTGRES_URL")
	if databaseURL == "" {
		return nil, errors.New("POSTGRES_URL is not set")
	}
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, errors.New("POSTGRES_URL is invalid")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var statisticsCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(statisticsTTLSeconds, statisticsLoadTimeout)
})

type plantStatistics struct {
	TotalPlants        int64 `json:"totalPlants"`
	TotalPlantSorts    int64 `json:"totalPlantSorts"`
	TotalPlantedPlants int64 `json:"totalPlantedPlants"`
}

func loadCounts(ctx context.Context) ([]byte, error) {
	pool, err := statisticsPool()
	if err != nil {
		return nil, err
	}
	var counts [3]int64
	err = pool.QueryRow(ctx, countSQL, pgx.QueryExecModeExec).Scan(&counts[0], &counts[1], &counts[2])
	if err != nil {
		return nil, err
	}
	return json.Marshal(counts)
}

func decodeCounts(payload []byte) (plantStatistics, error) {
	var counts []*int64
	if err := json.Unmarshal(payload, &counts); err != nil {
		return plantStatistics{}, err
	}
	if len(counts) != 3 {
		return plantStatistics{}, errors.New("expected three cached plant counts")
	}
	for _, count := range counts {
		if count == nil || *count < 0 {
			return plantStatistics{}, errors.New("invalid cached plant count")
		}
	}
	return plantStatistics{
		TotalPlants:        *counts[0],
		TotalPlantSorts:    *counts[1],
		TotalPlantedPlants: *counts[2],
	}, nil
}

func readStatistics(ctx context.Context) (plantStatistics, bool, error) {
	cache := statisticsCache()
	payload, hit, err := cache.Load(ctx, statisticsCacheKey, loadCounts)
	if err != nil {
		return plantStatistics{}, false, err
	}
	statistics, err := decodeCounts(payload)
	if err == nil || !hit {
		return statistics, hit, err
	}

	// Replace a valid envelope containing a malformed tuple.
	ctx, cancel := context.WithTimeout(ctx, statisticsLoadTimeout)
	defer cancel()
	payload, err = loadCounts(ctx)
	if err != nil {
		return plantStatistics{}, false, err
	}
	cache.Set(ctx, statisticsCacheKey, payload)
	statistics, err = decodeCounts(payload)
	return statistics, false, err
}

func serveStatistics(
	w http.ResponseWriter,
	r *http.Request,
	load func(context.Context) (plantStatistics, bool, error),
) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.Header().Set("Content-Type", "application/json")
	statistics, hit, err := load(r.Context())
	if err != nil {
		log.Printf("Plant statistics unavailable: %T", err)
		w.WriteHeader(http.StatusInternalServerError)
		if r.Method != http.MethodHead {
			_, _ = w.Write([]byte(`{"error":"Failed to fetch plant statistics"}`))
		}
		return
	}
	cacheStatus := "miss"
	if hit {
		cacheStatus = "hit"
	}
	w.Header().Set("Server-Timing", "plant-statistics-cache;desc="+cacheStatus)
	if r.Method != http.MethodHead {
		_ = json.NewEncoder(w).Encode(statistics)
	}
}

func GET(w http.ResponseWriter, r *http.Request)  { serveStatistics(w, r, readStatistics) }
func HEAD(w http.ResponseWriter, r *http.Request) { serveStatistics(w, r, readStatistics) }

func OPTIONS(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.WriteHeader(http.StatusNoContent)
}
