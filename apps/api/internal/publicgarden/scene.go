package publicgarden

import (
	"context"
	_ "embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/jackc/pgx/v5"
	"golang.org/x/sync/errgroup"
	"gredice.local/api/internal/gardenbeds"
)

//go:embed achievement_keys.json
var achievementKeysJSON []byte

//go:embed scene.sql
var sceneSQL string

var achievementKeys = func() []string {
	var keys []string
	if err := json.Unmarshal(achievementKeysJSON, &keys); err != nil {
		panic(err)
	}
	return keys
}()

type Database interface {
	Query(context.Context, string, ...any) (pgx.Rows, error)
	QueryRow(context.Context, string, ...any) pgx.Row
}

var ErrNotFound = errors.New("public garden not found")

type sourceStack struct {
	X      int      `json:"x"`
	Y      int      `json:"y"`
	Blocks []string `json:"blocks"`
}

type block struct {
	ID       string  `json:"id"`
	Name     string  `json:"name"`
	Message  *string `json:"message"`
	Rotation int     `json:"rotation"`
	Variant  *int    `json:"variant"`
}

type member struct {
	PublicID         string  `json:"publicId"`
	AvatarURL        *string `json:"avatarUrl"`
	DisplayName      string  `json:"displayName"`
	AchievementCount int     `json:"achievementCount"`
}

type sourceMember struct {
	UserID           string  `json:"id"`
	AvatarURL        *string `json:"avatarUrl"`
	DisplayName      *string `json:"displayName"`
	AchievementCount int     `json:"achievementCount"`
}

type previews struct {
	Day   json.RawMessage `json:"day"`
	Night json.RawMessage `json:"night"`
}

type sceneBed struct {
	gardenbeds.Bed
	IsValid           bool               `json:"isValid"`
	AbandonReason     *string            `json:"abandonReason"`
	AppliedOperations []appliedOperation `json:"appliedOperations"`
}

type appliedOperation struct {
	operationSummary
	ScheduledDate *string `json:"scheduledDate"`
	CompletedAt   *string `json:"completedAt"`
}

type Scene struct {
	RaisedBedsDuration time.Duration           `json:"-"`
	ID                 int                     `json:"id"`
	Name               string                  `json:"name"`
	IsSandbox          bool                    `json:"isSandbox"`
	IsPublic           bool                    `json:"isPublic"`
	BackgroundPalette  string                  `json:"backgroundPalette"`
	HomeCamera         json.RawMessage         `json:"homeCamera"`
	FarmID             int                     `json:"farmId"`
	Latitude           float32                 `json:"latitude"`
	Longitude          float32                 `json:"longitude"`
	PreviewImage       json.RawMessage         `json:"previewImage"`
	PreviewImages      previews                `json:"previewImages"`
	Stacks             map[int]map[int][]block `json:"stacks"`
	RaisedBeds         []sceneBed              `json:"raisedBeds"`
	Members            []member                `json:"members"`
	LikeCount          int                     `json:"likeCount"`
	QueuedTasks        []queuedTask            `json:"queuedTasks"`
	CreatedAt          string                  `json:"createdAt"`
	UpdatedAt          string                  `json:"updatedAt"`
}

type sceneSource struct {
	AccountID string
	Stacks    []sourceStack
	Blocks    []block
	Members   []sourceMember
	Abandoned map[int]*string
}

func Read(ctx context.Context, db Database, gardenID int) (Scene, error) {
	scene := Scene{ID: gardenID, IsPublic: true}
	var source sceneSource
	var beds []gardenbeds.Bed
	var applied []operationSummary
	var queued []sourceOperation

	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() error {
		var err error
		source, err = readMetadata(groupCtx, db, &scene)
		if err != nil {
			return err
		}
		operations, opsCtx := errgroup.WithContext(groupCtx)
		operations.Go(func() error {
			var err error
			applied, err = readApplied(opsCtx, db, source.AccountID, gardenID)
			return err
		})
		operations.Go(func() error {
			var err error
			queued, err = readOperations(opsCtx, db, source.AccountID, gardenID, false)
			return err
		})
		return operations.Wait()
	})
	group.Go(func() error {
		var err error
		start := time.Now()
		beds, err = gardenbeds.ReadNative(groupCtx, db, gardenID)
		scene.RaisedBedsDuration = time.Since(start)
		return err
	})
	if err := group.Wait(); err != nil {
		return Scene{}, err
	}

	if err := assemble(&scene, source, beds, applied, queued); err != nil {
		return Scene{}, err
	}
	return scene, nil
}

func readMetadata(ctx context.Context, db Database, scene *Scene) (sceneSource, error) {
	var source sceneSource
	var stacks, blocks, members, abandoned []byte
	err := db.QueryRow(ctx, sceneSQL, pgx.QueryExecModeExec, scene.ID, achievementKeys).Scan(
		&source.AccountID, &scene.Name, &scene.IsSandbox, &scene.BackgroundPalette,
		&scene.HomeCamera, &scene.FarmID, &scene.Latitude, &scene.Longitude,
		&scene.CreatedAt, &scene.UpdatedAt, &scene.PreviewImages.Day, &scene.PreviewImages.Night,
		&scene.LikeCount, &stacks, &blocks, &members, &abandoned,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return source, ErrNotFound
	}
	if err != nil {
		return source, fmt.Errorf("read public garden: %w", err)
	}

	for _, decode := range []struct {
		data   []byte
		target any
	}{
		{stacks, &source.Stacks}, {blocks, &source.Blocks}, {members, &source.Members},
		{abandoned, &source.Abandoned},
	} {
		if err := json.Unmarshal(decode.data, decode.target); err != nil {
			return source, fmt.Errorf("decode public garden: %w", err)
		}
	}
	scene.PreviewImage = scene.PreviewImages.Day
	return source, nil
}

func assemble(scene *Scene, source sceneSource, beds []gardenbeds.Bed, applied []operationSummary, queued []sourceOperation) error {
	blocksByID := make(map[string]block, len(source.Blocks))
	for _, block := range source.Blocks {
		blocksByID[block.ID] = block
	}
	placed := make(map[string]bool)
	scene.Stacks = make(map[int]map[int][]block)
	for _, stack := range source.Stacks {
		row := scene.Stacks[stack.X]
		if row == nil {
			row = make(map[int][]block)
			scene.Stacks[stack.X] = row
		}
		items := make([]block, 0, len(stack.Blocks))
		for _, id := range stack.Blocks {
			if data, found := blocksByID[id]; found {
				placed[id] = true
				items = append(items, data)
			}
		}
		row[stack.Y] = items
	}

	scene.RaisedBeds = make([]sceneBed, 0, len(beds))
	bedsByID := make(map[int]int, len(beds))
	fieldLabels := make(map[int]string)
	fieldsByBed := make(map[int]map[int]gardenbeds.Field, len(beds))
	for _, bed := range beds {
		valid := bed.BlockID != nil && placed[*bed.BlockID] && blocksByID[*bed.BlockID].Name == "Raised_Bed"
		bedsByID[bed.ID] = len(scene.RaisedBeds)
		scene.RaisedBeds = append(scene.RaisedBeds, sceneBed{
			Bed: bed, IsValid: valid, AbandonReason: source.Abandoned[bed.ID],
			AppliedOperations: []appliedOperation{},
		})
		fields := make(map[int]gardenbeds.Field, len(bed.Fields))
		for _, field := range bed.Fields {
			fields[field.ID] = field
			fieldLabels[field.ID] = "Polje " + strconv.Itoa(field.PositionIndex+1) + " • " + bed.Name
		}
		fieldsByBed[bed.ID] = fields
	}
	for _, operation := range applied {
		if operation.RaisedBedID == nil || (operation.Status != "completed" && operation.Status != "pendingVerification") {
			continue
		}
		id := *operation.RaisedBedID
		index, ok := bedsByID[id]
		if !ok || !currentOperation(operation, fieldsByBed[id]) {
			continue
		}
		bed := &scene.RaisedBeds[index]
		bed.AppliedOperations = append(bed.AppliedOperations, appliedOperation{operation, operation.ScheduledDate, operation.CompletedAt})
	}

	scene.QueuedTasks = make([]queuedTask, 0, len(queued))
	for _, operation := range queued {
		label := ""
		if operation.RaisedBedFieldID != nil {
			label = fieldLabels[*operation.RaisedBedFieldID]
		}
		if label == "" && operation.RaisedBedID != nil {
			if index, exists := bedsByID[*operation.RaisedBedID]; exists {
				label = "Gredica: " + scene.RaisedBeds[index].Name
			}
		}
		if label == "" {
			label = "Vrt"
		}
		scene.QueuedTasks = append(scene.QueuedTasks, operation.queued(label))
	}

	var err error
	scene.Members, err = publicMembers(source.Members)
	return err
}

func currentOperation(operation operationSummary, fields map[int]gardenbeds.Field) bool {
	if operation.RaisedBedFieldID == nil {
		return true
	}
	field, ok := fields[*operation.RaisedBedFieldID]
	if !ok || !field.Active {
		return false
	}
	for _, cycle := range field.PlantCycles {
		if cycle.Active {
			appliedAt := operation.CreatedAt
			if operation.CompletedAt != nil {
				appliedAt = *operation.CompletedAt
			}
			return appliedAt >= cycle.StartedAt
		}
	}
	return true
}

var memberUUID = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)

func publicMember(value sourceMember) (member, error) {
	if !memberUUID.MatchString(value.UserID) {
		return member{}, errors.New("invalid public garden member ID")
	}
	uuid, err := hex.DecodeString(strings.ReplaceAll(value.UserID, "-", ""))
	if err != nil {
		return member{}, err
	}
	id := "u_" + base64.RawURLEncoding.EncodeToString(uuid)
	name := "Korisnik Gredica"
	if value.DisplayName != nil {
		// Match the JavaScript trim and whitespace rules for public display names.
		isSpace := func(r rune) bool { return r == '\uFEFF' || (unicode.IsSpace(r) && r != '\u0085') }
		if candidate := strings.TrimFunc(*value.DisplayName, isSpace); candidate != "" {
			name = candidate
			for word := range strings.FieldsFuncSeq(candidate, isSpace) {
				if len(word) > 2 && strings.Contains(word[1:len(word)-1], "@") {
					name = "Korisnik Gredica"
					break
				}
			}
		}
	}
	return member{id, value.AvatarURL, name, value.AchievementCount}, nil
}

func publicMembers(source []sourceMember) ([]member, error) {
	members := make([]member, 0, len(source))
	seen := make(map[string]bool, len(source))
	for _, value := range source {
		item, err := publicMember(value)
		if err != nil {
			return nil, err
		}
		if seen[item.PublicID] {
			continue
		}
		seen[item.PublicID] = true
		members = append(members, item)
	}
	return members, nil
}
