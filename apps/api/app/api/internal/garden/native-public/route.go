package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net/http"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/publicgarden"
	"gredice.local/api/internal/weatherforecast"
)

var gardenPool = sync.OnceValues(func() (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(os.Getenv("POSTGRES_URL"))
	if err != nil {
		return nil, errors.New("invalid database configuration")
	}
	return pgxpool.NewWithConfig(context.Background(), config)
})

var decimalPrefix = regexp.MustCompile(`^[+-]?[0-9]+`)

func readScene(ctx context.Context, id int) (publicgarden.Scene, error) {
	pool, err := gardenPool()
	if err != nil {
		return publicgarden.Scene{}, err
	}
	return publicgarden.Read(ctx, pool, id)
}

func GET(w http.ResponseWriter, r *http.Request) {
	serveScene(w, r, readScene)
}

func HEAD(w http.ResponseWriter, r *http.Request) {
	serveScene(w, r, readScene)
}

func OPTIONS(w http.ResponseWriter, r *http.Request) {
	if !allowScene(r) {
		weatherforecast.WriteNotFound(w, r)
		return
	}
	weatherforecast.SetCORSHeaders(w.Header(), r)
	w.WriteHeader(http.StatusNoContent)
}

func allowScene(r *http.Request) bool {
	if os.Getenv("GREDICE_PUBLIC_GARDEN_NATIVE") == "1" {
		return true
	}
	if os.Getenv("TEST_ENV") != "1" && os.Getenv("VERCEL_ENV") != "preview" {
		return false
	}
	token := os.Getenv("GREDICE_GARDEN_BEDS_BENCHMARK_SECRET")
	return len(token) >= 32 && subtle.ConstantTimeCompare([]byte(token), []byte(r.Header.Get("X-Gredice-Garden-Beds-Benchmark-Token"))) == 1
}

func serveScene(w http.ResponseWriter, r *http.Request, read func(context.Context, int) (publicgarden.Scene, error)) {
	if !allowScene(r) {
		weatherforecast.WriteNotFound(w, r)
		return
	}
	weatherforecast.SetCORSHeaders(w.Header(), r)
	part := r.URL.Query().Get("gardenId")
	id, err := strconv.ParseInt(decimalPrefix.FindString(strings.TrimSpace(part)), 10, 32)
	if err != nil || id < 1 {
		writeJSON(w, r, http.StatusBadRequest, map[string]string{"error": "Invalid garden ID"})
		return
	}
	started := time.Now()
	scene, err := read(r.Context(), int(id))
	if errors.Is(err, publicgarden.ErrNotFound) {
		writeJSON(w, r, http.StatusNotFound, map[string]string{"error": "Garden not found"})
		return
	}
	if err != nil {
		var pgError *pgconn.PgError
		if errors.As(err, &pgError) {
			log.Printf("native public garden read failed for %d (%s)", id, pgError.Code)
		} else {
			log.Printf("native public garden read failed for %d (%T)", id, err)
		}
		writeJSON(w, r, http.StatusInternalServerError, map[string]string{"error": "Internal Server Error"})
		return
	}

	w.Header().Set("Server-Timing", fmt.Sprintf("garden-raised-beds;dur=%.2f;desc=NativeGo, garden-scene-native;dur=%.2f",
		float64(scene.RaisedBedsDuration.Microseconds())/1000, float64(time.Since(started).Microseconds())/1000))
	writeJSON(w, r, http.StatusOK, scene)
}

func writeJSON(w http.ResponseWriter, r *http.Request, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if r.Method != http.MethodHead {
		_ = json.NewEncoder(w).Encode(value)
	}
}
