package workloads

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"slices"

	"gredice.local/api/benchmarks/go-routes/internal/gardenstacks"
)

//go:embed garden-stacks.json
var gardenStacksJSON []byte

type stackMoveResult struct {
	Name  string `json:"name"`
	Valid bool   `json:"valid"`
	Error string `json:"error,omitempty"`
}

type fixtureMove struct {
	Name    string
	BlockID string
	From    gardenstacks.Position
	To      gardenstacks.Position
}

type gardenStacksWorkload struct {
	input   gardenstacks.Input
	names   []string
	repeats int
}

func newGardenStacksWorkload() (*gardenStacksWorkload, error) {
	var fixture struct {
		GridSize  int
		Repeats   int
		BlockData map[string]struct {
			Attributes gardenstacks.Attributes
		}
		Stacks []struct {
			gardenstacks.Position
			Blocks []gardenstacks.Block
		}
		Moves []fixtureMove
	}
	if err := json.Unmarshal(gardenStacksJSON, &fixture); err != nil {
		return nil, fmt.Errorf("decode garden stack fixture: %w", err)
	}

	garden := &gardenStacksWorkload{repeats: fixture.Repeats}
	garden.input.BlockData = make(map[string]gardenstacks.Attributes, len(fixture.BlockData))
	for name, data := range fixture.BlockData {
		garden.input.BlockData[name] = data.Attributes
	}
	stackIndexes := make(map[gardenstacks.Position]int)
	setStack := func(position gardenstacks.Position, blocks []gardenstacks.Block) {
		stack := gardenstacks.Stack{X: position.X, Y: position.Y}
		for _, block := range blocks {
			stack.Blocks = append(stack.Blocks, block.ID)
		}
		if index, exists := stackIndexes[position]; exists {
			garden.input.Stacks[index] = stack
		} else {
			stackIndexes[position] = len(garden.input.Stacks)
			garden.input.Stacks = append(garden.input.Stacks, stack)
		}
		garden.input.Blocks = append(garden.input.Blocks, blocks...)
	}
	for x := range fixture.GridSize {
		for y := range fixture.GridSize {
			block := gardenstacks.Block{ID: fmt.Sprintf("floor-%d-%d", x, y), Name: "Block_Grass"}
			setStack(gardenstacks.Position{X: x, Y: y}, []gardenstacks.Block{block})
		}
	}
	for _, stack := range fixture.Stacks {
		setStack(stack.Position, stack.Blocks)
	}
	for _, move := range fixture.Moves {
		stack := garden.input.Stacks[stackIndexes[move.From]]
		garden.input.Moves = append(garden.input.Moves, gardenstacks.Move{
			BlockID: move.BlockID,
			From:    gardenstacks.Source{Position: move.From, Index: slices.Index(stack.Blocks, move.BlockID)},
			To:      move.To,
		})
		garden.names = append(garden.names, move.Name)
	}
	return garden, nil
}

func (garden *gardenStacksWorkload) run() ([]stackMoveResult, error) {
	validator := gardenstacks.NewValidator(garden.input)
	if validator == nil {
		return nil, fmt.Errorf("unsupported garden stack fixture")
	}
	results := make([]stackMoveResult, 0, len(garden.input.Moves)*garden.repeats)
	for range garden.repeats {
		for index, move := range garden.input.Moves {
			result := validator.Check(move)
			if result.Status == "unsupported" {
				return nil, fmt.Errorf("unsupported garden stack fixture move")
			}
			results = append(results, stackMoveResult{
				Name: garden.names[index], Valid: result.Status == "valid", Error: result.Error,
			})
		}
	}
	return results, nil
}
