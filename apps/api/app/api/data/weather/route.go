package route

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"regexp"
	"time"

	"gredice.local/api/internal/weatherforecast"
)

const weatherCacheControl = "public, max-age=300, s-maxage=300, stale-while-revalidate=60"
const benchmarkCacheKey = weatherforecast.ForecastCacheKey + ":benchmark:"

var forecastCache = weatherforecast.NewForecastCacheFromEnvironment()
var forecastClient = &http.Client{Timeout: 5 * time.Second}
var benchmarkRunPattern = regexp.MustCompile(`^[a-z0-9-]{1,48}$`)
var benchmarkProofPattern = regexp.MustCompile(`^[0-9a-f]{64}$`)

func verifiedBenchmarkRun(r *http.Request, run, edge, proof string) bool {
	secret := os.Getenv("GREDICE_WEATHER_NATIVE_AB_SECRET")
	if os.Getenv("VERCEL_ENV") != "preview" || len(secret) < 32 ||
		!benchmarkRunPattern.MatchString(run) ||
		(edge != "cold" && edge != "warm") ||
		!benchmarkProofPattern.MatchString(proof) {
		return false
	}
	signature, err := hex.DecodeString(proof)
	if err != nil {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	fmt.Fprint(mac, r.URL.Path, "\n", run, "\n", edge)
	return hmac.Equal(signature, mac.Sum(nil))
}

func serveForecast(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	query := r.URL.Query()
	run := query.Get("weatherRun")
	benchmark := query.Has("weatherRun") || query.Has("weatherEdge") || query.Has("weatherProof")
	cacheKey := weatherforecast.ForecastCacheKey
	if query.Has("weatherBenchmark") ||
		(benchmark && !verifiedBenchmarkRun(r, run, query.Get("weatherEdge"), query.Get("weatherProof"))) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
		w.WriteHeader(http.StatusNotFound)
		if r.Method != http.MethodHead {
			_, _ = w.Write([]byte("404 Not Found"))
		}
		return
	}
	if benchmark {
		cacheKey = benchmarkCacheKey + "native:" + run
	}

	start := time.Now()
	body, hit, err := forecastCache.Load(r.Context(), cacheKey, func(ctx context.Context) ([]byte, error) {
		forecast, err := weatherforecast.FetchForecast(ctx, forecastClient, weatherforecast.SourceURL(), time.Now())
		if err != nil {
			return nil, err
		}
		return json.Marshal(forecast)
	})
	upstream := "go"
	if hit {
		upstream = "none"
	}
	if err != nil {
		log.Printf("Weather forecast unavailable: %v", err)
		upstream = "error"
	}
	if len(body) == 0 || string(body) == "null" {
		body = []byte("[]")
	}
	if benchmark {
		cacheResult := "miss"
		if hit {
			cacheResult = "hit"
		}
		w.Header().Set("X-Gredice-Weather-Engine", "native")
		w.Header().Set("X-Gredice-Weather-Redis", cacheResult)
		w.Header().Set("X-Gredice-Weather-Upstream", upstream)
		w.Header().Set("Server-Timing", fmt.Sprintf("weather;dur=%.2f", time.Since(start).Seconds()*1000))
	}
	w.Header().Set("Cache-Control", weatherCacheControl)
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

func GET(w http.ResponseWriter, r *http.Request)  { serveForecast(w, r) }
func HEAD(w http.ResponseWriter, r *http.Request) { serveForecast(w, r) }

func OPTIONS(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.WriteHeader(http.StatusNoContent)
}
