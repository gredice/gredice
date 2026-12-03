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

var historyPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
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

type historyRange struct {
	From *string `json:"from"`
	To   *string `json:"to"`
}

func formatTimestamp(timestamp *time.Time) *string {
	if timestamp == nil {
		return nil
	}
	value := timestamp.UTC().Format("2006-01-02T15:04:05.000Z")
	return &value
}

func loadRange(ctx context.Context) (historyRange, error) {
	pool, err := historyPool()
	if err != nil {
		return historyRange{}, err
	}
	var from, to *time.Time
	err = pool.QueryRow(ctx, `SELECT min(recorded_at), max(recorded_at) FROM weather_history`, pgx.QueryExecModeExec).Scan(&from, &to)
	if err != nil {
		return historyRange{}, err
	}
	return historyRange{From: formatTimestamp(from), To: formatTimestamp(to)}, nil
}

func serveHistoryRange(w http.ResponseWriter, r *http.Request, load func(context.Context) (historyRange, error)) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	bounds, err := load(r.Context())
	if err != nil {
		log.Printf("Weather history range unavailable: %v", err)
		w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
		w.WriteHeader(http.StatusInternalServerError)
		if r.Method != http.MethodHead {
			_, _ = w.Write([]byte("Internal Server Error"))
		}
		return
	}
	body, err := json.Marshal(bounds)
	if err != nil {
		http.Error(w, "Internal Server Error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", weatherforecast.WeatherShortTermCacheControl)
	if r.Method != http.MethodHead {
		_, _ = w.Write(body)
	}
}

func GET(w http.ResponseWriter, r *http.Request)  { serveHistoryRange(w, r, loadRange) }
func HEAD(w http.ResponseWriter, r *http.Request) { serveHistoryRange(w, r, loadRange) }

func OPTIONS(w http.ResponseWriter, r *http.Request) {
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.WriteHeader(http.StatusNoContent)
}

func POST(w http.ResponseWriter, r *http.Request)   { weatherforecast.WriteNotFound(w, r) }
func PUT(w http.ResponseWriter, r *http.Request)    { weatherforecast.WriteNotFound(w, r) }
func PATCH(w http.ResponseWriter, r *http.Request)  { weatherforecast.WriteNotFound(w, r) }
func DELETE(w http.ResponseWriter, r *http.Request) { weatherforecast.WriteNotFound(w, r) }
