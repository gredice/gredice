package route

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestDecodeCounts(t *testing.T) {
	want := plantStatistics{TotalPlants: 49, TotalPlantSorts: 122, TotalPlantedPlants: 866}
	if got, err := decodeCounts([]byte(`[49,122,866]`)); err != nil || got != want {
		t.Fatalf("decodeCounts = %+v, %v; want %+v", got, err, want)
	}
	for _, invalid := range []string{`[]`, `[0,0,0,0]`, `[null,1,1]`, `[1.5,1,1]`, `[1,-1,1]`} {
		if _, err := decodeCounts([]byte(invalid)); err == nil {
			t.Errorf("decodeCounts accepted %s", invalid)
		}
	}
}

func TestServeStatistics(t *testing.T) {
	tests := []struct {
		name        string
		method      string
		hit         bool
		loadError   error
		wantStatus  int
		wantTiming  string
		wantContent string
	}{
		{
			name: "cached GET", method: http.MethodGet, hit: true, wantStatus: http.StatusOK,
			wantTiming: "plant-statistics-cache;desc=hit", wantContent: `{"totalPlants":49,"totalPlantSorts":122,"totalPlantedPlants":866}`,
		},
		{
			name: "uncached HEAD", method: http.MethodHead, wantStatus: http.StatusOK,
			wantTiming: "plant-statistics-cache;desc=miss",
		},
		{
			name: "database failure", method: http.MethodGet, loadError: errors.New("internal error"),
			wantStatus: http.StatusInternalServerError, wantContent: `{"error":"Failed to fetch plant statistics"}`,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(test.method, "/api/data/statistics/plants", nil)
			request.Header.Set("Origin", "https://www.gredice.com")
			recorder := httptest.NewRecorder()
			serveStatistics(recorder, request, func(context.Context) (plantStatistics, bool, error) {
				return plantStatistics{TotalPlants: 49, TotalPlantSorts: 122, TotalPlantedPlants: 866}, test.hit, test.loadError
			})
			if recorder.Code != test.wantStatus || strings.TrimSpace(recorder.Body.String()) != test.wantContent {
				t.Fatalf("response = %d %q; want %d %q", recorder.Code, recorder.Body.String(), test.wantStatus, test.wantContent)
			}
			if got := recorder.Header().Get("Server-Timing"); got != test.wantTiming {
				t.Errorf("Server-Timing = %q; want %q", got, test.wantTiming)
			}
			if recorder.Header().Get("Content-Type") != "application/json" || recorder.Header().Get("Access-Control-Allow-Origin") != "https://www.gredice.com" {
				t.Errorf("unexpected response headers: %v", recorder.Header())
			}
		})
	}
}
