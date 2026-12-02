package workloads

import (
	"encoding/xml"
	"errors"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata"

	"gredice.local/api/internal/weatherforecast"
)

var zagreb = mustLoadZagreb()

func mustLoadZagreb() *time.Location {
	location, err := time.LoadLocation("Europe/Zagreb")
	if err != nil {
		panic(err)
	}
	return location
}

type point struct {
	Time          int     `json:"time"`
	Temperature   float64 `json:"temperature"`
	Symbol        int     `json:"symbol"`
	WindDirection *string `json:"windDirection"`
	WindStrength  int     `json:"windStrength"`
	Rain          float64 `json:"rain"`
}

type forecastDay struct {
	Date          string  `json:"date"`
	MinTemp       float64 `json:"minTemp"`
	MaxTemp       float64 `json:"maxTemp"`
	Symbol        int     `json:"symbol"`
	WindDirection *string `json:"windDirection"`
	WindStrength  int     `json:"windStrength"`
	Rain          float64 `json:"rain"`
	Entries       []point `json:"entries"`
}

type xmlEntry struct {
	Date        string   `xml:"datum,attr"`
	Hour        string   `xml:"sat,attr"`
	Temperature []string `xml:"t_2m"`
	Symbol      []string `xml:"simbol"`
	Wind        []string `xml:"vjetar"`
	Rain        []string `xml:"oborina"`
}

var (
	forecastDate = regexp.MustCompile(`^(\d{1,2})\.(\d{1,2})\.(\d{4})\.$`)
	issueDate    = regexp.MustCompile(`(\d{1,2})\.(\d{1,2})\.(\d{4})\.\s+u\s+(\d{1,2})(?::(\d{2}))?`)
	windSymbol   = regexp.MustCompile(`^([A-Z]+)(\d+)$`)
	intPrefix    = regexp.MustCompile(`^[+-]?\d+`)
	floatPrefix  = regexp.MustCompile(`^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`)
)

func atoi(s string) int {
	value, _ := strconv.Atoi(s)
	return value
}

func firstText(values []string) string {
	if len(values) == 0 {
		return ""
	}
	return strings.TrimSpace(values[0])
}

func parseInt(s string) (int, error) {
	return strconv.Atoi(intPrefix.FindString(strings.TrimSpace(s)))
}

func parseFloat(s string) (float64, error) {
	return strconv.ParseFloat(floatPrefix.FindString(s), 64)
}

func dateInZagreb(year, month, day, hour, minute int) time.Time {
	return time.Date(year, time.Month(month), day, hour, minute, 0, 0, zagreb)
}

func parseIssueTime(text string) time.Time {
	parts := issueDate.FindStringSubmatch(text)
	if parts == nil {
		return time.Time{}
	}
	return dateInZagreb(atoi(parts[3]), atoi(parts[2]), atoi(parts[1]), atoi(parts[4]), atoi(parts[5]))
}

func selectForecastXML(raw []byte) ([]xmlEntry, time.Time, error) {
	compact, err := weatherforecast.CompactBjelovarXML(raw)
	if err != nil {
		return nil, time.Time{}, err
	}
	var root struct {
		Issue string `xml:"izmjena"`
		City  struct {
			Entries []xmlEntry `xml:"dan"`
		} `xml:"grad"`
	}
	if err := xml.Unmarshal(compact, &root); err != nil {
		return nil, time.Time{}, err
	}
	return root.City.Entries, parseIssueTime(root.Issue), nil
}

func parseForecast(raw []byte, now time.Time) ([]forecastDay, error) {
	entries, issuedAt, err := selectForecastXML(raw)
	if err != nil {
		return nil, err
	}
	byDate := make(map[string]*forecastDay)
	var latest time.Time
	for _, entry := range entries {
		parts := forecastDate.FindStringSubmatch(strings.TrimSpace(entry.Date))
		hour, hourErr := parseInt(entry.Hour)
		symbol, symbolErr := parseInt(firstText(entry.Symbol))
		temperature, tempErr := parseFloat(firstText(entry.Temperature))
		if parts == nil || hourErr != nil || hour < 0 || hour > 23 || symbolErr != nil || tempErr != nil {
			continue
		}

		year, month, day := atoi(parts[3]), atoi(parts[2]), atoi(parts[1])
		date := parts[3] + "-" + pad2(parts[2]) + "-" + pad2(parts[1])
		at := dateInZagreb(year, month, day, hour, 0)
		if at.After(latest) {
			latest = at
		}

		rain, err := parseFloat(firstText(entry.Rain))
		if err != nil {
			rain = 0
		}
		var direction *string
		strength := 0
		wind := windSymbol.FindStringSubmatch(strings.ToUpper(firstText(entry.Wind)))
		if wind != nil && wind[1] != "C" {
			direction = &wind[1]
			strength = min(atoi(wind[2]), 4)
		}
		value := point{hour, temperature, symbol, direction, strength, rain}
		daily := byDate[date]
		if daily == nil {
			daily = &forecastDay{Date: date, MinTemp: temperature, MaxTemp: temperature, Symbol: symbol, WindDirection: direction, WindStrength: strength}
			byDate[date] = daily
		}
		daily.MinTemp = min(daily.MinTemp, temperature)
		daily.MaxTemp = max(daily.MaxTemp, temperature)
		daily.Rain += rain
		if strength > daily.WindStrength {
			daily.WindDirection = direction
			daily.WindStrength = strength
		}
		daily.Entries = append(daily.Entries, value)
	}

	if len(byDate) == 0 {
		return nil, errors.New("no usable Bjelovar forecast entries found")
	}
	if !issuedAt.IsZero() && now.Sub(issuedAt) > 36*time.Hour {
		return nil, errors.New("DHMZ forecast feed is stale")
	}
	if latest.Before(now.Add(-3 * time.Hour)) {
		return nil, errors.New("DHMZ forecast feed does not contain current data")
	}

	forecast := make([]forecastDay, 0, len(byDate))
	for _, day := range byDate {
		day.Rain = math.Floor(day.Rain*10+0.5) / 10
		slices.SortStableFunc(day.Entries, func(a, b point) int { return a.Time - b.Time })
		forecast = append(forecast, *day)
	}
	slices.SortFunc(forecast, func(a, b forecastDay) int { return strings.Compare(a.Date, b.Date) })
	return forecast, nil
}

func pad2(value string) string {
	if len(value) == 1 {
		return "0" + value
	}
	return value
}

func closestEntry(forecast []forecastDay, now time.Time, maxDistance time.Duration) *point {
	var closest *point
	bestDistance := time.Duration(math.MaxInt64)
	for _, day := range forecast {
		year, month, date := atoi(day.Date[:4]), atoi(day.Date[5:7]), atoi(day.Date[8:10])
		for _, entry := range day.Entries {
			difference := dateInZagreb(year, month, date, entry.Time, 0).Sub(now).Abs()
			if difference < bestDistance && difference <= maxDistance {
				bestDistance = difference
				closest = &entry
			}
		}
	}
	return closest
}
