package gardenbeds

import (
	"context"
	_ "embed"
	"fmt"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5"
)

//go:embed public_field_inputs.sql
var publicFieldInputs string

// PublicActiveCounts counts event-derived active fields across the public directory.
func PublicActiveCounts(ctx context.Context, db Querier) (map[int]int, error) {
	rows, err := db.Query(ctx, publicFieldInputs, pgx.QueryExecModeExec)
	if err != nil {
		return nil, fmt.Errorf("query public field inputs: %w", err)
	}
	defer rows.Close()
	counts := make(map[int]int)
	project := projector{legacyDates: true}
	var gardenID int
	var aggregateID string
	var source sourceField
	addField := func() error {
		if len(source.Events) == 0 {
			return nil
		}
		field, err := project.field(source)
		if err != nil {
			return fmt.Errorf("project public field: %w", err)
		}
		if field.Active && field.SortID != nil {
			counts[gardenID]++
		}
		return nil
	}
	const dateLayout = "2006-01-02T15:04:05.000Z"
	for rows.Next() {
		var inputGardenID int
		var input sourceField
		var createdAt, updatedAt, eventAt time.Time
		var history event
		if err := rows.Scan(&inputGardenID, &input.ID, &input.RaisedBedID, &input.PositionIndex,
			&createdAt, &updatedAt, &history.ID, &history.Type, &history.Version, &eventAt, &history.Data); err != nil {
			return nil, fmt.Errorf("scan public field inputs: %w", err)
		}
		if input.ID != source.ID {
			if err := addField(); err != nil {
				return nil, err
			}
			input.CreatedAt = createdAt.UTC().Format(dateLayout)
			input.UpdatedAt = updatedAt.UTC().Format(dateLayout)
			input.Events = source.Events[:0]
			source = input
			gardenID = inputGardenID
			aggregateID = strconv.Itoa(source.RaisedBedID) + "|" + strconv.Itoa(source.PositionIndex)
		}
		history.AggregateID = aggregateID
		history.CreatedAt = eventAt.UTC().Format(dateLayout)
		source.Events = append(source.Events, history)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return counts, addField()
}
