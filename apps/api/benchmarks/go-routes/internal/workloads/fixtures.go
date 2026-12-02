package workloads

import (
	"fmt"
	"math"
	"os"
	"time"
)

var fixtureTime = time.Date(2026, 3, 1, 10, 0, 0, 0, time.UTC)

type Fixtures struct {
	forecast []byte
	now      time.Time
	garden   map[string]any
	commands []command
	plantIDs map[int]int
	wall     wallpaperFixture
	stacks   *gardenStacksWorkload
}

func NewFixtures(forecastFile string, forecastClock string) (*Fixtures, error) {
	forecast, err := os.ReadFile(forecastFile)
	if err != nil {
		return nil, fmt.Errorf("read forecast fixture: %w", err)
	}
	now, err := time.Parse(time.RFC3339, forecastClock)
	if err != nil {
		return nil, fmt.Errorf("parse forecast fixture clock: %w", err)
	}
	wall, err := newWallpaperFixture()
	if err != nil {
		return nil, err
	}
	commands, plantIDs := achievementFixture()
	stacks, err := newGardenStacksWorkload()
	if err != nil {
		return nil, err
	}
	return &Fixtures{forecast, now, gardenFixture(), commands, plantIDs, wall, stacks}, nil
}

func (data *Fixtures) Run(workload string) (any, error) {
	switch workload {
	case "weather-now", "farm-weather", "weather-forecast":
		forecast, err := parseForecast(data.forecast, data.now)
		if err != nil {
			return nil, err
		}
		if workload == "weather-forecast" {
			return forecast, nil
		}
		maxDistance := time.Duration(math.MaxInt64)
		if workload == "farm-weather" {
			maxDistance = 90 * time.Minute
		}
		return closestEntry(forecast, data.now, maxDistance), nil
	case "garden-preview":
		var revisions [3]string
		for i := range revisions {
			revision, err := previewRevision(data.garden)
			if err != nil {
				return nil, err
			}
			revisions[i] = revision
		}
		return revisions, nil
	case "garden-stacks":
		return data.stacks.run()
	case "wallpaper":
		return data.wall.convert()
	case "achievements":
		return evaluateAchievements(data.commands, data.plantIDs), nil
	default:
		return nil, fmt.Errorf("unknown benchmark workload %q", workload)
	}
}
