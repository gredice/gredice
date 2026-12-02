package workloads

import (
	"strings"
	"testing"
	"time"
)

func TestForecastSelectsBjelovarAndValidatesXML(t *testing.T) {
	const entries = `
<izmjena run="06">Zadnja izmjena 05.07.2026. u 13:48.</izmjena>
<grad ime="Zagreb"><dan datum="5.7.2026." sat="15"><t_2m>9</t_2m><simbol>1</simbol></dan></grad>
<grad ime="Bjelovar" code="14253">
  <dan datum="5.7.2026." sat="15"><t_2m>28.7</t_2m><simbol>2n</simbol><vjetar>NW4</vjetar><oborina>0.2</oborina></dan>
  <dan datum="5.7.2026." sat="09"><t_2m>22.6</t_2m><simbol>3</simbol><vjetar>C0</vjetar></dan>
</grad>`
	now := dateInZagreb(2026, 7, 5, 15, 3)
	for _, root := range []string{"sedamdana", "sedmodnevna_aliec"} {
		t.Run(root, func(t *testing.T) {
			xml := "<" + root + ">" + entries + "</" + root + ">"
			forecast, err := parseForecast([]byte(xml), now)
			if err != nil {
				t.Fatal(err)
			}
			if len(forecast) != 1 || len(forecast[0].Entries) != 2 || forecast[0].Entries[0].Time != 9 || forecast[0].Rain != 0.2 {
				t.Fatalf("unexpected daily forecast: %+v", forecast)
			}
			entry := closestEntry(forecast, now, 90*time.Minute)
			if entry == nil || entry.Temperature != 28.7 || entry.Symbol != 2 || entry.WindDirection == nil || *entry.WindDirection != "NW" || entry.WindStrength != 4 {
				t.Fatalf("unexpected closest entry: %+v", entry)
			}
			if _, err := parseForecast([]byte(xml), now.Add(48*time.Hour)); err == nil || !strings.Contains(err.Error(), "stale") {
				t.Fatalf("expected stale forecast error, got %v", err)
			}
			badTail := "<" + root + ">" + entries + "<grad></bad></" + root + ">"
			if _, err := parseForecast([]byte(badTail), now); err == nil {
				t.Fatal("expected invalid XML after Bjelovar to fail")
			}
		})
	}
}
