package weatherforecast

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/errgroup"
)

//go:embed now_farm.sql
var nowFarmSQL string

type WeatherFarmDB interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}

type weatherFarm struct {
	latitude, longitude, snow float64
}

type weatherEffects struct {
	Cloudy   float64 `json:"cloudy"`
	Rainy    float64 `json:"rainy"`
	Snowy    float64 `json:"snowy"`
	Foggy    float64 `json:"foggy"`
	Thundery float64 `json:"thundery"`
}

var symbolEffects = map[int]weatherEffects{
	2: {Cloudy: .2}, 3: {Cloudy: .4}, 4: {Cloudy: .6}, 5: {Cloudy: .33}, 6: {Cloudy: .66},
	7: {Cloudy: .66, Foggy: .66}, 8: {Foggy: 1}, 9: {Cloudy: .33, Foggy: .66}, 10: {Foggy: 1},
	11: {Cloudy: .66, Foggy: .66}, 12: {Cloudy: .66, Rainy: .33}, 13: {Cloudy: .66, Rainy: .66},
	14: {Cloudy: .66, Rainy: 1}, 15: {Cloudy: .66, Thundery: 1}, 16: {Cloudy: .66, Thundery: 1, Rainy: .33},
	17: {Cloudy: .66, Thundery: 1, Rainy: .66}, 18: {Cloudy: .66, Thundery: 1, Rainy: 1},
	19: {Cloudy: .66, Snowy: .33, Rainy: .33}, 20: {Cloudy: .66, Snowy: .66, Rainy: .66},
	21: {Cloudy: .66, Snowy: 1, Rainy: 1}, 22: {Cloudy: .66, Snowy: .33}, 23: {Cloudy: .66, Snowy: .66},
	24: {Cloudy: .66, Snowy: 1}, 25: {Cloudy: .66, Snowy: .33, Thundery: 1},
	26: {Cloudy: 1, Rainy: .33}, 27: {Cloudy: 1, Rainy: .66}, 28: {Cloudy: 1, Rainy: 1},
	29: {Cloudy: 1, Thundery: 1}, 30: {Cloudy: 1, Rainy: .33, Thundery: 1}, 31: {Cloudy: 1, Rainy: .66, Thundery: 1},
	32: {Cloudy: 1, Rainy: 1, Thundery: 1}, 33: {Cloudy: 1, Snowy: .33, Rainy: .33},
	34: {Cloudy: 1, Snowy: .66, Rainy: .66}, 35: {Cloudy: 1, Snowy: 1, Rainy: 1},
	36: {Cloudy: 1, Snowy: .33}, 37: {Cloudy: 1, Snowy: .66}, 38: {Cloudy: 1, Snowy: 1},
	39: {Cloudy: .66, Rainy: .33, Foggy: .66}, 40: {Cloudy: .66, Snowy: .33, Foggy: .66},
	41: {Cloudy: 1, Snowy: .33, Foggy: .66}, 42: {Cloudy: 1, Rainy: .33, Foggy: .66},
}

type CurrentWeather struct {
	Symbol              *float64 `json:"symbol"`
	Temperature         *float64 `json:"temperature"`
	MeasuredTemperature *float64 `json:"measuredTemperature"`
	Rain                float64  `json:"rain"`
	WindDirection       *string  `json:"windDirection"`
	WindSpeed           int      `json:"windSpeed"`
	SnowAccumulation    *float64 `json:"snowAccumulation"`
	weatherEffects
	Source  string  `json:"source"`
	IsStale bool    `json:"isStale"`
	Alerts  []Alert `json:"alerts"`
}

var alertRegions = []struct {
	code     string
	lat, lon float64
}{
	{"HR001", 44.04, 16.2}, {"HR002", 45.81, 16}, {"HR003", 45.49, 15.55},
	{"HR004", 44.55, 15.37}, {"HR005", 45.55, 18.7}, {"HR006", 45.33, 14.45},
	{"HR007", 42.65, 18.09}, {"HR008", 43.51, 16.44},
}

func farmRegion(farm *weatherFarm) string {
	if override := strings.TrimFunc(os.Getenv("GREDICE_WEATHER_ALERT_REGION_CODE"), jsSpace); override != "" {
		return strings.ToUpper(override)
	}
	if farm == nil {
		return "HR002"
	}
	code, shortest := alertRegions[0].code, math.Inf(1)
	scale := math.Cos(farm.latitude * math.Pi / 180)
	for _, region := range alertRegions {
		lat, lon := farm.latitude-region.lat, (farm.longitude-region.lon)*scale
		if distance := lat*lat + lon*lon; distance < shortest {
			shortest, code = distance, region.code
		}
	}
	return code
}

func readWeatherFarm(ctx context.Context, db WeatherFarmDB, id string) (*weatherFarm, error) {
	var lat, lon, snow string
	err := db.QueryRow(ctx, nowFarmSQL, pgx.QueryExecModeExec, id).Scan(&lat, &lon, &snow)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	latitude, _ := strconv.ParseFloat(lat, 64)
	longitude, _ := strconv.ParseFloat(lon, 64)
	accumulation, _ := strconv.ParseFloat(snow, 64)
	return &weatherFarm{latitude, longitude, accumulation}, nil
}

func closestWeatherEntry(forecast []DayForecast, now time.Time) *WeatherEntry {
	var closest *WeatherEntry
	var distance time.Duration = math.MaxInt64
	for _, day := range forecast {
		parts := strings.Split(day.Date, "-")
		if len(parts) != 3 {
			continue
		}
		year, yearErr := strconv.Atoi(parts[0])
		month, monthErr := strconv.Atoi(parts[1])
		number, dayErr := strconv.Atoi(parts[2])
		if yearErr != nil || monthErr != nil || dayErr != nil {
			continue
		}
		for i := range day.Entries {
			entry := &day.Entries[i]
			diff := now.Sub(zagrebTime(year, month, number, entry.Time, 0)).Abs()
			if diff < distance {
				distance, closest = diff, entry
			}
		}
	}
	return closest
}

func currentCacheControl(alerts []Alert, complete bool, now time.Time) string {
	if !complete {
		return "no-store"
	}
	if len(alerts) == 0 {
		return WeatherShortTermCacheControl
	}
	seconds := 300
	for _, alert := range alerts {
		expires, _ := parseAlertTime(alert.Expires)
		seconds = min(seconds, max(0, int(expires.Sub(now).Seconds())))
	}
	return fmt.Sprintf("public, max-age=%d, s-maxage=%d, must-revalidate", seconds, seconds)
}

func ReadCurrentWeather(ctx context.Context, db WeatherFarmDB, client *http.Client, forecasts, alertsCache *ForecastCache, id string) (CurrentWeather, string, error) {
	var forecast []DayForecast
	var alerts []Alert
	var complete bool
	var farm *weatherFarm
	var group errgroup.Group
	group.Go(func() error {
		raw, _, err := forecasts.Load(ctx, ForecastCacheKey, func(loadContext context.Context) ([]byte, error) {
			data, err := FetchForecast(loadContext, client, SourceURL(), time.Now())
			if err != nil {
				return nil, err
			}
			return json.Marshal(data)
		})
		if err == nil {
			err = json.Unmarshal(raw, &forecast)
		}
		if err != nil {
			log.Printf("Current weather forecast unavailable (%T)", err)
		}
		return nil
	})
	group.Go(func() error {
		alerts, complete = ReadAlerts(ctx, client, alertsCache)
		if !complete {
			log.Print("Current weather alert feed incomplete")
		}
		return nil
	})
	group.Go(func() error {
		var err error
		farm, err = readWeatherFarm(ctx, db, id)
		return err
	})
	if err := group.Wait(); err != nil {
		return CurrentWeather{}, "", err
	}
	now := time.Now()
	snow := new(0.0)
	if farm != nil {
		snow = &farm.snow
		if math.IsNaN(*snow) || math.IsInf(*snow, 0) {
			snow = nil
		}
	}
	relevant := filterAlerts(alerts, farmRegion(farm), now)
	entry := closestWeatherEntry(forecast, now)
	cacheControl := currentCacheControl(relevant, complete && entry != nil, now)
	if entry == nil {
		return CurrentWeather{
			Source: "fallback", IsStale: true, SnowAccumulation: snow,
			weatherEffects: weatherEffects{Cloudy: .2}, Alerts: relevant,
		}, cacheControl, nil
	}
	return CurrentWeather{
		Source: "forecast", Symbol: &entry.Symbol, Temperature: &entry.Temperature, Rain: entry.Rain,
		WindDirection: entry.WindDirection, WindSpeed: entry.WindStrength, SnowAccumulation: snow,
		weatherEffects: symbolEffects[int(entry.Symbol)], Alerts: relevant,
	}, cacheControl, nil
}
