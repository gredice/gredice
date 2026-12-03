package gardenbeds

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func fieldEvent(id int, kind, createdAt string, data map[string]any) event {
	return event{ID: id, Type: kind, Version: 1, AggregateID: "42|0", CreatedAt: createdAt, Data: data}
}

func TestProjectionPreservesPublicCycleHistoryAndPrivacy(t *testing.T) {
	first := "2026-03-26T09:00:00.000Z"
	second := "2026-03-27T09:00:00.000Z"
	third := "2026-03-28T09:00:00.000Z"
	fourth := "2026-03-29T09:00:00.000Z"
	removed := "2026-03-29T00:00:00.000Z"
	field, err := (projector{}).field(sourceField{ID: 8, RaisedBedID: 42, CreatedAt: first, UpdatedAt: fourth, Events: []event{
		fieldEvent(1, plantPlace, first, map[string]any{"plantSortId": "21", "sowingLocation": "greenhouse", "scheduledDate": "2026-03-27"}),
		fieldEvent(2, plantUpdate, second, map[string]any{"status": "sowed", "assignedUserId": "private"}),
		fieldEvent(3, fieldWeeds, second, map[string]any{"level": "light", "source": "ai"}),
		fieldEvent(4, plantReplace, third, map[string]any{"plantSortId": "22"}),
		fieldEvent(5, plantUpdate, third, map[string]any{"status": "removed", "effectiveDate": "2026-03-29"}),
		fieldEvent(6, plantPlace, fourth, map[string]any{"plantSortId": 37.0}),
		fieldEvent(7, plantBlock, fourth, map[string]any{"blockedBy": "block-author", "reasonCode": "other", "reasonLabel": "untrusted", "images": []any{7.0}}),
	}})
	if err != nil {
		t.Fatal(err)
	}
	if !field.Active || field.Status == nil || *field.Status != "blocked" || *field.SortID != 37 || field.WeedState == nil || field.WeedState.EventID != 3 || len(field.PlantCycles) != 2 {
		t.Fatalf("incorrect field state: %+v", field)
	}
	prior, current := field.PlantCycles[0], field.PlantCycles[1]
	if prior.Active || *prior.SortID != 22 || prior.StoppedDate == nil || *prior.StoppedDate != fourth ||
		prior.RemovedDate == nil || *prior.RemovedDate != removed || !reflect.DeepEqual(prior.EventIDs, []int{1, 2, 4, 5}) {
		t.Fatalf("incorrect previous cycle: %+v", prior)
	}
	if !current.Active || *current.Status != "blocked" || current.ReasonLabel == nil || *current.ReasonLabel != "Drugi razlog" || current.SowingLocation != "direct" || current.ImageURLs == nil || len(*current.ImageURLs) != 0 {
		t.Fatalf("incorrect latest cycle: %+v", current)
	}
	encoded, err := json.Marshal(field)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(encoded), "assignedUser") || strings.Contains(string(encoded), "private") || !strings.Contains(string(encoded), `"blockImageUrls":[]`) {
		t.Fatalf("incorrect wire payload: %s", encoded)
	}
}

func TestProjectionFallsBackForLegacyDateEncodings(t *testing.T) {
	_, err := (projector{}).field(sourceField{PositionIndex: 0, Events: []event{
		fieldEvent(1, plantPlace, "2026-11-10T00:00:00.000Z", map[string]any{"plantSortId": 42.0, "scheduledDate": "12/02/2026"}),
	}})
	if !errors.Is(err, ErrUnsupportedHistory) {
		t.Fatalf("legacy dates should reach the canonical reader: %v", err)
	}
}

func TestNativeProjectionPreservesMalformedDateFallbacks(t *testing.T) {
	const placedAt = "2026-03-26T09:00:00.000Z"
	const sowedAt = "2026-03-27T09:00:00.000Z"
	const observedAt = "2026-03-28T09:00:00.000Z"
	field, err := (projector{legacyDates: true}).field(sourceField{RaisedBedID: 42, Events: []event{
		fieldEvent(1, plantPlace, placedAt, map[string]any{"plantSortId": "21", "scheduledDate": "bad date"}),
		fieldEvent(2, plantUpdate, sowedAt, map[string]any{"status": "sowed", "effectiveDate": "bad date"}),
		fieldEvent(3, fieldWeeds, observedAt, map[string]any{"level": "light", "source": "ai", "observedAt": "bad date"}),
	}})
	if err != nil {
		t.Fatal(err)
	}
	if field.SowDate == nil || *field.SowDate != sowedAt || field.WeedState == nil || field.WeedState.ObservedAt != observedAt {
		t.Fatalf("expected dates to fall back to their event timestamps: %+v", field)
	}
	if len(field.PlantCycles) != 1 || field.PlantCycles[0].SowDate == nil || *field.PlantCycles[0].SowDate != sowedAt {
		t.Fatalf("expected the cycle sowing date to fall back: %+v", field.PlantCycles)
	}
	encoded, err := json.Marshal(field)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Count(string(encoded), `"plantScheduledDate":null`) != 2 {
		t.Fatalf("expected both invalid schedules to serialize as null: %s", encoded)
	}
}

func TestGoAndTypeScriptUseSameSQL(t *testing.T) {
	source, err := os.ReadFile(filepath.Join("..", "..", "..", "..", "packages", "storage", "src", "repositories", "publicGardenRaisedBedsQuery.ts"))
	if err != nil {
		t.Fatal(err)
	}
	parts := strings.SplitN(string(source), "`", 3)
	if len(parts) != 3 || strings.TrimSpace(parts[1]) != strings.TrimSpace(sceneRowsQuery) {
		t.Fatal("Go and TypeScript raised-bed queries differ")
	}
}
