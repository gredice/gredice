package gardenoperations

import (
	"encoding/json"
	"errors"
	"testing"
	"time"
)

func TestSummaryDatesMatchTypeScriptJSON(t *testing.T) {
	bedID := 77
	summary := Summary{
		ID:          1,
		EntityID:    9,
		RaisedBedID: &bedID,
		Status:      "completed",
	}
	createdAt := time.Date(2040, 1, 1, 0, 0, 0, 0, time.UTC)
	scheduled := "2040-01-02T10:00:00+02:00"
	completedAt := time.Date(2040, 1, 2, 9, 0, 0, 789123456, time.UTC)
	if err := summary.formatDates(createdAt, &scheduled, &completedAt, false); err != nil {
		t.Fatal(err)
	}
	assertSummaryJSON(t, summary, `{"id":1,"entityId":9,"raisedBedId":77,"raisedBedFieldId":null,"status":"completed","createdAt":"2040-01-01T00:00:00.000Z","scheduledDate":"2040-01-02T08:00:00.000Z","completedAt":"2040-01-02T09:00:00.789Z"}`)

	withoutDates := Summary{ID: 1, EntityID: 9, RaisedBedID: &bedID, Status: "completed"}
	if err := withoutDates.formatDates(createdAt, nil, nil, false); err != nil {
		t.Fatal(err)
	}
	assertSummaryJSON(t, withoutDates, `{"id":1,"entityId":9,"raisedBedId":77,"raisedBedFieldId":null,"status":"completed","createdAt":"2040-01-01T00:00:00.000Z"}`)
}

func TestSceneReplayUsesCanonicalFallbackForAdminCorrection(t *testing.T) {
	summary := Summary{Status: "completed"}
	err := summary.formatDates(time.Time{}, nil, nil, true)
	if !errors.Is(err, ErrUnsupportedHistory) {
		t.Fatalf("admin correction error = %v, want %v", err, ErrUnsupportedHistory)
	}
	if summary.Status != "completed" {
		t.Fatalf("unsupported history changed the summary to %q", summary.Status)
	}
}

func TestSceneScheduleDatesMatchISODateContractOrUseFallback(t *testing.T) {
	for _, test := range []struct {
		value string
		want  string
	}{
		{"", ""},
		{"2040-02-29", "2040-02-29T00:00:00.000Z"},
		{"2040-01-02T01:02:03.456789+05:45", "2040-01-01T19:17:03.456Z"},
		{"2040-01-02T10:00:00", ""},
		{"01/02/2040", ""},
		{"2040-04-31T00:00:00Z", ""},
		{"2040-01-02T00:00:00+24:00", ""},
	} {
		t.Run(test.value, func(t *testing.T) {
			date, err := parseScheduleDate(&test.value)
			if test.value != "" && test.want == "" {
				if !errors.Is(err, ErrUnsupportedHistory) {
					t.Fatalf("invalid or legacy schedule error = %v, want %v", err, ErrUnsupportedHistory)
				}
				return
			}
			if err != nil {
				t.Fatal(err)
			}
			if test.want == "" {
				if date != nil {
					t.Fatalf("empty schedule date = %q, want omitted", *date)
				}
				return
			}
			if date == nil || *date != test.want {
				t.Fatalf("schedule date = %v, want %q", date, test.want)
			}
		})
	}
}

func assertSummaryJSON(t *testing.T, summary Summary, want string) {
	t.Helper()
	got, err := json.Marshal(summary)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != want {
		t.Fatalf("summary = %s, want %s", got, want)
	}
}
