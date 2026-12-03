package weatherforecast

import (
	"encoding/xml"
	"errors"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // Keep Zagreb rules available in the hosted Go image.
	"unicode"
)

const (
	maxSourceAge         = 36 * time.Hour
	expiredForecastGrace = 3 * time.Hour
)

var (
	zagreb, zagrebErr = time.LoadLocation("Europe/Zagreb")
	forecastDate      = regexp.MustCompile(`^(\d{1,2})\.(\d{1,2})\.(\d{4})\.$`)
	issueDate         = regexp.MustCompile(`(\d{1,2})\.(\d{1,2})\.(\d{4})\.\s+u\s+(\d{1,2})(?::(\d{2}))?`)
	numberPrefix      = regexp.MustCompile(`^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?`)
	integerPrefix     = regexp.MustCompile(`^[+-]?\d+`)
	windCode          = regexp.MustCompile(`^([A-Z]+)(\d+)$`)
	windExpansions    = strings.NewReplacer(
		"ß", "SS",
		"ﬀ", "FF",
		"ﬁ", "FI",
		"ﬂ", "FL",
		"ﬃ", "FFI",
		"ﬄ", "FFL",
		"ﬅ", "ST",
		"ﬆ", "ST",
	)
)

type WeatherEntry struct {
	Time          int     `json:"time"`
	Temperature   float64 `json:"temperature"`
	Symbol        float64 `json:"symbol"`
	WindDirection *string `json:"windDirection"`
	WindStrength  int     `json:"windStrength"`
	Rain          float64 `json:"rain"`
}

type DayForecast struct {
	Date          string         `json:"date"`
	MinTemp       float64        `json:"minTemp"`
	MaxTemp       float64        `json:"maxTemp"`
	WindDirection *string        `json:"windDirection"`
	WindStrength  int            `json:"windStrength"`
	Entries       []WeatherEntry `json:"entries"`
	Symbol        float64        `json:"symbol"`
	Rain          *float64       `json:"rain"`
}

type sourceText struct {
	Text       string     `xml:",chardata"`
	Attributes []xml.Attr `xml:",any,attr"`
	Children   []struct{} `xml:",any"`
}

type sourceEntry struct {
	Attributes  []xml.Attr   `xml:",any,attr"`
	Temperature []sourceText `xml:"t_2m"`
	Symbol      []sourceText `xml:"simbol"`
	Wind        []sourceText `xml:"vjetar"`
	Rain        []sourceText `xml:"oborina"`
}

type forecastXML struct {
	Issue []sourceText `xml:"izmjena"`
	City  struct {
		Entries []sourceEntry `xml:"dan"`
	} `xml:"grad"`
}

func jsSpace(r rune) bool {
	return r == '\uFEFF' || (unicode.IsSpace(r) && r != '\u0085')
}

func firstText(values []sourceText) (string, error) {
	if len(values) == 0 {
		return "", nil
	}
	first := values[0]
	if len(first.Attributes) > 0 || len(first.Children) > 0 {
		return "", errors.New("forecast entry contains a non-text value")
	}
	return strings.TrimFunc(first.Text, jsSpace), nil
}

func parseNumber(value string, prefix *regexp.Regexp) (float64, bool) {
	parsed, err := strconv.ParseFloat(prefix.FindString(strings.TrimFunc(value, jsSpace)), 64)
	if err != nil {
		return 0, false
	}
	if parsed == 0 {
		return 0, true // JSON.stringify normalizes negative zero.
	}
	return parsed, true
}

func parseWind(value string) (*string, int) {
	if value == "" {
		return nil, 0
	}
	match := windCode.FindStringSubmatch(strings.ToUpper(windExpansions.Replace(value)))
	if match == nil || match[1] == "C" {
		return nil, 0
	}
	direction := match[1]
	strength, valid := parseNumber(match[2], integerPrefix)
	if !valid {
		return &direction, 0
	}
	return &direction, int(math.Min(strength, 4))
}

func padDatePart(value string) string {
	if len(value) == 1 {
		return "0" + value
	}
	return value
}

func datePart(value string) int {
	// All input is made of at most four ASCII digits, or an optional empty minute.
	part, _ := strconv.Atoi(value)
	return part
}

func zagrebTime(year, month, day, hour, minute int) time.Time {
	if year < 100 {
		// The multi-argument JavaScript Date constructor treats 0–99 as 1900–1999.
		year += 1900
	}
	return time.Date(year, time.Month(month), day, hour, minute, 0, 0, zagreb)
}

func issueTime(issue []sourceText) (time.Time, bool) {
	if len(issue) == 0 {
		return time.Time{}, false
	}
	// Match the JavaScript whitespace set in the otherwise ASCII date text.
	text := strings.Map(func(r rune) rune {
		if jsSpace(r) {
			return ' '
		}
		return r
	}, issue[0].Text)
	match := issueDate.FindStringSubmatch(text)
	if match == nil {
		return time.Time{}, false
	}
	return zagrebTime(datePart(match[3]), datePart(match[2]), datePart(match[1]), datePart(match[4]), datePart(match[5])), true
}

func parseEntry(entry sourceEntry) (string, WeatherEntry, time.Time, error) {
	if len(entry.Attributes) == 0 {
		return "", WeatherEntry{}, time.Time{}, errors.New("forecast entry is missing its attributes")
	}
	var date, hour string
	for _, attribute := range entry.Attributes {
		if attribute.Name.Space == "" {
			switch attribute.Name.Local {
			case "datum":
				date = attribute.Value
			case "sat":
				hour = attribute.Value
			}
		}
	}
	temperature, err := firstText(entry.Temperature)
	if err != nil {
		return "", WeatherEntry{}, time.Time{}, err
	}
	symbol, err := firstText(entry.Symbol)
	if err != nil {
		return "", WeatherEntry{}, time.Time{}, err
	}
	rain, err := firstText(entry.Rain)
	if err != nil {
		return "", WeatherEntry{}, time.Time{}, err
	}
	wind, err := firstText(entry.Wind)
	if err != nil {
		return "", WeatherEntry{}, time.Time{}, err
	}
	dateValues := forecastDate.FindStringSubmatch(strings.TrimFunc(date, jsSpace))
	timeOfDay, validTime := parseNumber(hour, integerPrefix)
	heat, validTemperature := parseNumber(temperature, numberPrefix)
	symbolNumber, validSymbol := parseNumber(symbol, integerPrefix)
	if dateValues == nil || !validTime || timeOfDay < 0 || timeOfDay > 23 || !validTemperature || !validSymbol {
		return "", WeatherEntry{}, time.Time{}, nil
	}
	point := WeatherEntry{
		Time:        int(timeOfDay),
		Temperature: heat,
		Symbol:      symbolNumber,
	}
	point.Rain, _ = parseNumber(rain, numberPrefix)
	point.WindDirection, point.WindStrength = parseWind(wind)
	day, month, year := dateValues[1], dateValues[2], dateValues[3]
	var instant time.Time
	if datePart(day) != 0 && datePart(month) != 0 && datePart(year) != 0 {
		instant = zagrebTime(datePart(year), datePart(month), datePart(day), point.Time, 0)
	}
	return year + "-" + padDatePart(month) + "-" + padDatePart(day), point, instant, nil
}

func roundRain(sum float64) *float64 {
	scaled := sum * 10
	if math.IsInf(scaled, 0) || math.IsNaN(scaled) {
		return nil
	}
	rounded := math.Floor(scaled)
	if scaled-rounded >= 0.5 {
		rounded++
	}
	if rounded == 0 {
		return new(float64)
	}
	value := rounded / 10
	return &value
}

func parseCompactForecast(compact []byte, now time.Time) ([]DayForecast, error) {
	if zagrebErr != nil {
		return nil, zagrebErr
	}
	var forecast forecastXML
	if err := xml.Unmarshal(compact, &forecast); err != nil {
		return nil, err
	}
	days := make(map[string]*DayForecast)
	var latest time.Time
	for _, entry := range forecast.City.Entries {
		date, point, instant, err := parseEntry(entry)
		if err != nil {
			return nil, err
		}
		if date == "" {
			continue
		}
		if !instant.IsZero() && (latest.IsZero() || instant.After(latest)) {
			latest = instant
		}
		day := days[date]
		if day == nil {
			day = &DayForecast{
				Date:          date,
				MinTemp:       point.Temperature,
				MaxTemp:       point.Temperature,
				WindDirection: point.WindDirection,
				WindStrength:  point.WindStrength,
				Symbol:        point.Symbol,
				Rain:          new(float64),
			}
			days[date] = day
		}
		day.MinTemp = min(day.MinTemp, point.Temperature)
		day.MaxTemp = max(day.MaxTemp, point.Temperature)
		*day.Rain += point.Rain
		if point.WindStrength > day.WindStrength {
			day.WindDirection = point.WindDirection
			day.WindStrength = point.WindStrength
		}
		day.Entries = append(day.Entries, point)
	}
	if len(days) == 0 {
		return nil, errors.New("no usable Bjelovar forecast entries found")
	}
	if issuedAt, found := issueTime(forecast.Issue); found && now.Sub(issuedAt) > maxSourceAge {
		return nil, errors.New("DHMZ forecast feed is stale")
	}
	if latest.IsZero() || latest.Before(now.Add(-expiredForecastGrace)) {
		return nil, errors.New("DHMZ forecast feed does not contain current data")
	}
	output := make([]DayForecast, 0, len(days))
	for _, day := range days {
		slices.SortStableFunc(day.Entries, func(a, b WeatherEntry) int { return a.Time - b.Time })
		day.Rain = roundRain(*day.Rain)
		output = append(output, *day)
	}
	slices.SortFunc(output, func(a, b DayForecast) int { return strings.Compare(a.Date, b.Date) })
	return output, nil
}
