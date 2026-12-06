package route

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCurrentWeatherAllowsHostedRequests(t *testing.T) {
	request := httptest.NewRequest(http.MethodGet, "/api/data/weather/now", nil)
	t.Setenv("TEST_ENV", "")
	for _, environment := range []string{"production", "preview"} {
		t.Setenv("VERCEL_ENV", environment)
		if !allowCurrentWeather(request) {
			t.Errorf("current weather should accept public requests in %s", environment)
		}
	}
	t.Setenv("VERCEL_ENV", "")
	if allowCurrentWeather(request) {
		t.Error("internal local route should require the benchmark token")
	}
}
