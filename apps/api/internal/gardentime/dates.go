package gardentime

import (
	"fmt"
	"strings"
	"time"
)

const ISO = "2006-01-02T15:04:05.000Z"

// ParseStoredDate accepts the current writer format and the legacy UTC formats
// used by the native comparison. Timezone-less values are interpreted in UTC.
func ParseStoredDate(value string) (string, error) {
	text := strings.TrimSpace(value)
	for _, layout := range [...]string{
		time.RFC3339Nano, time.DateOnly,
		"2006-01-02T15:04:05.999999999", "2006-01-02T15:04Z07:00", "2006-01-02T15:04",
		"2006-01-02 15:04:05", "2006-01-02 15:04", "1/2/2006 15:04:05", "1/2/2006 15:04", "1/2/2006",
		"2006-01-02T15:04:05.999999999-0700", time.RFC1123, time.RFC1123Z,
	} {
		if date, err := time.Parse(layout, text); err == nil {
			if year := date.UTC().Year(); year >= 0 && year <= 9999 {
				return date.UTC().Format(ISO), nil
			}
			break
		}
	}
	return "", fmt.Errorf("unsupported stored date")
}
