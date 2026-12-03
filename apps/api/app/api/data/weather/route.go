package route

import (
	"context"
	"encoding/json"
	"log"
	"net/http"
	"time"

	"gredice.local/api/internal/weatherforecast"
)

const weatherCacheControl = "public, max-age=300, s-maxage=300, stale-while-revalidate=60"

var forecastCache = weatherforecast.NewForecastCacheFromEnvironment()
var forecastClient = &http.Client{Timeout: 5 * time.Second}

func serveForecast(w http.ResponseWriter, r *http.Request) {
	// The guarded legacy probe is rewritten before this route. Reject unmatched
	// probes here too, including a query parameter with an empty value.
	if r.URL.Query().Has("weatherBenchmark") {
		w.Header().Set("Cache-Control", "private, no-store")
		notFound(w, r)
		return
	}
	weatherforecast.SetCORSHeaders(w.Header(), r)
	body, _, err := forecastCache.Load(r.Context(), weatherforecast.ForecastCacheKey, func(ctx context.Context) ([]byte, error) {
		forecast, err := weatherforecast.FetchForecast(ctx, forecastClient, weatherforecast.SourceURL(), time.Now())
		if err != nil {
			return nil, err
		}
		return json.Marshal(forecast)
	})
	if err != nil {
		log.Printf("Weather forecast unavailable: %v", err)
		body = []byte("[]")
	}
	w.Header().Set("Cache-Control", weatherCacheControl)
	w.Header().Set("Content-Type", "application/json")
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

func notFound(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
	w.WriteHeader(http.StatusNotFound)
	if r.Method != http.MethodHead {
		_, _ = w.Write([]byte("404 Not Found"))
	}
}

func GET(w http.ResponseWriter, r *http.Request)  { serveForecast(w, r) }
func HEAD(w http.ResponseWriter, r *http.Request) { serveForecast(w, r) }

func OPTIONS(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.WriteHeader(http.StatusNoContent)
}

func POST(w http.ResponseWriter, r *http.Request)   { notFound(w, r) }
func PUT(w http.ResponseWriter, r *http.Request)    { notFound(w, r) }
func PATCH(w http.ResponseWriter, r *http.Request)  { notFound(w, r) }
func DELETE(w http.ResponseWriter, r *http.Request) { notFound(w, r) }
