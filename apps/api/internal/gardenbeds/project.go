// Package gardenbeds projects the events used by the public Garden scene.
package gardenbeds

import (
	"encoding/json"
	"errors"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"

	"gredice.local/api/internal/gardentime"
)

var ErrUnsupportedHistory = errors.New("raised-bed history needs the TypeScript projector")

const (
	plantPlace    = "raisedBedField.plantPlace"
	plantSchedule = "raisedBedField.plantSchedule"
	plantUpdate   = "raisedBedField.plantUpdate"
	plantBlock    = "raisedBedField.plantBlock"
	plantReplace  = "raisedBedField.plantReplaceSort"
	fieldDelete   = "raisedBedField.delete"
	fieldWeeds    = "raisedBedField.weedState.set"
)

type Bed struct {
	ID          int        `json:"id"`
	Name        string     `json:"name"`
	PhysicalID  *string    `json:"physicalId"`
	BlockID     *string    `json:"blockId"`
	Status      string     `json:"status"`
	Orientation string     `json:"orientation"`
	CreatedAt   string     `json:"createdAt"`
	UpdatedAt   string     `json:"updatedAt"`
	Fields      []Field    `json:"fields"`
	WeedState   *weedState `json:"weedState"`
}

type sourceField struct {
	ID            int     `json:"id"`
	RaisedBedID   int     `json:"raisedBedId"`
	PositionIndex int     `json:"positionIndex"`
	CreatedAt     string  `json:"createdAt"`
	UpdatedAt     string  `json:"updatedAt"`
	IsDeleted     bool    `json:"isDeleted"`
	Events        []event `json:"events"`
}

type Field struct {
	ID                   int          `json:"id"`
	RaisedBedID          int          `json:"raisedBedId"`
	PositionIndex        int          `json:"positionIndex"`
	CreatedAt            string       `json:"createdAt"`
	UpdatedAt            string       `json:"updatedAt"`
	IsDeleted            bool         `json:"isDeleted"`
	PlantCycles          []plantCycle `json:"plantCycles"`
	PlantStatusChangedAt *string      `json:"plantStatusChangedAt,omitempty"`
	WeedState            *weedState   `json:"weedState"`
	plantState
}

type event struct {
	ID          int    `json:"id"`
	Type        string `json:"type"`
	Version     int    `json:"version"`
	AggregateID string `json:"aggregateId"`
	CreatedAt   string `json:"createdAt"`
	Data        any    `json:"data"`
}

type plantState struct {
	Status             *string     `json:"plantStatus,omitempty"`
	StatusEventID      *int        `json:"plantStatusEventId,omitempty"`
	SortID             *jsonNumber `json:"plantSortId,omitempty"`
	ScheduledDate      *fieldDate  `json:"plantScheduledDate,omitempty"`
	SowingLocation     string      `json:"sowingLocation"`
	SowDate            *string     `json:"plantSowDate,omitempty"`
	GrowthDate         *string     `json:"plantGrowthDate,omitempty"`
	ReadyDate          *string     `json:"plantReadyDate,omitempty"`
	DeadDate           *string     `json:"plantDeadDate,omitempty"`
	HarvestedDate      *string     `json:"plantHarvestedDate,omitempty"`
	RemovedDate        *string     `json:"plantRemovedDate,omitempty"`
	Active             bool        `json:"active"`
	ToBeRemoved        bool        `json:"toBeRemoved"`
	StoppedDate        *string     `json:"stoppedDate,omitempty"`
	CancellationReason *string     `json:"cancellationReason,omitempty"`
	blockState
}

type blockState struct {
	BlockedAt   *string   `json:"blockedAt,omitempty"`
	BlockedBy   *string   `json:"blockedBy,omitempty"`
	EventID     *int      `json:"blockedEventId,omitempty"`
	ReasonCode  *string   `json:"blockReasonCode,omitempty"`
	ReasonLabel *string   `json:"blockReasonLabel,omitempty"`
	Note        *string   `json:"blockNote,omitempty"`
	ImageURLs   *[]string `json:"blockImageUrls,omitempty"`
}

type weedState struct {
	Level      string  `json:"level"`
	Source     string  `json:"source"`
	ObservedAt string  `json:"observedAt"`
	UpdatedAt  string  `json:"updatedAt"`
	EventID    int     `json:"eventId"`
	Notes      *string `json:"notes"`
}

type plantCycle struct {
	AggregateID      string         `json:"aggregateId"`
	PositionIndex    int            `json:"positionIndex"`
	PlacementEventID int            `json:"plantPlaceEventId"`
	EventIDs         []int          `json:"eventIds"`
	StartedAt        string         `json:"startedAt"`
	EndedAt          string         `json:"endedAt"`
	EndedEventID     int            `json:"endedEventId"`
	StatusChanges    []statusChange `json:"statusChanges"`
	Purchase         *purchase      `json:"purchase,omitempty"`
	plantState
}

type statusChange struct {
	Status     string `json:"status"`
	OccurredAt string `json:"occurredAt"`
}

type purchase struct {
	CartItemID      float64  `json:"cartItemId"`
	Currency        string   `json:"currency"`
	SunflowerAmount *float64 `json:"sunflowerAmount,omitempty"`
	EuroAmountCents *float64 `json:"euroAmountCents,omitempty"`
}

// JS serializes NaN as null. This differs from an omitted property.
type jsonNumber float64

type fieldDate string

func (date fieldDate) MarshalJSON() ([]byte, error) {
	if date == "" {
		return []byte("null"), nil
	}
	return strconv.AppendQuote(nil, string(date)), nil
}

func (number jsonNumber) MarshalJSON() ([]byte, error) {
	if math.IsNaN(float64(number)) || math.IsInf(float64(number), 0) {
		return []byte("null"), nil
	}
	return json.Marshal(float64(number))
}

func (event event) payload() map[string]any {
	// Arrays and JSON scalars lack the object properties used below.
	payload, _ := event.Data.(map[string]any)
	return payload
}

var signedDigits = regexp.MustCompile(`^[+-]?[0-9]+`)
var positiveDigits = regexp.MustCompile(`^[1-9][0-9]*$`)
var isoPayloadDate = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d))?$`)

const jsISO = "2006-01-02T15:04:05.000Z"

type projector struct{ legacyDates bool }

func (project projector) parseDate(value string) (*string, error) {
	// JavaScript accepts more legacy formats than time.Parse. Return control
	// to the canonical reader when the value needs that parser.
	if !isoPayloadDate.MatchString(value) {
		if project.legacyDates {
			if parsed, err := gardentime.ParseStoredDate(value); err == nil {
				return &parsed, nil
			}
		}
		return nil, ErrUnsupportedHistory
	}
	layout := time.RFC3339Nano
	if len(value) == len(time.DateOnly) {
		layout = time.DateOnly
	}
	parsed, err := time.Parse(layout, value)
	if err != nil || parsed.UTC().Year() < 0 || parsed.UTC().Year() > 9999 {
		return nil, ErrUnsupportedHistory
	}
	return new(parsed.UTC().Format(jsISO)), nil
}

func (project projector) payloadDate(payload map[string]any, key, fallback string) (string, error) {
	value, ok := payload[key].(string)
	if !ok || value == "" {
		return fallback, nil
	}
	parsed, err := project.parseDate(value)
	if err != nil {
		if project.legacyDates && errors.Is(err, ErrUnsupportedHistory) {
			return fallback, nil
		}
		return "", err
	}
	return *parsed, nil
}

func parseSort(value any) *jsonNumber {
	switch value := value.(type) {
	case float64:
		return new(jsonNumber(value))
	case string:
		digits := signedDigits.FindString(strings.TrimLeftFunc(value, func(r rune) bool {
			return unicode.IsSpace(r) || r == '\uFEFF'
		}))
		if digits == "" {
			return nil
		}
		number, _ := strconv.ParseFloat(digits, 64)
		return new(jsonNumber(number))
	default:
		return nil
	}
}

func validCanonicalSort(value any) bool {
	if text, ok := value.(string); ok && !positiveDigits.MatchString(text) {
		return false
	}
	number := parseSort(value)
	if number == nil {
		return false
	}
	return *number > 0 && *number <= 9007199254740991 && math.Trunc(float64(*number)) == float64(*number)
}

func stringValue(value any) *string {
	text, ok := value.(string)
	if ok {
		return &text
	}
	return nil
}

func sowingLocation(value any, fallback string) string {
	if value == "direct" || value == "greenhouse" {
		return value.(string)
	}
	return fallback
}

func projectPurchase(value any) *purchase {
	payload, ok := value.(map[string]any)
	if !ok {
		return nil
	}
	cartItemID := nonNegativeInteger(payload["cartItemId"])
	if cartItemID == nil || *cartItemID == 0 {
		return nil
	}
	result := purchase{CartItemID: *cartItemID}
	switch payload["currency"] {
	case "inventory":
		result.Currency = "inventory"
	case "sunflower":
		result.Currency = "sunflower"
		result.SunflowerAmount = nonNegativeInteger(payload["sunflowerAmount"])
		if result.SunflowerAmount == nil {
			return nil
		}
	case "eur":
		result.Currency = "eur"
		result.EuroAmountCents = nonNegativeInteger(payload["euroAmountCents"])
		if result.EuroAmountCents == nil {
			return nil
		}
	default:
		return nil
	}
	return &result
}

func nonNegativeInteger(value any) *float64 {
	number, ok := value.(float64)
	if !ok || number < 0 || math.Trunc(number) != number {
		return nil
	}
	return &number
}

var blockReasons = map[string]string{
	"unsafe_conditions":     "Vrijeme ili uvjeti nisu sigurni",
	"missing_materials":     "Nedostaje materijal ili oprema",
	"location_not_ready":    "Biljka, gredica ili lokacija nije spremna",
	"location_inaccessible": "Ne mogu pristupiti lokaciji",
	"task_not_applicable":   "Zadatak ili upute nisu primjenjivi",
	"other":                 "Drugi razlog",
}

func projectBlock(event event, payload map[string]any) blockState {
	result := blockState{BlockedAt: &event.CreatedAt, EventID: &event.ID}
	blockedBy := stringValue(payload["blockedBy"])
	code, _ := payload["reasonCode"].(string)
	label, ok := blockReasons[code]
	if blockedBy == nil || !ok {
		return result
	}
	result.BlockedBy = blockedBy
	result.ReasonCode = &code
	result.ReasonLabel = &label
	if note := stringValue(payload["note"]); note != nil && *note != "" {
		result.Note = note
	}
	if raw, ok := payload["images"].([]any); ok {
		images := make([]string, 0, len(raw))
		for _, item := range raw {
			if image, ok := item.(string); ok {
				images = append(images, image)
			}
		}
		result.ImageURLs = &images
	}
	return result
}

func (project projector) weeds(event event, payload map[string]any) (*weedState, error) {
	level, _ := payload["level"].(string)
	if level != "none" && level != "light" && level != "heavy" {
		return nil, nil
	}
	source := "admin"
	if payload["source"] == "ai" {
		source = "ai"
	}
	observedAt, err := project.payloadDate(payload, "observedAt", event.CreatedAt)
	if err != nil {
		return nil, err
	}
	return &weedState{
		Level: level, Source: source, ObservedAt: observedAt, UpdatedAt: event.CreatedAt,
		EventID: event.ID, Notes: stringValue(payload["notes"]),
	}, nil
}

func (project projector) updateSchedule(state *plantState, payload map[string]any) error {
	if scheduled, ok := payload["scheduledDate"].(string); ok && scheduled != "" {
		date, err := project.parseDate(scheduled)
		if err != nil {
			if !project.legacyDates || !errors.Is(err, ErrUnsupportedHistory) {
				return err
			}
			state.ScheduledDate = new(fieldDate(""))
		} else {
			state.ScheduledDate = new(fieldDate(*date))
		}
	} else if payload["scheduledDate"] == nil {
		state.ScheduledDate = nil
	}
	state.SowingLocation = sowingLocation(payload["sowingLocation"], state.SowingLocation)
	return nil
}

func (project projector) newPlant(payload map[string]any) (plantState, error) {
	state := plantState{
		Active: true, Status: new("new"), SortID: parseSort(payload["plantSortId"]), SowingLocation: "direct",
	}
	err := project.updateSchedule(&state, payload)
	return state, err
}

func (state *plantState) reactivate() {
	state.Active = true
	state.ToBeRemoved = false
	state.StoppedDate = nil
	state.DeadDate = nil
	state.HarvestedDate = nil
	state.RemovedDate = nil
}

// Some old event payloads repeat assignment data without a status. Both TS
// projections still apply their current status transition using that date.
func (state *plantState) applyStatusDate(at string) {
	if state.Status == nil {
		return
	}
	switch *state.Status {
	case "new", "planned":
		state.reactivate()
		state.SowDate = nil
		state.GrowthDate = nil
		state.ReadyDate = nil
	case "pendingVerification", "sowed":
		state.reactivate()
		if state.SowDate == nil {
			state.SowDate = &at
		}
		state.GrowthDate = nil
		state.ReadyDate = nil
	case "sprouted":
		state.reactivate()
		state.GrowthDate = &at
		state.ReadyDate = nil
	case "notSprouted", "died":
		state.DeadDate = &at
		state.StoppedDate = &at
		state.ToBeRemoved = true
	case "firstFlowers", "firstFruitSet":
		state.reactivate()
		if state.GrowthDate == nil {
			state.GrowthDate = &at
		}
		state.ReadyDate = nil
	case "ready":
		state.reactivate()
		state.ReadyDate = &at
	case "harvested":
		state.HarvestedDate = &at
		state.StoppedDate = &at
		state.ToBeRemoved = true
	case "removed":
		state.RemovedDate = &at
		state.Active = false
		state.StoppedDate = &at
	}
}

func (project projector) field(input sourceField) (Field, error) {
	field := Field{
		ID: input.ID, RaisedBedID: input.RaisedBedID, PositionIndex: input.PositionIndex,
		CreatedAt: input.CreatedAt, UpdatedAt: input.UpdatedAt, IsDeleted: input.IsDeleted,
		plantState: plantState{Active: true, SowingLocation: "direct"},
	}
	cycleEvents := make([]event, 0, len(input.Events))
	for _, event := range input.Events {
		payload := event.payload()
		if event.Type != fieldWeeds {
			cycleEvents = append(cycleEvents, event)
		}
		state := &field.plantState
		var err error
		switch event.Type {
		case plantPlace:
			*state, err = project.newPlant(payload)
			// A nonnumeric string becomes NaN in the field reducer, which
			// serializes as null. The corresponding cycle omits this value.
			if _, ok := payload["plantSortId"].(string); ok && state.SortID == nil {
				state.SortID = new(jsonNumber(math.NaN()))
			}
			field.PlantStatusChangedAt = nil
		case plantSchedule:
			err = project.updateSchedule(state, payload)
		case plantUpdate:
			var at string
			at, err = project.payloadDate(payload, "effectiveDate", event.CreatedAt)
			if status := stringValue(payload["status"]); status != nil {
				state.Status = status
				state.StatusEventID = &event.ID
				state.blockState = blockState{}
				field.PlantStatusChangedAt = &at
			}
			state.applyStatusDate(at)
		case plantBlock:
			state.Status = new("blocked")
			state.StatusEventID = &event.ID
			state.blockState = projectBlock(event, payload)
			field.PlantStatusChangedAt = state.BlockedAt
		case plantReplace:
			if sort, ok := payload["plantSortId"].(string); ok && sort != "" {
				state.SortID = parseSort(sort)
				if state.SortID == nil {
					state.SortID = new(jsonNumber(math.NaN()))
				}
			}
		case fieldDelete:
			state.Status = new("deleted")
			field.PlantStatusChangedAt = &event.CreatedAt
			state.SowDate = nil
			state.SortID = nil
			state.ScheduledDate = nil
			state.Active = false
			state.StoppedDate = &event.CreatedAt
			state.CancellationReason = stringValue(payload["reason"])
		case fieldWeeds:
			var weeds *weedState
			weeds, err = project.weeds(event, payload)
			if weeds != nil {
				field.WeedState = weeds
			}
		}
		if err != nil {
			return Field{}, err
		}
	}
	cycles, err := project.cycles(input.PositionIndex, input.RaisedBedID > 0, cycleEvents)
	if err != nil {
		return Field{}, err
	}
	field.PlantCycles = cycles
	if len(cycles) != 0 {
		latest := cycles[len(cycles)-1]
		if latest.SortID != nil {
			field.SortID = latest.SortID
		}
		field.Active = latest.Active
	}
	if field.Status != nil && *field.Status == "deleted" {
		field.SortID = nil
	}
	return field, nil
}

// projectCycles follows the permissive cycle shape and the stricter source
// projection's overrides in raisedBedFieldsRepo. A replacement applies to all
// public consumers using the same latest cycle identity.
func (project projector) cycles(positionIndex int, validBedID bool, events []event) ([]plantCycle, error) {
	// PostgreSQL orders the field head at full timestamp precision, then JS
	// separately sorts cycle events using its millisecond-resolution Dates.
	slices.SortStableFunc(events, func(a, b event) int {
		if n := strings.Compare(a.CreatedAt, b.CreatedAt); n != 0 {
			return n
		}
		if a.ID < b.ID {
			return -1
		}
		if a.ID > b.ID {
			return 1
		}
		return 0
	})
	cycles := make([]plantCycle, 0)
	var current *plantCycle
	var authoritative []authoritativeCycle
	strict := validBedID && positionIndex >= 0
	for _, event := range events {
		payload := event.payload()
		strict = strict && event.Version == 1
		if event.Type == plantPlace {
			if current != nil {
				if current.Active {
					current.Active = false
					current.StoppedDate = &event.CreatedAt
				}
				previous := &authoritative[len(authoritative)-1]
				previous.active, previous.stoppedDate = false, &event.CreatedAt
			}
			state, err := project.newPlant(payload)
			if err != nil {
				return nil, err
			}
			strict = strict && validCanonicalSort(payload["plantSortId"])
			cycles = append(cycles, plantCycle{
				AggregateID: event.AggregateID, PositionIndex: positionIndex,
				PlacementEventID: event.ID, StartedAt: event.CreatedAt,
				EventIDs: make([]int, 0, 4), StatusChanges: []statusChange{},
				Purchase: projectPurchase(payload["purchase"]), plantState: state,
			})
			authoritative = append(authoritative, authoritativeCycle{active: true, sortID: state.SortID})
			current = &cycles[len(cycles)-1]
		}
		if current == nil {
			continue
		}
		current.EventIDs = append(current.EventIDs, event.ID)
		current.EndedAt, current.EndedEventID = event.CreatedAt, event.ID
		overrides := &authoritative[len(authoritative)-1]
		switch event.Type {
		case plantSchedule:
			if err := project.updateSchedule(&current.plantState, payload); err != nil {
				return nil, err
			}
		case plantReplace:
			strict = strict && validCanonicalSort(payload["plantSortId"])
			if sort := parseSort(payload["plantSortId"]); sort != nil {
				current.SortID, overrides.sortID = sort, sort
			}
		case plantBlock:
			current.Status = new("blocked")
			current.StatusEventID = &event.ID
			current.StatusChanges = append(current.StatusChanges, statusChange{"blocked", event.CreatedAt})
			current.blockState = projectBlock(event, payload)
		case plantUpdate:
			at, err := project.payloadDate(payload, "effectiveDate", event.CreatedAt)
			if err != nil {
				return nil, err
			}
			if status := stringValue(payload["status"]); status != nil {
				if *status != "" {
					if current.Status == nil || *current.Status != *status {
						current.StatusChanges = append(current.StatusChanges, statusChange{*status, at})
					}
					current.StatusEventID = &event.ID
					current.blockState = blockState{}
				}
				current.Status = status
				overrides.applyStatus(*status, at)
			}
			current.applyStatusDate(at)
		case fieldDelete:
			current.Status = new("deleted")
			current.Active = false
			current.ToBeRemoved = true
			current.StoppedDate = &event.CreatedAt
			current.CancellationReason = stringValue(payload["reason"])
			at, err := project.payloadDate(payload, "effectiveDate", event.CreatedAt)
			if err != nil {
				return nil, err
			}
			overrides.active, overrides.stoppedDate = false, &at
		}
	}
	if strict {
		for i := range cycles {
			cycles[i].Active = authoritative[i].active
			cycles[i].SortID = authoritative[i].sortID
			cycles[i].StoppedDate = authoritative[i].stoppedDate
		}
	}
	return cycles, nil
}

type authoritativeCycle struct {
	active      bool
	sortID      *jsonNumber
	stoppedDate *string
}

func (cycle *authoritativeCycle) applyStatus(status string, at string) {
	switch status {
	case "removed":
		cycle.active, cycle.stoppedDate = false, &at
	case "died", "harvested", "notSprouted":
		cycle.stoppedDate = &at
	case "firstFlowers", "firstFruitSet", "new", "pendingVerification", "planned", "ready", "sowed", "sprouted":
		cycle.active, cycle.stoppedDate = true, nil
	}
}
