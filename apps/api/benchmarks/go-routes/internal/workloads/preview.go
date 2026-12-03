package workloads

import (
	"bytes"
	"cmp"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
)

func gardenFixture() map[string]any {
	stacks := make(map[string]any, 40)
	for x := range 40 {
		row := make(map[string]any, 40)
		for y := range 40 {
			row[fmt.Sprint(y-20)] = []map[string]any{{
				"id": fmt.Sprintf("block-%d-%d", x, y), "name": "Grass", "rotation": (x + y) % 4,
			}}
		}
		stacks[fmt.Sprint(x-20)] = row
	}

	beds := make([]previewBed, 64)
	for offset := range beds {
		fields := make([]previewField, 12)
		for index := range fields {
			fields[index] = previewField{offset*12 + index, "Rajčica", 11 - index, isoTime(fixtureTime)}
		}
		beds[offset] = previewBed{[]previewOperation{{2}, {1}}, fields, 64 - offset}
	}

	return map[string]any{
		"backgroundPalette": "spring", "farmId": 7,
		"homeCamera": map[string]any{"position": []int{1, 2, 3}, "zoom": 2},
		"isSandbox":  false, "latitude": 45.9, "longitude": 16.2,
		"raisedBeds": beds, "renderDay": fixtureTime.Format("2006-01-02"), "stacks": stacks,
	}
}

// Fields are declared in the same order as the canonical JSON keys for the
// fixture. For its ASCII object keys, the Go and JavaScript key orders agree.
type previewBed struct {
	AppliedOperations []previewOperation `json:"appliedOperations"`
	Fields            []previewField     `json:"fields"`
	ID                int                `json:"id"`
}

type previewField struct {
	ID            int    `json:"id"`
	PlantName     string `json:"plantName"`
	PositionIndex int    `json:"positionIndex"`
	UpdatedAt     string `json:"updatedAt"`
}

type previewOperation struct {
	ID int `json:"id"`
}

func previewRevision(source map[string]any) (string, error) {
	garden := maps.Clone(source)
	beds := slices.Clone(source["raisedBeds"].([]previewBed))
	slices.SortStableFunc(beds, func(a, b previewBed) int { return cmp.Compare(a.ID, b.ID) })
	for i := range beds {
		bed := &beds[i]
		bed.Fields = slices.Clone(bed.Fields)
		slices.SortStableFunc(bed.Fields, func(a, b previewField) int {
			if order := cmp.Compare(a.PositionIndex, b.PositionIndex); order != 0 {
				return order
			}
			return cmp.Compare(a.ID, b.ID)
		})
		bed.AppliedOperations = slices.Clone(bed.AppliedOperations)
		slices.SortStableFunc(bed.AppliedOperations, func(a, b previewOperation) int {
			return cmp.Compare(a.ID, b.ID)
		})
	}
	garden["raisedBeds"] = beds

	var encoded bytes.Buffer
	encoder := json.NewEncoder(&encoded)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(garden); err != nil {
		return "", err
	}
	sum := sha256.Sum256(bytes.TrimSuffix(encoded.Bytes(), []byte{'\n'}))
	return hex.EncodeToString(sum[:]), nil
}
