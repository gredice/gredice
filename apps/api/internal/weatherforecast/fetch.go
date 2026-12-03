package weatherforecast

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"time"
)

const DHMZForecastURL = "https://meteo.hr/7d_graf_i_simboli.xml"
const sourceTimeout = 5 * time.Second

// SourceURL selects the DHMZ feed or the loopback fixture in test environments.
func SourceURL() string {
	if os.Getenv("TEST_ENV") == "1" {
		override, err := url.Parse(os.Getenv("GREDICE_WEATHER_TEST_SOURCE_URL"))
		if err == nil && override.Scheme == "http" && override.User == nil && override.Fragment == "" {
			switch override.Hostname() {
			case "localhost", "127.0.0.1", "::1":
				return override.String()
			}
		}
	}
	return DHMZForecastURL
}

// FetchCompactForecast retrieves and validates the bounded source feed.
func FetchCompactForecast(ctx context.Context, client *http.Client, source string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, sourceTimeout)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, source, nil)
	if err != nil {
		return nil, err
	}
	response, err := client.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, errors.New("weather upstream request did not succeed")
	}
	if response.ContentLength > MaxFeedBytes {
		return nil, errors.New("weather forecast is too large")
	}
	raw, err := io.ReadAll(io.LimitReader(response.Body, MaxFeedBytes+1))
	if err != nil {
		return nil, err
	}
	if len(raw) > MaxFeedBytes {
		return nil, errors.New("weather forecast is too large")
	}
	return CompactBjelovarXML(raw)
}

// FetchForecast returns the public forecast projection after validating freshness.
func FetchForecast(ctx context.Context, client *http.Client, source string, now time.Time) ([]DayForecast, error) {
	compact, err := FetchCompactForecast(ctx, client, source)
	if err != nil {
		return nil, err
	}
	return parseCompactForecast(compact, now)
}
