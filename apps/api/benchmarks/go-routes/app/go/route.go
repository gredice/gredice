package route

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"sync"
	"time"

	"gredice.local/api/benchmarks/go-routes/internal/workloads"
)

var fixtures = sync.OnceValues(func() (*workloads.Fixtures, error) {
	return workloads.NewFixtures(os.Getenv("GREDICE_BENCH_FORECAST"), os.Getenv("GREDICE_BENCH_FORECAST_CLOCK"))
})

func GET(w http.ResponseWriter, r *http.Request) {
	data, err := fixtures()
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	startedAt := time.Now()
	result, err := data.Run(r.URL.Query().Get("workload"))
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Server-Timing", fmt.Sprintf("workload;dur=%.3f", float64(time.Since(startedAt).Microseconds())/1000))
	_ = json.NewEncoder(w).Encode(result)
}
