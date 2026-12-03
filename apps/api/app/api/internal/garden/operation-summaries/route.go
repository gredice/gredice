package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"gredice.local/api/internal/gardenoperations"
)

const format = "scene-v1"

type sceneRequest struct {
	AccountID string `json:"accountId"`
	GardenID  int    `json:"gardenId"`
}

var scenePool = sync.OnceValues(func() (*pgxpool.Pool, error) {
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

func readSummaries(ctx context.Context, input sceneRequest) ([]gardenoperations.Summary, error) {
	pool, err := scenePool()
	if err != nil {
		return nil, err
	}
	return gardenoperations.Read(ctx, pool, input.AccountID, input.GardenID)
}

func serveOperationSummaries(w http.ResponseWriter, r *http.Request, secret string, read func(context.Context, sceneRequest) ([]gardenoperations.Summary, error)) {
	w.Header().Set("Cache-Control", "private, no-store")
	if len(secret) < 32 || subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+secret)) != 1 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}

	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2048))
	decoder.DisallowUnknownFields()
	var input sceneRequest
	if err := decoder.Decode(&input); err != nil ||
		decoder.Decode(new(any)) != io.EOF ||
		input.AccountID == "" || strings.ContainsRune(input.AccountID, 0) ||
		len(input.AccountID) > 256 || input.GardenID < 1 || input.GardenID > 2147483647 {
		http.Error(w, "Invalid garden operation scope", http.StatusBadRequest)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	items, err := read(ctx, input)
	if errors.Is(err, gardenoperations.ErrUnsupportedHistory) {
		http.Error(w, "Operation history requires the canonical reader", http.StatusConflict)
		return
	}
	if err != nil {
		log.Print("Garden operation summary database read failed")
		http.Error(w, "Garden operation summaries unavailable", http.StatusServiceUnavailable)
		return
	}
	if items == nil {
		items = []gardenoperations.Summary{}
	}

	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("X-Gredice-Garden-Operations", format)
	_ = json.NewEncoder(w).Encode(items)
}

func POST(w http.ResponseWriter, r *http.Request) {
	serveOperationSummaries(w, r, os.Getenv("GREDICE_GARDEN_OPERATIONS_GO_SECRET"), readSummaries)
}
