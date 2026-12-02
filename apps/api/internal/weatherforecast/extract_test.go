package weatherforecast

import (
	"strings"
	"testing"
)

func TestCompactionRetainsOriginalIssueAndFirstCity(t *testing.T) {
	const issue = `<izmjena run="06">Zadnja izmjena 05.07.2026. u 13:48.</izmjena>`
	const city = `<grad ime="Other" code="14253"><dan sat="08" datum="05.07.2026."><t_2m><![CDATA[23.9]]></t_2m><vjetar>NW2</vjetar></dan></grad>`
	for _, root := range []string{"sedamdana", "sedmodnevna_aliec"} {
		t.Run(root, func(t *testing.T) {
			raw := "<?xml version='1.0' encoding='utf-8'?>\n<" + root +
				">\n<grad ime=\"Zagreb\"/>\n" + city + "\n<grad ime=\"Bjelovar\"/>\n" + issue + "\n</" + root + ">"
			got, err := CompactBjelovarXML([]byte(raw))
			want := "<" + root + ">" + issue + city + "</" + root + ">"
			if err != nil || string(got) != want {
				t.Fatalf("got %q with error %v, want %q", got, err, want)
			}
		})
	}
}

func TestCompactionAcceptsUTF8ByteOrderMark(t *testing.T) {
	const forecast = `<sedamdana><grad ime="BJELOVAR"><dan datum="06.07.2026." sat="08"/></grad></sedamdana>`
	got, err := CompactBjelovarXML([]byte("\xef\xbb\xbf" + forecast))
	if err != nil || string(got) != forecast {
		t.Fatalf("got %q with error %v, want %q", got, err, forecast)
	}
}

func TestCompactionRejectsInvalidOrUnsupportedFeeds(t *testing.T) {
	const city = `<grad ime="BJELOVAR"/>`
	for name, raw := range map[string]string{
		"wrong root":         "<other>" + city + "</other>",
		"missing city":       `<sedamdana><grad ime="Zagreb"/></sedamdana>`,
		"malformed tail":     "<sedamdana>" + city + "<grad><dam></grad></sedamdana>",
		"multiple documents": "<sedamdana>" + city + "</sedamdana><extra/>",
		"trailing text":      "<sedamdana>" + city + "</sedamdana>unexpected",
		"oversized city":     "<sedamdana><grad ime=\"BJELOVAR\">" + strings.Repeat("x", MaxCompactBytes) + "</grad></sedamdana>",
	} {
		t.Run(name, func(t *testing.T) {
			if _, err := CompactBjelovarXML([]byte(raw)); err == nil {
				t.Fatal("expected extraction to fail")
			}
		})
	}
}
