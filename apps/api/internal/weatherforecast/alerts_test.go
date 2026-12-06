package weatherforecast

import (
	"testing"
	"time"
)

func TestCapturedCAPTimestampKeepsWarningUntilExpiry(t *testing.T) {
	const feed = `<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
		<identifier>warning</identifier>
		<info><language>hr</language><severity>Moderate</severity>
			<onset>2026-12-06 09:00:00+01:00</onset>
			<expires>2026-12-06 12:00:00+01:00</expires>
			<area><areaDesc>Zagrebačka regija</areaDesc><geocode><valueName>EMMA_ID</valueName><value>HR002</value></geocode></area>
		</info>
	</alert>`
	alerts, err := parseCAP([]byte(feed), alertBaseURL+"cap_hr_today.xml")
	if err != nil || len(alerts) != 1 {
		t.Fatalf("parseCAP returned %v, %v", alerts, err)
	}
	if alerts[0].Expires != "2026-12-06 12:00:00+01:00" {
		t.Fatalf("CAP expiry changed to %q", alerts[0].Expires)
	}
	expiry := time.Date(2026, 12, 6, 11, 0, 0, 0, time.UTC)
	now := expiry.Add(-time.Minute)
	active := filterAlerts(alerts, "HR002", now)
	if len(active) != 1 || currentCacheControl(active, true, now) != "public, max-age=60, s-maxage=60, must-revalidate" {
		t.Fatal("current weather must revalidate before the warning expires")
	}
	if len(filterAlerts(alerts, "HR002", expiry)) != 0 {
		t.Fatal("warning remained visible after expiry")
	}
}
