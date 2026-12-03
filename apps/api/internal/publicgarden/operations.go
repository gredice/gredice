package publicgarden

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"
	"unicode/utf16"

	"github.com/jackc/pgx/v5"
	"gredice.local/api/internal/gardenoperations"
	"gredice.local/api/internal/gardentime"
)

//go:embed operations.sql
var operationsSQL string

type sourceOperation struct {
	gardenoperations.Summary
	PlantingID         *int
	Accepted           bool
	versionEventID     int
	legacyAssignee     string
	assignees          []string
	assignedAt         *string
	scheduledAt        *string
	verifiedAt         *string
	canceledAt         *string
	cancellationReason *string
	blockedAt          *string
	blockReasonLabel   *string
	blockNote          *string
	blockImageURLs     []string
	imageURLs          []string
	completionNotes    *string
}

type operationEvent struct {
	ID        int            `json:"id"`
	Type      string         `json:"type"`
	CreatedAt string         `json:"createdAt"`
	Data      map[string]any `json:"data"`
}

type statusChange struct {
	Status    string `json:"status"`
	ChangedAt string `json:"changedAt"`
}

type queuedTask struct {
	ID                 int            `json:"id"`
	EntityID           int            `json:"entityId"`
	TaskVersionEventID int            `json:"taskVersionEventId"`
	RaisedBedID        *int           `json:"raisedBedId"`
	RaisedBedFieldID   *int           `json:"raisedBedFieldId"`
	PlantingID         *int           `json:"plantingId,omitempty"`
	Status             string         `json:"status"`
	CreatedAt          string         `json:"createdAt"`
	ScheduledDate      *string        `json:"scheduledDate"`
	ScheduledAt        *string        `json:"scheduledAt"`
	CompletedAt        *string        `json:"completedAt"`
	VerifiedAt         *string        `json:"verifiedAt"`
	CanceledAt         *string        `json:"canceledAt"`
	CancellationReason *string        `json:"cancellationReason"`
	BlockedAt          *string        `json:"blockedAt"`
	BlockReasonLabel   *string        `json:"blockReasonLabel"`
	BlockNote          *string        `json:"blockNote"`
	BlockImageURLs     []string       `json:"blockImageUrls"`
	ImageURLs          []string       `json:"imageUrls"`
	CompletionNotes    *string        `json:"completionNotes"`
	TargetLabel        string         `json:"targetLabel"`
	StatusHistory      []statusChange `json:"statusHistory"`
}

func readApplied(ctx context.Context, db Database, accountID string, gardenID int) ([]gardenoperations.Summary, error) {
	result, err := gardenoperations.Read(ctx, db, accountID, gardenID)
	if !errors.Is(err, gardenoperations.ErrUnsupportedHistory) {
		return result, err
	}
	// Replay corrections and legacy dates in Go when the compact operation query
	// detects an event history it cannot project entirely in SQL.
	operations, err := readOperations(ctx, db, accountID, gardenID, true)
	if err != nil {
		return nil, err
	}
	result = make([]gardenoperations.Summary, 0, len(operations))
	for _, operation := range operations {
		result = append(result, operation.Summary)
	}
	return result, nil
}

func readOperations(ctx context.Context, db Database, accountID string, gardenID int, applied bool) ([]sourceOperation, error) {
	rows, err := db.Query(ctx, operationsSQL, pgx.QueryExecModeExec, accountID, gardenID, applied)
	if err != nil {
		return nil, fmt.Errorf("read public garden tasks: %w", err)
	}
	defer rows.Close()
	result := make([]sourceOperation, 0)
	for rows.Next() {
		var operation sourceOperation
		var eventsJSON []byte
		if err := rows.Scan(&operation.ID, &operation.EntityID, &operation.RaisedBedID,
			&operation.RaisedBedFieldID, &operation.PlantingID, &operation.Accepted, &operation.CreatedAt, &eventsJSON); err != nil {
			return nil, err
		}
		var events []operationEvent
		if err := json.Unmarshal(eventsJSON, &events); err != nil {
			return nil, err
		}
		operation.Status = "new"
		for _, event := range events {
			if err := operation.apply(event); err != nil {
				return nil, err
			}
		}
		result = append(result, operation)
	}
	return result, rows.Err()
}

var taskBlockLabels = map[string]string{
	"unsafe_conditions":     "Vrijeme ili uvjeti nisu sigurni",
	"missing_materials":     "Nedostaje materijal ili oprema",
	"location_not_ready":    "Biljka, gredica ili lokacija nije spremna",
	"location_inaccessible": "Ne mogu pristupiti lokaciji",
	"task_not_applicable":   "Zadatak ili upute nisu primjenjivi",
	"other":                 "Drugi razlog",
}

func (operation *sourceOperation) apply(event operationEvent) error {
	operation.versionEventID = event.ID
	switch event.Type {
	case "operation.admin.update":
		if task := validatedCorrection(event.Data); task != nil {
			operation.applyCorrection(task)
		}
	case "operation.assign":
		value, exists := event.Data["assignedUserId"]
		if text, ok := value.(string); ok {
			operation.legacyAssignee = text
			operation.assignedAt = &event.CreatedAt
		} else if exists && value == nil {
			operation.legacyAssignee = ""
			operation.assignedAt = &event.CreatedAt
		}
		if list, ok := event.Data["assignedUserIds"].([]any); ok {
			operation.assignees = nil
			for _, text := range stringsOnly(list) {
				if text != "" {
					operation.assignees = append(operation.assignees, text)
				}
			}
			if len(operation.assignees) == 0 {
				if fallback := nonempty(value); fallback != nil {
					operation.assignees = []string{*fallback}
				}
			}
			operation.assignedAt = &event.CreatedAt
		}
	case "operation.schedule":
		operation.Status = "planned"
		operation.ScheduledDate = nil
		if value := nonempty(event.Data["scheduledDate"]); value != nil {
			date, err := gardentime.ParseStoredDate(*value)
			if err != nil {
				return err
			}
			operation.ScheduledDate = &date
		}
		operation.scheduledAt = &event.CreatedAt
		operation.CompletedAt, operation.verifiedAt, operation.canceledAt, operation.cancellationReason = nil, nil, nil, nil
		operation.blockedAt, operation.blockReasonLabel, operation.blockNote, operation.blockImageURLs = nil, nil, nil, nil
		operation.imageURLs, operation.completionNotes = nil, nil
	case "operation.complete":
		operation.Status = "pendingVerification"
		if operation.CompletedAt == nil {
			operation.CompletedAt = &event.CreatedAt
		}
		if images, ok := event.Data["images"].([]any); ok {
			operation.imageURLs = stringsOnly(images)
		}
		if note := asString(event.Data["notes"]); note != nil {
			operation.completionNotes = note
		}
	case "operation.completionEvidence.update":
		if images, ok := event.Data["images"].([]any); ok {
			operation.imageURLs = stringsOnly(images)
		}
		notes, _ := event.Data["notes"].(string)
		operation.completionNotes = &notes
	case "operation.verify":
		operation.Status = "completed"
		operation.verifiedAt = &event.CreatedAt
	case "operation.cancel":
		operation.Status = "canceled"
		operation.canceledAt = &event.CreatedAt
		operation.cancellationReason = asString(event.Data["reason"])
	case "operation.fail":
		operation.Status = "failed"
	case "operation.block":
		operation.Status = "blocked"
		operation.blockedAt = &event.CreatedAt
		operation.blockReasonLabel, operation.blockNote, operation.blockImageURLs = nil, nil, nil
		if _, ok := event.Data["blockedBy"].(string); ok {
			code, _ := event.Data["reasonCode"].(string)
			if label, exists := taskBlockLabels[code]; exists {
				operation.blockReasonLabel = &label
				operation.blockNote = nonempty(event.Data["note"])
				if images, ok := event.Data["images"].([]any); ok {
					operation.blockImageURLs = stringsOnly(images)
				}
			}
		}
	}
	return nil
}

func (operation *sourceOperation) applyCorrection(task map[string]any) {
	operation.Status, _ = task["status"].(string)
	operation.assignees = stringsOnly(task["assignedUserIds"].([]any))
	operation.legacyAssignee = ""
	operation.assignedAt = correctionDate(task["assignedAt"])
	operation.ScheduledDate = correctionDate(task["scheduledDate"])
	operation.scheduledAt = correctionDate(task["scheduledAt"])
	operation.CompletedAt = correctionDate(task["completedAt"])
	operation.verifiedAt = correctionDate(task["verifiedAt"])
	operation.blockedAt = correctionDate(task["blockedAt"])
	operation.canceledAt = correctionDate(task["canceledAt"])
	operation.cancellationReason = nonempty(strings.TrimSpace(*asString(task["cancelReason"])))
	operation.blockReasonLabel = nonempty(strings.TrimSpace(*asString(task["blockReasonLabel"])))
	operation.blockNote = nonempty(strings.TrimSpace(*asString(task["blockNote"])))
}

func correctionDate(value any) *string {
	original := asString(value)
	if original == nil {
		return nil
	}
	parsed, _ := time.Parse(time.RFC3339Nano, *original)
	return new(parsed.UTC().Format(gardentime.ISO))
}

func validCorrectionDate(data map[string]any, names []string, nullable bool) bool {
	for _, name := range names {
		value, exists := data[name]
		if !exists {
			return false
		}
		if value == nil && nullable {
			continue
		}
		text, ok := value.(string)
		if !ok || !strings.HasSuffix(text, "Z") {
			return false
		}
		if _, err := time.Parse(time.RFC3339Nano, text); err != nil {
			return false
		}
	}
	return true
}

func validatedCorrection(data map[string]any) map[string]any {
	task, ok := data["task"].(map[string]any)
	if !ok || nonempty(data["updatedBy"]) == nil {
		return nil
	}
	for _, name := range [...]string{"assignedBy", "completedBy", "verifiedBy", "blockedBy", "canceledBy"} {
		value, exists := data[name]
		if !exists || value != nil && asString(value) == nil {
			return nil
		}
	}
	for _, name := range [...]string{"completionEventId", "verificationEventId", "blockedEventId"} {
		value, exists := data[name]
		if !exists || value != nil && !integer(value, false) {
			return nil
		}
	}
	if previous, exists := data["previous"]; exists {
		value, ok := previous.(map[string]any)
		if !ok || !integer(value["entityId"], true) || !validCorrectionDate(value, []string{"timestamp", "createdAt"}, false) {
			return nil
		}
		if _, ok := value["isAccepted"].(bool); !ok {
			return nil
		}
	}
	assigned, assignedOK := task["assignedUserIds"].([]any)
	accepted, acceptedOK := task["isAccepted"].(bool)
	status, _ := task["status"].(string)
	if !assignedOK || !acceptedOK || len(assigned) > 100 || accepted && len(assigned) == 0 ||
		!integer(task["entityId"], true) ||
		!slices.Contains([]string{"new", "planned", "pendingVerification", "completed", "blocked", "failed", "canceled"}, status) ||
		!validCorrectionDate(task, []string{"timestamp", "createdAt"}, false) ||
		!validCorrectionDate(task, []string{"assignedAt", "scheduledDate", "scheduledAt", "completedAt", "verifiedAt", "blockedAt", "canceledAt"}, true) {
		return nil
	}
	for _, value := range assigned {
		if nonempty(value) == nil {
			return nil
		}
	}
	if (status == "pendingVerification" || status == "completed") && task["completedAt"] == nil ||
		status == "completed" && task["verifiedAt"] == nil {
		return nil
	}
	for name, maxLength := range map[string]int{
		"requestNote": 2000, "blockReasonCode": 100, "blockReasonLabel": 200, "blockNote": 2000,
		"error": 2000, "errorCode": 100, "cancelReason": 2000,
	} {
		if text := asString(task[name]); text == nil || len(utf16.Encode([]rune(strings.TrimSpace(*text)))) > maxLength {
			return nil
		}
	}
	return task
}

func integer(value any, positive bool) bool {
	number, ok := value.(float64)
	return ok && number == math.Trunc(number) && math.Abs(number) <= 9007199254740991 && (!positive || number > 0)
}

func stringsOnly(list []any) []string {
	result := make([]string, 0, len(list))
	for _, value := range list {
		if text, ok := value.(string); ok {
			result = append(result, text)
		}
	}
	return result
}

func asString(value any) *string {
	if value, ok := value.(string); ok {
		return &value
	}
	return nil
}

func nonempty(value any) *string {
	if text := asString(value); text != nil && *text != "" {
		return text
	}
	return nil
}

func (operation sourceOperation) queued(label string) queuedTask {
	status := operation.Status
	assigned := status == "planned" && (len(operation.assignees) > 0 || operation.legacyAssignee != "")
	confirmed := assigned && operation.Accepted
	if confirmed {
		status = "confirmed"
	} else if assigned {
		status = "assigned"
	}
	history := []statusChange{{"new", operation.CreatedAt}}
	add := func(status string, date *string) {
		if date != nil {
			history = append(history, statusChange{status, *date})
		}
	}
	first := func(options ...*string) *string {
		for _, option := range options {
			if option != nil {
				return option
			}
		}
		return nil
	}
	if operation.ScheduledDate != nil {
		add("planned", first(operation.scheduledAt, operation.ScheduledDate))
	}
	if assigned {
		add("assigned", first(operation.assignedAt, operation.scheduledAt, &operation.CreatedAt))
	}
	if confirmed {
		add("confirmed", first(operation.assignedAt, operation.scheduledAt, &operation.CreatedAt))
	}
	add("blocked", operation.blockedAt)
	add("pendingVerification", operation.CompletedAt)
	add("completed", operation.verifiedAt)
	add("canceled", operation.canceledAt)
	images := []string{}
	var completionNotes *string
	if operation.Status == "completed" {
		if operation.imageURLs != nil {
			images = operation.imageURLs
		}
		completionNotes = operation.completionNotes
	}
	if operation.blockImageURLs == nil {
		operation.blockImageURLs = []string{}
	}
	return queuedTask{
		ID: operation.ID, EntityID: operation.EntityID, TaskVersionEventID: operation.versionEventID,
		RaisedBedID: operation.RaisedBedID, RaisedBedFieldID: operation.RaisedBedFieldID, PlantingID: operation.PlantingID,
		Status: status, CreatedAt: operation.CreatedAt, ScheduledDate: operation.ScheduledDate, ScheduledAt: operation.scheduledAt,
		CompletedAt: operation.CompletedAt, VerifiedAt: operation.verifiedAt, CanceledAt: operation.canceledAt,
		CancellationReason: operation.cancellationReason, BlockedAt: operation.blockedAt,
		BlockReasonLabel: operation.blockReasonLabel, BlockNote: operation.blockNote,
		BlockImageURLs: operation.blockImageURLs, ImageURLs: images, CompletionNotes: completionNotes,
		TargetLabel: label, StatusHistory: history,
	}
}
