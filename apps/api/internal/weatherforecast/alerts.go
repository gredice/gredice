package weatherforecast

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"io"
	"math"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"
)

const alertBaseURL = "https://meteo.hr/upozorenja/"
const AlertTTLSeconds = 30 * 60

type alertGroup struct {
	day   string
	files []string
}

var alertGroups = []alertGroup{
	{"today", []string{"cap_hr_today.xml"}},
	{"tomorrow", []string{"cap_hr_tomorrow.xml", "cap_hr_tmorrow.xml"}},
	{"dayAfterTomorrow", []string{"cap_hr_day_after_tomorrow.xml"}},
}

type alertAwareness struct {
	ID    string  `json:"id"`
	Color *string `json:"color"`
	Label *string `json:"label"`
}

type alertType struct {
	ID    string `json:"id"`
	Label string `json:"label"`
}

type alertArea struct {
	Name       string `json:"name"`
	RegionCode string `json:"regionCode"`
}

type Alert struct {
	ID               string          `json:"id"`
	Source           string          `json:"source"`
	SourceURL        string          `json:"sourceUrl"`
	Language         string          `json:"language"`
	Event            string          `json:"event"`
	Description      string          `json:"description"`
	Instruction      *string         `json:"instruction"`
	Urgency          *string         `json:"urgency"`
	Severity         *string         `json:"severity"`
	Certainty        *string         `json:"certainty"`
	Onset            string          `json:"onset"`
	Expires          string          `json:"expires"`
	Sent             *string         `json:"sent"`
	SenderName       *string         `json:"senderName"`
	AwarenessLevel   *alertAwareness `json:"awarenessLevel"`
	AwarenessType    *alertType      `json:"awarenessType"`
	Area             alertArea       `json:"area"`
	DeduplicationKey string          `json:"deduplicationKey"`
}

type capParameter struct {
	Name  string `xml:"valueName"`
	Value string `xml:"value"`
}

type capArea struct {
	Name    string         `xml:"areaDesc"`
	Geocode []capParameter `xml:"geocode"`
}

type capInfo struct {
	Language    string         `xml:"language"`
	Event       string         `xml:"event"`
	Description string         `xml:"description"`
	Instruction string         `xml:"instruction"`
	Urgency     string         `xml:"urgency"`
	Severity    string         `xml:"severity"`
	Certainty   string         `xml:"certainty"`
	Onset       string         `xml:"onset"`
	Expires     string         `xml:"expires"`
	SenderName  string         `xml:"senderName"`
	Parameters  []capParameter `xml:"parameter"`
	Areas       []capArea      `xml:"area"`
}

var alertTypeLabels = map[string]string{
	"1": "vjetar", "2": "snijeg i poledica", "3": "grmljavinsku oluju", "4": "maglu",
	"5": "visoku temperaturu", "6": "nisku temperaturu", "7": "obalni dogadaj",
	"8": "opasnost od pozara", "9": "lavine", "10": "kisu", "11": "poplave",
	"12": "kisu i poplave", "13": "morsku grmljavinsku oluju",
}

func normalizedText(value string) string {
	return strings.Join(strings.FieldsFunc(value, jsSpace), " ")
}

func optionalText(value string) *string {
	if value = normalizedText(value); value == "" {
		return nil
	}
	return &value
}

func parameter(values []capParameter, name string) string {
	for _, item := range values {
		if item.Name == name {
			return normalizedText(item.Value)
		}
	}
	return ""
}

func awarenessParts(value string) [3]string {
	var parts [3]string
	for i, part := range strings.SplitN(value, ";", 4) {
		if i >= len(parts) {
			break
		}
		parts[i] = strings.TrimFunc(part, jsSpace)
	}
	return parts
}

func parseAlertTime(value string) (time.Time, bool) {
	for _, layout := range []string{
		time.RFC3339Nano, "2006-01-02 15:04:05Z07:00",
		"2006-01-02T15:04:05-0700", "2006-01-02 15:04:05-0700",
		"2006-01-02T15:04:05", "2006-01-02 15:04:05", "2006-01-02",
	} {
		if stamp, err := time.Parse(layout, value); err == nil {
			return stamp, true
		}
	}
	return time.Time{}, false
}

func parseCAP(data []byte, sourceURL string) ([]Alert, error) {
	var raw struct {
		XMLName    xml.Name  `xml:"alert"`
		Identifier string    `xml:"identifier"`
		Sent       string    `xml:"sent"`
		Info       []capInfo `xml:"info"`
	}
	if err := xml.Unmarshal(data, &raw); err != nil {
		return nil, err
	}
	identifier := normalizedText(raw.Identifier)
	if identifier == "" {
		identifier = sourceURL
	}
	alerts := make([]Alert, 0)
	for _, info := range raw.Info {
		onset, expires := normalizedText(info.Onset), normalizedText(info.Expires)
		if _, ok := parseAlertTime(onset); !ok {
			continue
		}
		if _, ok := parseAlertTime(expires); !ok {
			continue
		}
		level := awarenessParts(parameter(info.Parameters, "awareness_level"))
		kind := awarenessParts(parameter(info.Parameters, "awareness_type"))
		item := Alert{
			Source: "dhmz-cap", SourceURL: sourceURL, Language: normalizedText(info.Language),
			Event: normalizedText(info.Event), Description: normalizedText(info.Description),
			Instruction: optionalText(info.Instruction), Urgency: optionalText(info.Urgency),
			Severity: optionalText(info.Severity), Certainty: optionalText(info.Certainty),
			Onset: onset, Expires: expires, Sent: optionalText(raw.Sent), SenderName: optionalText(info.SenderName),
		}
		if item.Language == "" {
			item.Language = "unknown"
		}
		if level[0] != "" {
			item.AwarenessLevel = &alertAwareness{level[0], optionalText(level[1]), optionalText(level[2])}
		}
		if kind[0] != "" {
			label := kind[1]
			if label == "" {
				label = alertTypeLabels[kind[0]]
			}
			if label == "" {
				label = kind[0]
			}
			item.AwarenessType = &alertType{kind[0], label}
		}
		if item.Event == "" {
			item.Event = "Vremensko upozorenje"
			if item.AwarenessType != nil {
				label := alertTypeLabels[kind[0]]
				if label == "" {
					label = item.AwarenessType.Label
				}
				item.Event = "Upozorenje za " + label
			}
		}
		if item.Description == "" {
			item.Description = item.Event
		}
		typeKey := kind[0]
		if typeKey == "" {
			typeKey = item.Event
		}
		levelKey := level[0]
		if levelKey == "" {
			levelKey = normalizedText(info.Severity)
		}
		if levelKey == "" {
			levelKey = "unknown"
		}
		for _, area := range info.Areas {
			name, code := normalizedText(area.Name), parameter(area.Geocode, "EMMA_ID")
			if name == "" || code == "" {
				continue
			}
			item.Area = alertArea{name, code}
			item.ID = strings.Join([]string{identifier, item.Language, code, typeKey, onset, expires}, ":")
			item.DeduplicationKey = strings.Join([]string{code, typeKey, levelKey, onset, expires}, ":")
			alerts = append(alerts, item)
		}
	}
	if len(raw.Info) > 0 && len(alerts) == 0 {
		return nil, errors.New("DHMZ CAP feed contains no usable alert entries")
	}
	return alerts, nil
}

func alertRequestURL(file string) string {
	if os.Getenv("TEST_ENV") == "1" {
		if origin, err := url.Parse(os.Getenv("GREDICE_WEATHER_TEST_ALERT_ORIGIN")); err == nil &&
			origin.Scheme == "http" && origin.User == nil && origin.Path == "" && origin.RawQuery == "" && origin.Fragment == "" {
			switch origin.Hostname() {
			case "localhost", "127.0.0.1", "::1":
				return origin.String() + "/" + file
			}
		}
	}
	return alertBaseURL + file
}

func fetchAlertGroup(ctx context.Context, client *http.Client, group alertGroup) ([]byte, error) {
	for _, file := range group.files {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, alertRequestURL(file), nil)
		if err != nil {
			continue
		}
		res, err := client.Do(req)
		if err != nil {
			continue
		}
		data, err := io.ReadAll(io.LimitReader(res.Body, MaxFeedBytes+1))
		res.Body.Close()
		if err != nil || len(data) > MaxFeedBytes || res.StatusCode < 200 || res.StatusCode >= 300 {
			continue
		}
		alerts, err := parseCAP(data, alertBaseURL+file)
		if err == nil {
			return json.Marshal(alerts)
		}
	}
	return nil, errors.New("failed to fetch DHMZ weather alerts feed")
}

func ReadAlerts(ctx context.Context, client *http.Client, cache *ForecastCache) ([]Alert, bool) {
	type groupResult struct {
		alerts []Alert
		ok     bool
	}
	results := make([]groupResult, len(alertGroups))
	var waiting sync.WaitGroup
	for i, group := range alertGroups {
		waiting.Go(func() {
			data, _, err := cache.Load(ctx, "weatherAlertsCroatia:v2:"+group.day, func(loadContext context.Context) ([]byte, error) {
				return fetchAlertGroup(loadContext, client, group)
			})
			if err == nil && json.Unmarshal(data, &results[i].alerts) == nil {
				results[i].ok = true
			}
		})
	}
	waiting.Wait()
	all := make([]Alert, 0)
	offsets := make(map[string]int)
	complete := true
	for _, result := range results {
		complete = complete && result.ok
		for _, alert := range result.alerts {
			if i, ok := offsets[alert.ID]; ok {
				all[i] = alert
				continue
			}
			offsets[alert.ID] = len(all)
			all = append(all, alert)
		}
	}
	return all, complete
}

func severity(alert Alert) float64 {
	if alert.AwarenessLevel != nil {
		if value, err := strconv.ParseFloat(alert.AwarenessLevel.ID, 64); err == nil && !math.IsNaN(value) && !math.IsInf(value, 0) {
			return value
		}
	}
	if alert.Severity != nil {
		switch strings.ToLower(*alert.Severity) {
		case "extreme":
			return 4
		case "severe":
			return 3
		case "moderate":
			return 2
		case "minor":
			return 1
		}
	}
	return 0
}

func (alert Alert) warning() bool {
	color := ""
	if alert.AwarenessLevel != nil && alert.AwarenessLevel.Color != nil {
		color = strings.ToLower(*alert.AwarenessLevel.Color)
	}
	if color == "green" {
		return false
	}
	if score := severity(alert); score > 0 {
		return score >= 2
	}
	return color == "yellow" || color == "orange" || color == "red"
}

func filterAlerts(alerts []Alert, region string, now time.Time) []Alert {
	selected, local := make([]Alert, 0), make([]Alert, 0)
	horizon := now.Add(72 * time.Hour)
	for _, alert := range alerts {
		onset, haveOnset := parseAlertTime(alert.Onset)
		expires, haveExpires := parseAlertTime(alert.Expires)
		if alert.Area.RegionCode != region || !alert.warning() || !haveOnset || !haveExpires ||
			!expires.After(now) || onset.After(horizon) {
			continue
		}
		selected = append(selected, alert)
		if alert.Language == "hr" {
			local = append(local, alert)
		}
	}
	if len(local) != 0 {
		selected = local
	}
	if len(selected) > 1 {
		collator := collate.New(language.English)
		key := func(alert Alert) string {
			first := strconv.FormatFloat(4-severity(alert), 'f', -1, 64)
			if len(first) < 2 {
				first = "0" + first
			}
			return strings.Join([]string{first, alert.Onset, alert.Expires, alert.ID}, ":")
		}
		slices.SortStableFunc(selected, func(a, b Alert) int { return collator.CompareString(key(a), key(b)) })
	}
	return selected
}
