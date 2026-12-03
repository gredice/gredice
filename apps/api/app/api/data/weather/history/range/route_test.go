package route

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"gredice.local/api/internal/weatherforecast"
)

func TestHistoryRange(t *testing.T) {
	from := time.Date(2026, 12, 2, 1, 2, 3, 456789000, time.UTC)
	to := time.Date(2026, 12, 2, 12, 5, 6, 0, time.UTC)
	tests := []struct {
		name   string
		method string
		bounds historyRange
		body   string
	}{
		{
			name:   "timestamps with millisecond precision",
			method: http.MethodGet,
			bounds: historyRange{From: formatTimestamp(&from), To: formatTimestamp(&to)},
			body:   `{"from":"2026-12-02T01:02:03.456Z","to":"2026-12-02T12:05:06.000Z"}`,
		},
		{
			name:   "empty history",
			method: http.MethodGet,
			body:   `{"from":null,"to":null}`,
		},
		{
			name:   "head has no body",
			method: http.MethodHead,
		},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			req := httptest.NewRequest(test.method, "/api/data/weather/history/range", nil)
			req.Header.Set("Origin", "https://vrt.gredice.com")
			res := httptest.NewRecorder()
			serveHistoryRange(res, req, func(context.Context) (historyRange, error) {
				return test.bounds, nil
			})
			if res.Code != http.StatusOK || res.Body.String() != test.body {
				t.Fatalf("got HTTP %d %q, want 200 %q", res.Code, res.Body.String(), test.body)
			}
			if got := res.Header().Get("Access-Control-Allow-Origin"); got != "https://vrt.gredice.com" {
				t.Errorf("unexpected access-control-allow-origin %q", got)
			}
			if got := res.Header().Get("Cache-Control"); got != weatherforecast.WeatherShortTermCacheControl {
				t.Errorf("unexpected cache control %q", got)
			}
		})
	}
}
