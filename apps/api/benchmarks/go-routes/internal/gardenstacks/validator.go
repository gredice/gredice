package gardenstacks

import (
	"fmt"
	"math"
	"slices"
)

const maximumFootprintDimension = 64
const maximumOccupiedEntries = 500_000

type Position struct {
	X int `json:"x"`
	Y int `json:"y"`
}

type Attributes struct {
	Height           float64
	SpanWidth        float64
	SpanDepth        float64
	Stackable        bool
	PlaceableOnWater *bool
}

type Block struct {
	ID       string
	Name     string
	Rotation float64
}

type Stack struct {
	X      int      `json:"positionX"`
	Y      int      `json:"positionY"`
	Blocks []string `json:"blocks"`
}

type Source struct {
	Position
	Index int `json:"index"`
}

type Move struct {
	BlockID string
	From    Source
	To      Position
}

type Input struct {
	Blocks    []Block
	Stacks    []Stack
	BlockData map[string]Attributes
	Moves     []Move
}

type Result struct {
	Status string `json:"status"`
	Error  string `json:"error,omitempty"`
}

var valid = Result{Status: "valid"}
var unsupported = Result{Status: "unsupported"}

type cell struct {
	id, name string
	height   float64
	stack    int
}

type positionedCell struct {
	position Position
	cell     cell
}

type Validator struct {
	stacks       []Stack
	stackByCell  map[Position]int
	cellsByStack [][]positionedCell
	occupied     map[Position][]cell
	blocks       map[string]Block
	blockData    map[string]Attributes
}

func NewValidator(input Input) *Validator {
	for _, attributes := range input.BlockData {
		if attributes.SpanWidth > maximumFootprintDimension || attributes.SpanDepth > maximumFootprintDimension {
			return nil
		}
	}
	validator := &Validator{
		stacks:       slices.Clone(input.Stacks),
		stackByCell:  make(map[Position]int, len(input.Stacks)),
		cellsByStack: make([][]positionedCell, len(input.Stacks)),
		occupied:     make(map[Position][]cell, len(input.Stacks)),
		blocks:       make(map[string]Block, len(input.Blocks)),
		blockData:    input.BlockData,
	}
	for _, block := range input.Blocks {
		validator.blocks[block.ID] = block
	}
	seenBlocks := make(map[string]struct{}, len(validator.blocks))
	entries := 0
	for slot, stack := range validator.stacks {
		position := Position{stack.X, stack.Y}
		if _, duplicate := validator.stackByCell[position]; duplicate {
			return nil
		}
		validator.stackByCell[position] = slot
		for _, id := range stack.Blocks {
			if _, duplicate := seenBlocks[id]; duplicate || id == "" {
				return nil
			}
			seenBlocks[id] = struct{}{}
			block := validator.blocks[id]
			width, depth := placementFootprint(validator.blockData[block.Name], block.Rotation)
			entries += width * depth
			if entries > maximumOccupiedEntries {
				return nil
			}
		}
		validator.indexStack(slot)
	}
	return validator
}

func (v *Validator) stackCells(slot int, ignoredBlockID string) []positionedCell {
	stack := v.stacks[slot]
	height := 0.0
	support := ""
	cells := make([]positionedCell, 0, len(stack.Blocks))
	for _, id := range stack.Blocks {
		block := v.blocks[id]
		if id == ignoredBlockID || block.Name == "" {
			continue
		}
		data := v.blockData[block.Name]
		height += effectiveHeight(data.Height, block.Name, support)
		support = block.Name
		top := cell{id, block.Name, height, slot}
		width, depth := placementFootprint(data, block.Rotation)
		for x := range width {
			for y := range depth {
				cells = append(cells, positionedCell{Position{stack.X + x, stack.Y + y}, top})
			}
		}
	}
	return cells
}

func (v *Validator) indexStack(slot int) {
	cells := v.stackCells(slot, "")
	v.cellsByStack[slot] = cells
	for _, contribution := range cells {
		position := contribution.position
		v.occupied[position] = append(v.occupied[position], contribution.cell)
	}
}

func (v *Validator) removeStackFromIndex(slot int) {
	for _, contribution := range v.cellsByStack[slot] {
		position := contribution.position
		cells := slices.DeleteFunc(v.occupied[position], func(candidate cell) bool {
			return candidate.stack == slot
		})
		if len(cells) == 0 {
			delete(v.occupied, position)
		} else {
			v.occupied[position] = cells
		}
	}
}

func upperCell(top, candidate cell) cell {
	if top.id == "" || candidate.height > top.height ||
		(candidate.height == top.height && candidate.stack >= top.stack) {
		return candidate
	}
	return top
}

// Check evaluates a move against the current snapshot before it is applied.
func (v *Validator) Check(move Move) Result {
	source, exists := v.stackByCell[move.From.Position]
	if !exists || move.From.Index < 0 || move.From.Index >= len(v.stacks[source].Blocks) ||
		v.stacks[source].Blocks[move.From.Index] != move.BlockID {
		return unsupported
	}
	block := v.blocks[move.BlockID]
	data := v.blockData[block.Name]
	width, depth := placementFootprint(data, block.Rotation)
	if block.Name == "" || (width == 1 && depth == 1) {
		return valid
	}
	replacement := v.stackCells(source, move.BlockID)
	firstHeight := 0.0
	for x := range width {
		for y := range depth {
			position := Position{move.To.X + x, move.To.Y + y}
			var top cell
			for _, candidate := range v.occupied[position] {
				if candidate.stack != source {
					top = upperCell(top, candidate)
				}
			}
			for _, candidate := range replacement {
				if candidate.position == position {
					top = upperCell(top, candidate.cell)
				}
			}
			if block.Name == "FishingBoat" && !waterOrSwampBlock(top.name) {
				return Result{Status: "invalid", Error: "Invalid block placement: FishingBoat requires water or swamp under every footprint cell"}
			}
			if top.id != "" && !canStack(block, data, top.name, v.blockData[top.name]) {
				return Result{Status: "invalid", Error: fmt.Sprintf("Invalid block placement: block %s cannot support %s", top.id, block.Name)}
			}
			// A recognized support block always indexes its own anchor.
			if x == 0 && y == 0 {
				firstHeight = top.height
			} else if math.Abs(top.height-firstHeight) > 0.0001 {
				return Result{Status: "invalid", Error: "Invalid block placement: all spanned cells must be on the same level"}
			}
		}
	}
	return valid
}

func (v *Validator) apply(move Move) {
	source := v.stackByCell[move.From.Position]
	destination, exists := v.stackByCell[move.To]
	if !exists {
		destination = len(v.stacks)
		v.stackByCell[move.To] = destination
		v.stacks = append(v.stacks, Stack{X: move.To.X, Y: move.To.Y})
		v.cellsByStack = append(v.cellsByStack, nil)
	}

	v.removeStackFromIndex(source)
	v.stacks[source].Blocks = slices.Delete(slices.Clone(v.stacks[source].Blocks), move.From.Index, move.From.Index+1)
	if source != destination {
		v.removeStackFromIndex(destination)
	}
	v.stacks[destination].Blocks = append(slices.Clone(v.stacks[destination].Blocks), move.BlockID)
	v.indexStack(source)
	if source != destination {
		v.indexStack(destination)
	}
}

func ValidateMoves(input Input) Result {
	validator := NewValidator(input)
	if validator == nil {
		return unsupported
	}
	for _, move := range input.Moves {
		result := validator.Check(move)
		if result.Status != "valid" {
			return result
		}
		validator.apply(move)
	}
	return valid
}
