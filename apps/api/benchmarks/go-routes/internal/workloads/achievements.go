package workloads

import (
	"cmp"
	"fmt"
	"slices"
	"time"
)

type command struct {
	kind      string
	id        string
	accountID string
	sortID    *int
	at        time.Time
}

type cycleState struct {
	id          string
	account     string
	sortID      *int
	sowedAt     time.Time
	harvestedAt time.Time
}

type plantProgress struct {
	PlantID int    `json:"plantId"`
	At      string `json:"at"`
}

type cycleProgress struct {
	CycleID string `json:"cycleId"`
	At      string `json:"at"`
}

type accountProgress struct {
	DistinctPlants  []plantProgress   `json:"distinctPlants"`
	CompletedCycles []cycleProgress   `json:"completedCycles"`
	Seasons         map[string]string `json:"seasons"`
	seenPlants      map[int]bool
}

func isoTime(at time.Time) string {
	return at.UTC().Format("2006-01-02T15:04:05.000Z")
}

func achievementFixture() ([]command, map[int]int) {
	commands := make([]command, 0, 18_000)
	for i := range 6_000 {
		id := fmt.Sprintf("cycle-%d", i)
		at := fixtureTime.Add(time.Duration(i) * time.Hour)
		sortID := i % 151
		commands = append(commands,
			command{kind: "start", id: id, accountID: fmt.Sprintf("account-%d", i%80), sortID: &sortID, at: at},
			command{kind: "sow", id: id, at: at},
		)
		if i%3 != 0 {
			commands = append(commands, command{kind: "harvest", id: id, at: at.Add(30 * 24 * time.Hour)})
		}
	}
	plantIDs := make(map[int]int, 151)
	for i := range 151 {
		plantIDs[i] = i / 3
	}
	return commands, plantIDs
}

func recordSeason(seasons map[string]string, at time.Time) {
	local := at.In(zagreb)
	var name string
	switch local.Month() {
	case time.March, time.April, time.May:
		name = "spring"
	case time.June, time.July, time.August:
		name = "summer"
	case time.September, time.October, time.November:
		name = "autumn"
	default:
		return
	}
	key := fmt.Sprintf("season_%d_%s", local.Year(), name)
	timestamp := isoTime(at)
	if previous := seasons[key]; previous == "" || timestamp < previous {
		seasons[key] = timestamp
	}
}

func evaluateAchievements(commands []command, plantIDs map[int]int) map[string]*accountProgress {
	cycles := make(map[string]*cycleState)
	for _, command := range commands {
		cycle := cycles[command.id]
		if command.kind == "start" && cycle == nil {
			cycles[command.id] = &cycleState{id: command.id, account: command.accountID, sortID: command.sortID}
			continue
		}
		if cycle == nil {
			continue
		}
		switch command.kind {
		case "start", "setSort":
			if command.sortID != nil {
				cycle.sortID = command.sortID
			}
		case "sow":
			if cycle.sowedAt.IsZero() {
				cycle.sowedAt = command.at
			}
		case "harvest":
			if !cycle.sowedAt.IsZero() && cycle.harvestedAt.IsZero() {
				cycle.harvestedAt = command.at
			}
		}
	}

	sowed := make([]*cycleState, 0, len(cycles))
	harvested := make([]*cycleState, 0, len(cycles))
	for _, cycle := range cycles {
		if !cycle.sowedAt.IsZero() {
			sowed = append(sowed, cycle)
		}
		if !cycle.harvestedAt.IsZero() {
			harvested = append(harvested, cycle)
		}
	}
	slices.SortFunc(sowed, func(a, b *cycleState) int {
		if order := a.sowedAt.Compare(b.sowedAt); order != 0 {
			return order
		}
		return cmp.Compare(a.id, b.id)
	})

	progress := make(map[string]*accountProgress)
	for _, cycle := range sowed {
		account := progress[cycle.account]
		if account == nil {
			account = &accountProgress{
				DistinctPlants:  []plantProgress{},
				CompletedCycles: []cycleProgress{},
				Seasons:         make(map[string]string),
				seenPlants:      make(map[int]bool),
			}
			progress[cycle.account] = account
		}
		recordSeason(account.Seasons, cycle.sowedAt)
		if cycle.sortID != nil {
			if id, ok := plantIDs[*cycle.sortID]; ok && !account.seenPlants[id] {
				account.seenPlants[id] = true
				account.DistinctPlants = append(account.DistinctPlants, plantProgress{id, isoTime(cycle.sowedAt)})
			}
		}
	}

	slices.SortFunc(harvested, func(a, b *cycleState) int {
		if order := a.harvestedAt.Compare(b.harvestedAt); order != 0 {
			return order
		}
		return cmp.Compare(a.id, b.id)
	})
	for _, cycle := range harvested {
		account := progress[cycle.account]
		account.CompletedCycles = append(account.CompletedCycles, cycleProgress{cycle.id, isoTime(cycle.harvestedAt)})
		recordSeason(account.Seasons, cycle.harvestedAt)
	}
	return progress
}
