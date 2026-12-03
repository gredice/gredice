package publicgarden

import (
	"bytes"
	"encoding/json"
	"testing"
)

func TestQueuedOperationReplaysHistoricalPayloads(t *testing.T) {
	const created = "2026-12-03T08:00:00.000Z"
	const scheduled = "2026-12-03T09:00:00.000Z"
	const privateAssignee = "private-assignee"
	operation := sourceOperation{Accepted: true}
	operation.Status, operation.CreatedAt = "new", created
	for _, event := range []operationEvent{
		{ID: 1, Type: "operation.assign", CreatedAt: created, Data: []any{"old invalid payload"}},
		{ID: 2, Type: "operation.schedule", CreatedAt: created, Data: map[string]any{"scheduledDate": scheduled}},
		{ID: 3, Type: "operation.assign", CreatedAt: scheduled, Data: map[string]any{"assignedUserIds": []any{privateAssignee}}},
	} {
		if err := operation.apply(event); err != nil {
			t.Fatal(err)
		}
	}
	queued := operation.queued("Vrt")
	if queued.Status != "confirmed" || queued.TaskVersionEventID != 3 || len(queued.StatusHistory) != 4 ||
		queued.StatusHistory[3] != (statusChange{"confirmed", scheduled}) {
		t.Fatalf("unexpected status history: %+v", queued)
	}
	body, err := json.Marshal(queued)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(body, []byte(privateAssignee)) {
		t.Fatal("queued response contains private assignment data")
	}
	if !validCorrectionDate(map[string]any{"completedAt": "2026-12-03T09:00Z"}, []string{"completedAt"}, false) {
		t.Fatal("expected support for minute-precision admin corrections")
	}
}
