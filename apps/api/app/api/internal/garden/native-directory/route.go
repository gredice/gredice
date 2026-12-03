package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"net/http"
	"os"
	"sync"

	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/publicgarden"
	"gredice.local/api/internal/weatherforecast"
)

var directoryPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	return pgxpool.New(context.Background(), os.Getenv("POSTGRES_URL"))
})

var directoryCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(publicgarden.ActivePlantCountsTTLSeconds)
})

func GET(w http.ResponseWriter, r *http.Request) {
	token := os.Getenv("GREDICE_GARDEN_DIRECTORY_BENCHMARK_SECRET")
	if os.Getenv("TEST_ENV") != "1" || len(token) < 32 || subtle.ConstantTimeCompare(
		[]byte(token), []byte(r.Header.Get("X-Gredice-Garden-Directory-Token")),
	) != 1 {
		weatherforecast.WriteNotFound(w, r)
		return
	}
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.Header().Set("Content-Type", "application/json")
	pool, err := directoryPool()
	if err == nil {
		var directory publicgarden.Directory
		var hit bool
		directory, hit, err = publicgarden.ReadDirectory(r.Context(), pool, directoryCache())
		if err == nil {
			if hit {
				w.Header().Set("Server-Timing", "garden-directory;desc=NativeGoHit")
			} else {
				w.Header().Set("Server-Timing", "garden-directory;desc=NativeGoMiss")
			}
			_ = json.NewEncoder(w).Encode(directory)
			return
		}
	}
	w.WriteHeader(http.StatusInternalServerError)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": "Internal Server Error"})
}
