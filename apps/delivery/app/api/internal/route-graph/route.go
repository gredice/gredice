package route

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"time"

	"gredice.local/delivery/internal/routegraph"
)

func POST(w http.ResponseWriter, r *http.Request) {
	secret := os.Getenv("GREDICE_DELIVERY_GO_SECRET")
	if os.Getenv("GREDICE_DELIVERY_GO") != "1" || len(secret) < 32 ||
		subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+secret)) != 1 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 128*1024))
	var input routegraph.Input
	if err := decoder.Decode(&input); err != nil {
		http.Error(w, "Invalid route graph", http.StatusBadRequest)
		return
	}
	var extra json.RawMessage
	if err := decoder.Decode(&extra); !errors.Is(err, io.EOF) {
		http.Error(w, "Invalid route graph", http.StatusBadRequest)
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 2*time.Second)
	defer cancel()
	result, err := routegraph.Solve(ctx, input)
	if err != nil {
		if ctx.Err() != nil {
			http.Error(w, "Route graph timed out", http.StatusServiceUnavailable)
			return
		}
		http.Error(w, "Invalid route graph", http.StatusBadRequest)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(result)
}
