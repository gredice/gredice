package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/plantstatistics"
	"gredice.local/api/internal/weatherforecast"
)

var statisticsPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	connectionString := os.Getenv("POSTGRES_URL")
	if connectionString == "" {
		return nil, errors.New("missing database configuration")
	}
	config, err := pgxpool.ParseConfig(connectionString)
	if err != nil {
		return nil, errors.New("invalid database configuration")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var statisticsCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(plantstatistics.CacheTTLSeconds, 30*time.Second)
})

func GET(w http.ResponseWriter, r *http.Request) {
	servePlantStatistics(w, r)
}

func HEAD(w http.ResponseWriter, r *http.Request) {
	servePlantStatistics(w, r)
}

func allowPlantStatistics(r *http.Request) bool {
	if environment := os.Getenv("VERCEL_ENV"); environment == "production" || environment == "preview" {
		return true
	}
	token := os.Getenv("GREDICE_PLANT_STATISTICS_BENCHMARK_SECRET")
	return os.Getenv("TEST_ENV") == "1" && len(token) >= 32 && subtle.ConstantTimeCompare(
		[]byte(token), []byte(r.Header.Get("X-Gredice-Plant-Statistics-Token")),
	) == 1
}

func servePlantStatistics(w http.ResponseWriter, r *http.Request) {
	if !allowPlantStatistics(r) {
		weatherforecast.WriteNotFound(w, r)
		return
	}

	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
	cached, hit, err := statisticsCache().Load(r.Context(), plantstatistics.CacheKey, func(ctx context.Context) ([]byte, error) {
		pool, err := statisticsPool()
		if err != nil {
			return nil, err
		}
		return plantstatistics.ReadCacheValue(ctx, pool)
	})
	var counts []int64
	if err == nil {
		err = json.Unmarshal(cached, &counts)
	}
	if err != nil || len(counts) != 3 {
		log.Printf("native plant statistics read failed (%T)", err)
		w.WriteHeader(http.StatusInternalServerError)
		if r.Method != http.MethodHead {
			_ = json.NewEncoder(w).Encode(map[string]string{"error": "Failed to fetch plant statistics"})
		}
		return
	}

	timing := "plant-statistics;desc=NativeGoMiss"
	if hit {
		timing = "plant-statistics;desc=NativeGoHit"
	}
	w.Header().Set("Server-Timing", timing)
	if r.Method != http.MethodHead {
		_ = json.NewEncoder(w).Encode(struct {
			TotalPlants        int64 `json:"totalPlants"`
			TotalPlantSorts    int64 `json:"totalPlantSorts"`
			TotalPlantedPlants int64 `json:"totalPlantedPlants"`
		}{counts[0], counts[1], counts[2]})
	}
}
