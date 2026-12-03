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

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/publicgarden"
	"gredice.local/api/internal/weatherforecast"
)

var directoryPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(os.Getenv("POSTGRES_URL"))
	if err != nil {
		return nil, errors.New("invalid database configuration")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var directoryCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(publicgarden.ActivePlantCountsTTLSeconds, 30*time.Second)
})

func GET(w http.ResponseWriter, r *http.Request) {
	serveDirectory(w, r)
}

func HEAD(w http.ResponseWriter, r *http.Request) {
	serveDirectory(w, r)
}

func allowDirectory(r *http.Request) bool {
	if environment := os.Getenv("VERCEL_ENV"); environment == "production" || environment == "preview" {
		return true
	}
	token := os.Getenv("GREDICE_GARDEN_DIRECTORY_BENCHMARK_SECRET")
	return os.Getenv("TEST_ENV") == "1" && len(token) >= 32 && subtle.ConstantTimeCompare(
		[]byte(token), []byte(r.Header.Get("X-Gredice-Garden-Directory-Token")),
	) == 1
}

func serveDirectory(w http.ResponseWriter, r *http.Request) {
	if !allowDirectory(r) {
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
			w.Header().Set("Cache-Control", "public, max-age=0, must-revalidate")
			if hit {
				w.Header().Set("Server-Timing", "garden-directory;desc=NativeGoHit")
			} else {
				w.Header().Set("Server-Timing", "garden-directory;desc=NativeGoMiss")
			}
			if r.Method != http.MethodHead {
				_ = json.NewEncoder(w).Encode(directory)
			}
			return
		}
	}
	var pgError *pgconn.PgError
	if errors.As(err, &pgError) {
		log.Printf("native public garden directory failed (%s)", pgError.Code)
	} else {
		log.Printf("native public garden directory failed (%T)", err)
	}
	w.WriteHeader(http.StatusInternalServerError)
	if r.Method != http.MethodHead {
		_ = json.NewEncoder(w).Encode(map[string]string{"error": "Internal Server Error"})
	}
}
