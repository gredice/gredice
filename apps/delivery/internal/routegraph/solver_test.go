package routegraph

import (
	"context"
	"reflect"
	"testing"
)

func pointer(value int64) *int64 {
	return &value
}

func TestSolveRespectsPickupAndReturnsDeterministicOrder(t *testing.T) {
	input := Input{
		Nodes: []Node{
			{Pickup: 2, WindowEndAt: pointer(7_500)},
			{Pickup: -1},
			{Pickup: -1},
			{Pickup: 1},
		},
		OriginIndex: 1,
		DepartureAt: 1_500,
	}
	for from := range input.Nodes {
		for to := range input.Nodes {
			if from != to {
				input.Legs = append(input.Legs, Leg{From: from, To: to, TravelSeconds: 2, DistanceMeters: 100})
			}
		}
	}
	expected := Result{Status: "ordered", Order: []int{1, 2, 0, 3}}
	for range 10 {
		result, err := Solve(context.Background(), input)
		if err != nil || !reflect.DeepEqual(expected, result) {
			t.Fatalf("got %+v, %v; want %+v", result, err, expected)
		}
	}
}

func TestSolveDistinguishesDeadlinesAndMissingLegs(t *testing.T) {
	input := Input{
		Nodes: []Node{
			{Pickup: -1},
			{Pickup: 0, WindowEndAt: pointer(2_000)},
		},
		OriginIndex: 0,
	}
	for _, test := range []struct {
		name, status string
		legs         []Leg
	}{
		{name: "directed edge missing", status: "disconnected"},
		{name: "deadline missed", status: "deadline", legs: []Leg{{From: 0, To: 1, TravelSeconds: 3}}},
	} {
		t.Run(test.name, func(t *testing.T) {
			input.Legs = test.legs
			result, err := Solve(context.Background(), input)
			if err != nil || result.Status != test.status || result.NodeIndex == nil || *result.NodeIndex != 1 {
				t.Fatalf("got %+v, %v; want %s at node 1", result, err, test.status)
			}
		})
	}
}
