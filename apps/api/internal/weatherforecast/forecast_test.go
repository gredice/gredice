package weatherforecast

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestForecastJSONMatchesTypeScript(t *testing.T) {
	// Both DHMZ shapes and the edge cases were evaluated with the existing
	// parseBjelovarForecastXml function under TZ=UTC, as on the hosted runtime.
	fixtureJSON, err := os.ReadFile("testdata/forecast-parity.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Name string
		XML  string
		Now  time.Time
		Want json.RawMessage
	}
	if err := json.Unmarshal(fixtureJSON, &cases); err != nil {
		t.Fatal(err)
	}
	for _, test := range cases {
		t.Run(test.Name, func(t *testing.T) {
			compact, err := CompactBjelovarXML([]byte(test.XML))
			var forecast []DayForecast
			if err == nil {
				forecast, err = parseCompactForecast(compact, test.Now)
			}
			if bytes.Equal(test.Want, []byte("null")) {
				if err == nil {
					t.Fatal("expected the forecast to be rejected")
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			data, err := json.Marshal(forecast)
			if err != nil {
				t.Fatal(err)
			}
			var expected bytes.Buffer
			if err := json.Compact(&expected, test.Want); err != nil {
				t.Fatal(err)
			}
			if !bytes.Equal(data, expected.Bytes()) {
				t.Fatalf("got %s\nwant %s", data, &expected)
			}
		})
	}
}

func TestForecastFetchRejectsUpstreamErrorsAndLargeFeeds(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/large" {
			w.Header().Set("Content-Length", "17000000")
			w.WriteHeader(http.StatusOK)
			return
		}
		http.Error(w, "unavailable", http.StatusServiceUnavailable)
	}))
	defer server.Close()
	for _, test := range []struct {
		path string
		want string
	}{
		{"/large", "too large"},
		{"/unavailable", "did not succeed"},
	} {
		if _, err := FetchCompactForecast(t.Context(), server.Client(), server.URL+test.path); err == nil || !strings.Contains(err.Error(), test.want) {
			t.Errorf("%s returned %v, want %q", test.path, err, test.want)
		}
	}
	canceled, cancel := context.WithCancel(t.Context())
	cancel()
	if _, err := FetchCompactForecast(canceled, server.Client(), server.URL); !errors.Is(err, context.Canceled) {
		t.Fatalf("got %v, want canceled", err)
	}
}

func TestSourceURLAcceptsOnlyLoopbackTestOverrides(t *testing.T) {
	for _, test := range []struct {
		mode, override, want string
	}{
		{"", "http://localhost:3000/feed", DHMZForecastURL},
		{"1", "http://localhost:3000/feed?recorded=true", "http://localhost:3000/feed?recorded=true"},
		{"1", "http://127.0.0.1/feed", "http://127.0.0.1/feed"},
		{"1", "http://[::1]:3000/feed", "http://[::1]:3000/feed"},
		{"1", "https://localhost/feed", DHMZForecastURL},
		{"1", "http://weather.example/feed", DHMZForecastURL},
		{"1", "http://account:secret@localhost/feed", DHMZForecastURL},
		{"1", "http://localhost/feed#untrusted", DHMZForecastURL},
	} {
		t.Setenv("TEST_ENV", test.mode)
		t.Setenv("GREDICE_WEATHER_TEST_SOURCE_URL", test.override)
		if got := SourceURL(); got != test.want {
			t.Errorf("got %q, want %q", got, test.want)
		}
	}
}
