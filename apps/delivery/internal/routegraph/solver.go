// Package routegraph implements the bounded search from lib/deliveryRouteGraph.ts.
package routegraph

import (
	"cmp"
	"context"
	"errors"
	"slices"
)

const maximumNodes = 28
const beamWidth = 4096
const infinity int64 = 1 << 60
const maximumMetric int64 = 1_000_000_000

type Node struct {
	ServiceSeconds int64  `json:"serviceSeconds"`
	Pickup         int    `json:"pickup"` // -1 for a pickup, otherwise its required pickup index
	WindowStartAt  *int64 `json:"windowStartAt"`
	WindowEndAt    *int64 `json:"windowEndAt"`
}

type Leg struct {
	From           int   `json:"from"`
	To             int   `json:"to"`
	TravelSeconds  int64 `json:"travelSeconds"`
	DistanceMeters int64 `json:"distanceMeters"`
}

type Input struct {
	Nodes       []Node `json:"nodes"`
	Legs        []Leg  `json:"legs"`
	OriginIndex int    `json:"originIndex"`
	DepartureAt int64  `json:"departureAt"`
}

type Result struct {
	Status    string `json:"status"`
	Order     []int  `json:"order,omitempty"`
	NodeIndex *int   `json:"nodeIndex,omitempty"`
}

type position struct {
	visited uint32
	last    int
}

type state struct {
	position
	availableAt int64
	distance    int64
	order       [maximumNodes]uint8
}

type maskScore struct {
	remainingTime int64
	windowFinish  int64
	distance      int64
	deadlines     []int64
}

type scoredState struct {
	state
	score *maskScore
}

type graph struct {
	Input
	legs             [maximumNodes][maximumNodes]*Leg
	minimumTravel    [maximumNodes]int64
	minimumDistance  [maximumNodes]int64
	pickupDependents [maximumNodes][]int
	scores           map[uint32]*maskScore
	firstMissed      int
	firstBlocked     int
}

func validMetric(value int64) bool {
	return value >= 0 && value <= maximumMetric
}

func validTimestamp(value int64) bool {
	return value >= -8_640_000_000_000_000 && value <= 8_640_000_000_000_000
}

func validate(input Input) (*graph, error) {
	n := len(input.Nodes)
	if n == 0 || n > maximumNodes || len(input.Legs) > n*(n-1) ||
		input.OriginIndex < 0 || input.OriginIndex >= n ||
		!validTimestamp(input.DepartureAt) {
		return nil, errors.New("invalid route graph envelope")
	}
	if input.Nodes[input.OriginIndex].Pickup != -1 {
		return nil, errors.New("origin must be a pickup")
	}
	g := &graph{Input: input, scores: make(map[uint32]*maskScore), firstMissed: -1, firstBlocked: -1}
	for i, node := range input.Nodes {
		g.minimumTravel[i] = infinity
		g.minimumDistance[i] = infinity
		if !validMetric(node.ServiceSeconds) || node.Pickup < -1 || node.Pickup >= n ||
			(node.WindowStartAt != nil && !validTimestamp(*node.WindowStartAt)) ||
			(node.WindowEndAt != nil && !validTimestamp(*node.WindowEndAt)) ||
			(node.WindowStartAt != nil && node.WindowEndAt != nil && *node.WindowStartAt > *node.WindowEndAt) {
			return nil, errors.New("invalid route graph node")
		}
		if node.Pickup >= 0 {
			if input.Nodes[node.Pickup].Pickup != -1 {
				return nil, errors.New("invalid pickup dependency")
			}
			g.pickupDependents[node.Pickup] = append(g.pickupDependents[node.Pickup], i)
		}
	}
	for i := range input.Legs {
		leg := &input.Legs[i]
		if leg.From < 0 || leg.From >= n || leg.To < 0 || leg.To >= n ||
			leg.From == leg.To || g.legs[leg.From][leg.To] != nil ||
			!validMetric(leg.TravelSeconds) || !validMetric(leg.DistanceMeters) {
			return nil, errors.New("invalid route graph leg")
		}
		g.legs[leg.From][leg.To] = leg
		g.minimumTravel[leg.To] = min(g.minimumTravel[leg.To], leg.TravelSeconds*1000)
		g.minimumDistance[leg.To] = min(g.minimumDistance[leg.To], leg.DistanceMeters)
	}
	return g, nil
}

func bit(index int) uint32 {
	return uint32(1) << index
}

func ceilSecond(value int64) int64 {
	remainder := value % 1000
	if remainder > 0 {
		return value - remainder + 1000
	}
	return value - remainder
}

func serviceStart(arrival int64, node Node) int64 {
	if node.WindowStartAt != nil {
		return max(arrival, ceilSecond(*node.WindowStartAt))
	}
	return arrival
}

func (g *graph) noteMissed(index int) {
	if g.firstMissed == -1 {
		g.firstMissed = index
		return
	}
	current := *g.Nodes[g.firstMissed].WindowEndAt
	candidate := *g.Nodes[index].WindowEndAt
	if candidate < current || (candidate == current && index < g.firstMissed) {
		g.firstMissed = index
	}
}

func (g *graph) missesRemainingWindow(candidate state) bool {
	missed := false
	for i, node := range g.Nodes {
		if candidate.visited&bit(i) == 0 && node.WindowEndAt != nil && candidate.availableAt > *node.WindowEndAt {
			g.noteMissed(i)
			missed = true
		}
	}
	return missed
}

func (g *graph) infeasible() Result {
	if g.firstMissed >= 0 {
		return Result{Status: "deadline", NodeIndex: &g.firstMissed}
	}
	if g.firstBlocked >= 0 {
		return Result{Status: "disconnected", NodeIndex: &g.firstBlocked}
	}
	return Result{Status: "disconnected"}
}

func (g *graph) scoreMask(visited uint32) *maskScore {
	if cached := g.scores[visited]; cached != nil {
		return cached
	}
	score := &maskScore{windowFinish: -infinity}
	for i, node := range g.Nodes {
		if visited&bit(i) != 0 {
			continue
		}
		score.remainingTime = min(infinity, score.remainingTime+g.minimumTravel[i]+node.ServiceSeconds*1000)
		score.distance = min(infinity, score.distance+g.minimumDistance[i])
		if node.WindowStartAt != nil {
			score.windowFinish = max(score.windowFinish, *node.WindowStartAt+node.ServiceSeconds*1000)
		}
		if node.WindowEndAt != nil {
			score.deadlines = append(score.deadlines, *node.WindowEndAt)
		}
		earliestDependent := infinity
		for _, dependent := range g.pickupDependents[i] {
			windowEnd := g.Nodes[dependent].WindowEndAt
			if visited&bit(dependent) == 0 && windowEnd != nil {
				earliestDependent = min(earliestDependent, *windowEnd)
			}
		}
		if earliestDependent < infinity {
			score.deadlines = append(score.deadlines, earliestDependent)
		}
	}
	slices.Sort(score.deadlines)
	g.scores[visited] = score
	return score
}

func dominates(first, second state) bool {
	return first.availableAt <= second.availableAt && first.distance <= second.distance &&
		(first.availableAt < second.availableAt || first.distance < second.distance)
}

func addCandidate(existing []state, candidate state, length int) []state {
	survivors := existing[:0]
	discard := false
	for _, state := range existing {
		if state.availableAt == candidate.availableAt && state.distance == candidate.distance {
			if slices.Compare(state.order[:length], candidate.order[:length]) <= 0 {
				discard = true
				survivors = append(survivors, state)
			}
			continue
		}
		if dominates(state, candidate) {
			discard = true
			survivors = append(survivors, state)
		} else if !dominates(candidate, state) {
			survivors = append(survivors, state)
		}
	}
	if !discard {
		survivors = append(survivors, candidate)
	}
	return survivors
}

func compareSearch(a, b scoredState, length int) int {
	first, second := a.score.deadlines, b.score.deadlines
	for i := range min(len(first), len(second)) {
		if order := cmp.Compare(second[i], first[i]); order != 0 {
			return order
		}
	}
	if order := cmp.Compare(len(first), len(second)); order != 0 {
		return order
	}
	optimisticFinish := func(s scoredState) int64 {
		if s.score.remainingTime == infinity {
			return infinity
		}
		return max(s.availableAt+s.score.remainingTime, s.score.windowFinish)
	}
	if order := cmp.Compare(optimisticFinish(a), optimisticFinish(b)); order != 0 {
		return order
	}
	if order := cmp.Compare(min(infinity, a.distance+a.score.distance), min(infinity, b.distance+b.score.distance)); order != 0 {
		return order
	}
	return compareCompleted(a.state, b.state, length)
}

func compareCompleted(a, b state, length int) int {
	if order := cmp.Compare(a.availableAt, b.availableAt); order != 0 {
		return order
	}
	if order := cmp.Compare(a.distance, b.distance); order != 0 {
		return order
	}
	return slices.Compare(a.order[:length], b.order[:length])
}

func (g *graph) expand(states []scoredState, depth int) []scoredState {
	groups := make(map[position][]state)
	for _, entry := range states {
		for i, node := range g.Nodes {
			if entry.visited&bit(i) != 0 || (node.Pickup >= 0 && entry.visited&bit(node.Pickup) == 0) {
				continue
			}
			leg := g.legs[entry.last][i]
			if leg == nil {
				if g.firstBlocked == -1 || i < g.firstBlocked {
					g.firstBlocked = i
				}
				continue
			}
			start := serviceStart(entry.availableAt+leg.TravelSeconds*1000, node)
			if node.WindowEndAt != nil && start > *node.WindowEndAt {
				g.noteMissed(i)
				continue
			}
			next := entry.state
			next.order[depth] = uint8(i)
			next.position = position{entry.visited | bit(i), i}
			next.availableAt = start + node.ServiceSeconds*1000
			next.distance += leg.DistanceMeters
			if !g.missesRemainingWindow(next) {
				groups[next.position] = addCandidate(groups[next.position], next, depth+1)
			}
		}
	}
	scored := make([]scoredState, 0, len(groups))
	for _, entries := range groups {
		for _, entry := range entries {
			scored = append(scored, scoredState{entry, g.scoreMask(entry.visited)})
		}
	}
	return scored
}

// Solve returns the deterministic stop order or the first infeasibility
// diagnostic according to the same ordering as the TypeScript planner.
func Solve(ctx context.Context, input Input) (Result, error) {
	g, err := validate(input)
	if err != nil {
		return Result{}, err
	}
	origin := g.Nodes[g.OriginIndex]
	start := serviceStart(ceilSecond(g.DepartureAt), origin)
	if origin.WindowEndAt != nil && start > *origin.WindowEndAt {
		return Result{Status: "origin-deadline", NodeIndex: &g.OriginIndex}, nil
	}
	initial := state{
		position:    position{bit(g.OriginIndex), g.OriginIndex},
		availableAt: start + origin.ServiceSeconds*1000,
		order:       [maximumNodes]uint8{uint8(g.OriginIndex)},
	}
	if g.missesRemainingWindow(initial) {
		return g.infeasible(), nil
	}
	states := []scoredState{{initial, g.scoreMask(initial.visited)}}
	for depth := 1; depth < len(g.Nodes); depth++ {
		if err := ctx.Err(); err != nil {
			return Result{}, err
		}
		states = g.expand(states, depth)
		if len(states) == 0 {
			return g.infeasible(), nil
		}
		slices.SortFunc(states, func(a, b scoredState) int {
			return compareSearch(a, b, depth+1)
		})
		states = states[:min(len(states), beamWidth)]
	}
	winner := slices.MinFunc(states, func(a, b scoredState) int {
		return compareCompleted(a.state, b.state, len(g.Nodes))
	})
	order := make([]int, len(g.Nodes))
	for i := range order {
		order[i] = int(winner.order[i])
	}
	return Result{Status: "ordered", Order: order}, nil
}
