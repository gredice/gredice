package gardenstacks

import (
	"slices"
	"testing"
)

func TestPlacementValidatesTheEvolvingSnapshot(t *testing.T) {
	input := Input{
		Blocks: []Block{{ID: "first", Name: "Cart"}, {ID: "second", Name: "Cart"}},
		BlockData: map[string]Attributes{
			"Cart": {Height: 1, SpanWidth: 2},
		},
		Stacks: []Stack{{X: 0, Blocks: []string{"first"}}, {X: 8, Blocks: []string{"second"}}},
		Moves: []Move{
			{BlockID: "first", From: Source{Position{X: 0}, 0}, To: Position{X: 4}},
			{BlockID: "second", From: Source{Position{X: 8}, 0}, To: Position{X: 5}},
		},
	}
	expected := Result{Status: "invalid", Error: "Invalid block placement: block first cannot support Cart"}
	if got := ValidateMoves(input); got != expected {
		t.Fatalf("got %+v, want %+v", got, expected)
	}
	if !slices.Equal(input.Stacks[0].Blocks, []string{"first"}) {
		t.Fatal("validation mutated the input")
	}

	// Moving the first cart away removes its former footprint from the index.
	input.Moves = append(input.Moves[:1], Move{
		BlockID: "first", From: Source{Position{X: 4}, 0}, To: Position{X: 0},
	}, input.Moves[1])
	if got := ValidateMoves(input); got != valid {
		t.Fatalf("expected sequential placement to succeed, got %+v", got)
	}
}

func TestDuplicateBlockPlacementsUseTheReferencePath(t *testing.T) {
	input := Input{
		Blocks: []Block{{ID: "cart", Name: "Cart"}},
		Stacks: []Stack{
			{X: 0, Blocks: []string{"cart"}},
			{X: 2, Blocks: []string{"cart"}},
		},
	}
	if got := ValidateMoves(input); got != unsupported {
		t.Fatalf("expected fallback for duplicate block IDs, got %+v", got)
	}
}

func TestEqualHeightPrefersLaterStack(t *testing.T) {
	later := cell{id: "later", height: 1, stack: 2}
	earlier := cell{id: "earlier", height: 1, stack: 1}
	if got := upperCell(later, earlier); got != later {
		t.Fatalf("earlier stack won equal-height tie, got %+v", got)
	}
}
