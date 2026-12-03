package weatherforecast

import (
	_ "embed"
	"encoding/json"
	"net/http"
	"net/url"
	"slices"
	"strings"
)

//go:embed corsPolicy.json
var corsPolicyJSON []byte

var corsPolicy = func() struct {
	ProductionOrigins      []string
	PreviewProjectPrefixes []string
	AllowHeaders           []string
	AllowMethods           []string
} {
	var policy struct {
		ProductionOrigins      []string
		PreviewProjectPrefixes []string
		AllowHeaders           []string
		AllowMethods           []string
	}
	if err := json.Unmarshal(corsPolicyJSON, &policy); err != nil {
		panic(err)
	}
	return policy
}()

func isAllowedCORSOrigin(origin string) bool {
	parsed, err := url.Parse(origin)
	if err != nil || parsed.Host == "" {
		return false
	}
	scheme := strings.ToLower(parsed.Scheme)
	hostname := strings.ToLower(parsed.Hostname())
	if scheme == "http" || scheme == "https" {
		switch hostname {
		case "localhost", "127.0.0.1", "::1", "gredice.test":
			return true
		}
		if strings.HasSuffix(hostname, ".gredice.test") {
			return true
		}
	}
	if scheme != "https" {
		return false
	}
	if port := parsed.Port(); (port == "" || port == "443") &&
		slices.Contains(corsPolicy.ProductionOrigins, "https://"+hostname) {
		return true
	}
	for _, prefix := range corsPolicy.PreviewProjectPrefixes {
		if hostname == prefix+"-gredice.vercel.app" ||
			(strings.HasPrefix(hostname, prefix+"-") &&
				strings.HasSuffix(hostname, "-gredice.vercel.app")) {
			return true
		}
	}
	return false
}

// SetCORSHeaders applies the API's public CORS policy to a weather response.
func SetCORSHeaders(header http.Header, request *http.Request) {
	origin := request.Header.Get("Origin")
	if isAllowedCORSOrigin(origin) {
		header.Set("Access-Control-Allow-Origin", origin)
	}
	header.Set("Access-Control-Allow-Credentials", "true")
	header.Add("Vary", "Origin")
	if request.Method == http.MethodOptions {
		header.Set("Access-Control-Allow-Methods", strings.Join(corsPolicy.AllowMethods, ","))
		header.Set("Access-Control-Allow-Headers", strings.Join(corsPolicy.AllowHeaders, ","))
		header.Add("Vary", "Access-Control-Request-Headers")
	}
}

// WriteNotFound preserves the API response for methods with no handler.
func WriteNotFound(w http.ResponseWriter, r *http.Request) {
	SetCORSHeaders(w.Header(), r)
	w.Header().Set("Content-Type", "text/plain; charset=UTF-8")
	w.WriteHeader(http.StatusNotFound)
	if r.Method != http.MethodHead {
		_, _ = w.Write([]byte("404 Not Found"))
	}
}
