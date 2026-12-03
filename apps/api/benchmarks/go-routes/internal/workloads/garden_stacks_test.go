package workloads

import (
	"slices"
	"testing"
)

func TestGardenStacksMatchesExpectedFixturePlacements(t *testing.T) {
	garden, err := newGardenStacksWorkload()
	if err != nil {
		t.Fatal(err)
	}
	expected := []stackMoveResult{
		{Name: "rotated cart on level ground", Valid: true},
		{Name: "overlap previous footprint", Valid: true},
		{Name: "uneven terrain", Error: "Invalid block placement: all spanned cells must be on the same level"},
		{Name: "unstackable block", Error: "Invalid block placement: block tree cannot support IceCreamCart"},
		{Name: "mixed walkway and mulch", Valid: true},
		{Name: "level water and swamp", Valid: true},
		{Name: "boat partially over land", Error: "Invalid block placement: FishingBoat requires water or swamp under every footprint cell"},
		{Name: "lower blocks above moved support", Valid: true},
	}
	results, err := garden.run()
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(results, slices.Repeat(expected, garden.repeats)) {
		t.Fatalf("unexpected placement results: %+v", results)
	}
}
