package gardenbeds

import (
	"context"
	_ "embed"
	"encoding/json"
	"fmt"

	"github.com/jackc/pgx/v5"
)

// Keep this statement identical to publicGardenRaisedBedsQuery in storage.
//
//go:embed scene_rows.sql
var sceneRowsQuery string

type Querier interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
}

// Read returns the public scene projection for the requested Garden. Visibility
// and deletion guards are enforced in the same PostgreSQL statement.
func Read(ctx context.Context, db Querier, gardenID int) ([]Bed, error) {
	return read(ctx, db, gardenID, projector{})
}

// ReadNative understands the additional stored-date formats used by the direct scene.
func ReadNative(ctx context.Context, db Querier, gardenID int) ([]Bed, error) {
	return read(ctx, db, gardenID, projector{legacyDates: true})
}

func read(ctx context.Context, db Querier, gardenID int, project projector) ([]Bed, error) {
	rows, err := db.Query(ctx, sceneRowsQuery, pgx.QueryExecModeExec, gardenID)
	if err != nil {
		return nil, fmt.Errorf("query raised-bed scene: %w", err)
	}
	defer rows.Close()
	beds := make([]Bed, 0)
	for rows.Next() {
		var bed Bed
		var weedJSON, fieldJSON []byte
		if err := rows.Scan(&bed.ID, &bed.Name, &bed.PhysicalID, &bed.BlockID, &bed.Status,
			&bed.Orientation, &bed.CreatedAt, &bed.UpdatedAt, &weedJSON, &fieldJSON); err != nil {
			return nil, fmt.Errorf("scan raised-bed scene: %w", err)
		}
		if weedJSON != nil {
			var weeds event
			if err := json.Unmarshal(weedJSON, &weeds); err != nil {
				return nil, fmt.Errorf("decode raised-bed weed event: %w", err)
			}
			bed.WeedState, err = project.weeds(weeds, weeds.payload())
			if err != nil {
				return nil, fmt.Errorf("project raised-bed weed state: %w", err)
			}
		}
		var input []sourceField
		if err := json.Unmarshal(fieldJSON, &input); err != nil {
			return nil, fmt.Errorf("decode raised-bed fields: %w", err)
		}
		bed.Fields = make([]Field, 0, len(input))
		for _, source := range input {
			field, err := project.field(source)
			if err != nil {
				return nil, fmt.Errorf("project raised-bed field: %w", err)
			}
			bed.Fields = append(bed.Fields, field)
		}
		beds = append(beds, bed)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read raised-bed scene: %w", err)
	}
	return beds, nil
}
