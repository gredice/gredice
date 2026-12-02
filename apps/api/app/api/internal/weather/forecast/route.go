package route

import (
	"crypto/subtle"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"time"

	"gredice.local/api/internal/weatherforecast"
)

const dhmzForecast = "https://meteo.hr/7d_graf_i_simboli.xml"

var forecastClient = &http.Client{Timeout: 5 * time.Second}

func forecastSource() string {
	if os.Getenv("TEST_ENV") == "1" {
		override, err := url.Parse(os.Getenv("GREDICE_WEATHER_TEST_SOURCE_URL"))
		if err == nil && override.Scheme == "http" && override.User == nil && override.Fragment == "" {
			switch override.Hostname() {
			case "localhost", "127.0.0.1", "::1":
				return override.String()
			}
		}
	}
	return dhmzForecast
}

func compactForecast(r *http.Request) ([]byte, error) {
	request, err := http.NewRequestWithContext(r.Context(), http.MethodGet, forecastSource(), nil)
	if err != nil {
		return nil, err
	}
	response, err := forecastClient.Do(request)
	if err != nil {
		return nil, err
	}
	defer response.Body.Close()
	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return nil, errors.New("weather upstream request did not succeed")
	}
	if response.ContentLength > weatherforecast.MaxFeedBytes {
		return nil, errors.New("weather forecast is too large")
	}
	raw, err := io.ReadAll(io.LimitReader(response.Body, weatherforecast.MaxFeedBytes+1))
	if err != nil {
		return nil, err
	}
	if len(raw) > weatherforecast.MaxFeedBytes {
		return nil, errors.New("weather forecast is too large")
	}
	return weatherforecast.CompactBjelovarXML(raw)
}

func GET(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	secret := os.Getenv("GREDICE_WEATHER_GO_SECRET")
	if os.Getenv("GREDICE_WEATHER_GO") != "1" || len(secret) < 32 ||
		subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+secret)) != 1 {
		http.Error(w, "Unauthorized", http.StatusUnauthorized)
		return
	}
	compact, err := compactForecast(r)
	if err != nil {
		http.Error(w, "Weather forecast unavailable", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", "application/xml; charset=utf-8")
	w.Header().Set("X-Gredice-Weather-Format", "compact-v1")
	_, _ = w.Write(compact)
}
