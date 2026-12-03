// Package gardenoperations projects the read-only operation history used by
// garden scenes. The TypeScript repository remains the fallback for histories
// that need its admin-correction schema or legacy date parser.
package gardenoperations

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"time"

	"github.com/jackc/pgx/v5"
)

// ErrUnsupportedHistory tells the caller to use the canonical TypeScript read.
var ErrUnsupportedHistory = errors.New("garden operation history needs the TypeScript projector")

// Summary follows the scene-only TypeScript repository response. Missing dates
// are omitted while nullable target IDs are included.
type Summary struct {
	ID               int     `json:"id"`
	EntityID         int     `json:"entityId"`
	RaisedBedID      *int    `json:"raisedBedId"`
	RaisedBedFieldID *int    `json:"raisedBedFieldId"`
	Status           string  `json:"status"`
	CreatedAt        string  `json:"createdAt"`
	ScheduledDate    *string `json:"scheduledDate,omitempty"`
	CompletedAt      *string `json:"completedAt,omitempty"`
}

// Querier accepts a pgx connection, pool or transaction.
type Querier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

// Use the latest timeline event for selection, as operationsRepo.ts does. An
// admin update's raw status is part of selection even when the update fails
// validation during replay. The event read and selection share one snapshot.
const summaryRowsQuery = `
SELECT op.id, op.entity_id, op.raised_bed_id, op.raised_bed_field_id,
       op.created_at, projection.status, projection.scheduled_date,
       projection.completed_at, projection.has_admin_correction
FROM operations AS op
JOIN LATERAL (
    SELECT max(status) FILTER (WHERE latest_position = 1) AS status,
           max(scheduled_date) FILTER (WHERE schedules_seen = 1 AND type = 'operation.schedule') AS scheduled_date,
           min(created_at) FILTER (WHERE schedules_seen = 0 AND type = 'operation.complete') AS completed_at,
           bool_or(type = 'operation.admin.update') AS has_admin_correction
    FROM (
        SELECT e.type, e.created_at,
               CASE e.type
                   WHEN 'operation.admin.update' THEN e.data -> 'task' ->> 'status'
                   WHEN 'operation.schedule' THEN 'planned'
                   WHEN 'operation.complete' THEN 'pendingVerification'
                   WHEN 'operation.block' THEN 'blocked'
                   WHEN 'operation.verify' THEN 'completed'
                   WHEN 'operation.fail' THEN 'failed'
                   WHEN 'operation.cancel' THEN 'canceled'
               END AS status,
               -- parseOperationEventData only copies scheduledDate from a JSON string.
               CASE WHEN e.type = 'operation.schedule'
                         AND jsonb_typeof(e.data -> 'scheduledDate') = 'string'
                    THEN e.data ->> 'scheduledDate' END AS scheduled_date,
               row_number() OVER timeline AS latest_position,
               -- Newest to oldest: zero schedules means the event is after
               -- the last reset. The first schedule sets the effective date.
               count(*) FILTER (WHERE e.type = 'operation.schedule') OVER timeline AS schedules_seen
        FROM (
            -- Bound this read to one aggregate before filtering timeline types.
            -- This avoids a broad type-index scan for each operation.
            SELECT event.id, event.type, event.created_at, event.data
            FROM events AS event
            WHERE event.aggregate_id = op.id::text
            OFFSET 0
        ) AS e
        WHERE e.type IN (
              'operation.admin.update', 'operation.schedule', 'operation.complete',
              'operation.block', 'operation.verify', 'operation.fail', 'operation.cancel'
          )
        WINDOW timeline AS (ORDER BY e.created_at DESC, e.id DESC ROWS UNBOUNDED PRECEDING)
    ) AS ranked
) AS projection ON projection.status IN ('completed', 'pendingVerification')
WHERE op.account_id = $1 AND op.garden_id = $2
  AND op.is_deleted = false AND op.raised_bed_id IS NOT NULL
ORDER BY op.timestamp DESC, op.id ASC`

// Read returns summaries for the garden and account whose visibility the
// caller has already checked. A failed read never returns partial history.
func Read(ctx context.Context, db Querier, accountID string, gardenID int) ([]Summary, error) {
	rows, err := db.Query(ctx, summaryRowsQuery, pgx.QueryExecModeExec, accountID, gardenID)
	if err != nil {
		return nil, fmt.Errorf("query garden operation summaries: %w", err)
	}
	defer rows.Close()
	return readSummaries(rows)
}

func readSummaries(rows pgx.Rows) ([]Summary, error) {
	summaries := make([]Summary, 0)
	for rows.Next() {
		var summary Summary
		var createdAt time.Time
		var completedAt *time.Time
		var scheduledDate *string
		var hasAdminCorrection bool
		if err := rows.Scan(&summary.ID, &summary.EntityID, &summary.RaisedBedID,
			&summary.RaisedBedFieldID, &createdAt, &summary.Status, &scheduledDate,
			&completedAt, &hasAdminCorrection); err != nil {
			return nil, fmt.Errorf("scan garden operation summary: %w", err)
		}
		if err := summary.formatDates(createdAt, scheduledDate, completedAt, hasAdminCorrection); err != nil {
			return nil, err
		}
		summaries = append(summaries, summary)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read garden operation summary rows: %w", err)
	}
	return summaries, nil
}

func (summary *Summary) formatDates(createdAt time.Time, scheduledDate *string, completedAt *time.Time, hasAdminCorrection bool) error {
	if hasAdminCorrection {
		// The TypeScript schema validates the entire correction, including fields
		// the scene does not return. Do not interpret a partial or older payload.
		return fmt.Errorf("%w: admin correction", ErrUnsupportedHistory)
	}
	var err error
	summary.CreatedAt, err = formatDate(createdAt)
	if err != nil {
		return err
	}
	summary.ScheduledDate, err = parseScheduleDate(scheduledDate)
	if err != nil {
		return err
	}
	if completedAt != nil {
		date, err := formatDate(*completedAt)
		if err != nil {
			return err
		}
		summary.CompletedAt = &date
	}
	return nil
}

var isoScheduleDate = regexp.MustCompile(`^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d))?$`)

func parseScheduleDate(value *string) (*string, error) {
	if value == nil || *value == "" {
		return nil, nil
	}
	// JavaScript Date accepts additional legacy encodings. Restrict native
	// replay to unambiguous ISO values and use the original parser otherwise.
	if !isoScheduleDate.MatchString(*value) {
		return nil, fmt.Errorf("%w: non-ISO schedule date", ErrUnsupportedHistory)
	}
	layout := time.RFC3339Nano
	if len(*value) == len(time.DateOnly) {
		layout = time.DateOnly
	}
	parsed, err := time.Parse(layout, *value)
	if err != nil {
		return nil, fmt.Errorf("%w: unrecognized schedule date", ErrUnsupportedHistory)
	}
	formatted, err := formatDate(parsed)
	if err != nil {
		return nil, err
	}
	return &formatted, nil
}

func formatDate(date time.Time) (string, error) {
	utc := date.UTC()
	if utc.Year() < 0 || utc.Year() > 9999 {
		return "", fmt.Errorf("%w: extended ISO date", ErrUnsupportedHistory)
	}
	return utc.Format("2006-01-02T15:04:05.000Z"), nil
}
