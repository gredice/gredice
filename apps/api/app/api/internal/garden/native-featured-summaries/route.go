package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"regexp"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/publicgarden"
	"gredice.local/api/internal/weatherforecast"
)

var featuredPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	connection := os.Getenv("POSTGRES_URL")
	if connection == "" {
		return nil, errors.New("missing database configuration")
	}
	config, err := pgxpool.ParseConfig(connection)
	if err != nil {
		return nil, errors.New("invalid database configuration")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var featuredCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(publicgarden.ActivePlantCountsTTLSeconds, 30*time.Second)
})

var featuredTraceID = regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

func GET(w http.ResponseWriter, r *http.Request) {
	serveFeatured(w, r)
}

func HEAD(w http.ResponseWriter, r *http.Request) {
	serveFeatured(w, r)
}

func allowFeatured(r *http.Request) bool {
	if environment := os.Getenv("VERCEL_ENV"); environment == "production" || environment == "preview" {
		return true
	}
	token := os.Getenv("GREDICE_FEATURED_SUMMARIES_BENCHMARK_SECRET")
	return os.Getenv("TEST_ENV") == "1" && len(token) >= 32 && subtle.ConstantTimeCompare(
		[]byte(token), []byte(r.Header.Get("X-Gredice-Featured-Benchmark-Token")),
	) == 1
}

func serveFeatured(w http.ResponseWriter, r *http.Request) {
	if !allowFeatured(r) {
		weatherforecast.WriteNotFound(w, r)
		return
	}
	started := time.Now()
	weatherforecast.SetCORSHeaders(w.Header(), r)
	traceID := r.Header.Get("X-Gredice-Featured-Trace")
	if featuredTraceID.MatchString(traceID) {
		w.Header().Set("X-Gredice-Featured-Trace", traceID)
		slog.Info("Featured garden summaries request started", "traceId", traceID)
	} else {
		traceID = ""
	}
	pool, err := featuredPool()
	if err == nil {
		var result publicgarden.FeaturedSummaries
		var hit bool
		result, hit, err = publicgarden.ReadFeaturedSummaries(r.Context(), pool, featuredCache())
		if err == nil {
			duration := float64(time.Since(started)) / float64(time.Millisecond)
			if traceID != "" {
				slog.Info("Featured garden summaries request completed", "traceId", traceID, "durationMs", duration)
			}
			cacheTiming := "NativeGoMiss"
			if hit {
				cacheTiming = "NativeGoHit"
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Server-Timing", fmt.Sprintf("featured-summaries;dur=%.1f, featured-ranking;desc=%s", duration, cacheTiming))
			if r.Method != http.MethodHead {
				_ = json.NewEncoder(w).Encode(result)
			}
			return
		}
	}
	slog.Error("Featured garden summaries request failed", "traceId", traceID, "durationMs",
		float64(time.Since(started))/float64(time.Millisecond), "errorName", fmt.Sprintf("%T", err))
	w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
	w.WriteHeader(http.StatusInternalServerError)
	if r.Method != http.MethodHead {
		_, _ = w.Write([]byte("Internal Server Error"))
	}
}
