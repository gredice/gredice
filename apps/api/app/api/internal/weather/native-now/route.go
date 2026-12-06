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
	"gredice.local/api/internal/weatherforecast"
)

var currentPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	dsn := os.Getenv("POSTGRES_URL")
	if dsn == "" {
		return nil, errors.New("missing database configuration")
	}
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, errors.New("invalid database configuration")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var currentForecastCache = sync.OnceValue(weatherforecast.NewForecastCacheFromEnvironment)
var alertCache = sync.OnceValue(func() *weatherforecast.ForecastCache {
	return weatherforecast.NewArrayCacheFromEnvironment(weatherforecast.AlertTTLSeconds, 12*time.Second)
})
var weatherClient = &http.Client{Timeout: 5 * time.Second}

func GET(w http.ResponseWriter, r *http.Request)  { serveCurrentWeather(w, r) }
func HEAD(w http.ResponseWriter, r *http.Request) { serveCurrentWeather(w, r) }

func allowCurrentWeather(r *http.Request) bool {
	if environment := os.Getenv("VERCEL_ENV"); environment == "production" || environment == "preview" {
		return true
	}
	token := os.Getenv("GREDICE_WEATHER_NOW_BENCHMARK_SECRET")
	return os.Getenv("TEST_ENV") == "1" && len(token) >= 32 && subtle.ConstantTimeCompare(
		[]byte(token), []byte(r.Header.Get("X-Gredice-Weather-Benchmark-Token")),
	) == 1
}

func serveCurrentWeather(w http.ResponseWriter, r *http.Request) {
	if !allowCurrentWeather(r) {
		weatherforecast.WriteNotFound(w, r)
		return
	}
	weatherforecast.SetCORSHeaders(w.Header(), r)
	pool, err := currentPool()
	if err == nil {
		var result weatherforecast.CurrentWeather
		var cacheControl string
		result, cacheControl, err = weatherforecast.ReadCurrentWeather(
			r.Context(), pool, weatherClient, currentForecastCache(), alertCache(), r.URL.Query().Get("farmId"),
		)
		if err == nil {
			w.Header().Set("Cache-Control", cacheControl)
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("X-Gredice-Weather-Now-Runtime", "NativeGo")
			if r.Method != http.MethodHead {
				_ = json.NewEncoder(w).Encode(result)
			}
			return
		}
	}
	log.Printf("Current weather unavailable (%T)", err)
	w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
	w.WriteHeader(http.StatusInternalServerError)
	if r.Method != http.MethodHead {
		_, _ = w.Write([]byte("Internal Server Error"))
	}
}
