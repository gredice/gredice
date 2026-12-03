package weatherforecast

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"io"
	"math/rand/v2"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"
	"unicode"

	"github.com/andybalholm/brotli"
)

const WeatherShortTermCacheControl = "public, max-age=300, s-maxage=300, stale-while-revalidate=60"

// ForecastCacheKey is the logical key used by the TypeScript forecast consumers.
const ForecastCacheKey = "forecastBjelovar"

const (
	forecastCacheTTLSeconds = 60 * 60
	forecastRedisTimeout    = 400 * time.Millisecond
	forecastLoadTimeout     = 6 * time.Second

	maxStoredForecastBytes       = 512 * 1024
	maxUncompressedForecastBytes = 16 * 1024 * 1024
	maxRedisResponseBytes        = 2 * maxStoredForecastBytes

	plainForecastEnvelope  = "v1"
	brotliForecastEnvelope = "v1-br"
	plainForecastPrefix    = `{"__grediceCacheEnvelope":"v1","value":`
	forecastBrotliQuality  = 4
)

var forecastRedisClient = &http.Client{
	Timeout: forecastRedisTimeout,
	CheckRedirect: func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

type forecastLoad struct {
	done chan struct{}
	json []byte
	hit  bool
	err  error
}

// ForecastCache shares the Redis key and envelope used by grediceCached.
// Each instance also coalesces in-flight requests for the same key.
type ForecastCache struct {
	endpoint    string
	token       string
	keyPrefix   string
	ttlSeconds  int
	loadTimeout time.Duration
	syncToken   atomic.Pointer[string]
	inFlightMu  sync.Mutex
	inFlight    map[string]*forecastLoad
}

// NewForecastCacheFromEnvironment configures the shared Gredice cache.
// An unconfigured cache still coalesces concurrent loads in the native worker.
func NewForecastCacheFromEnvironment() *ForecastCache {
	return NewArrayCacheFromEnvironment(forecastCacheTTLSeconds, forecastLoadTimeout)
}

// NewArrayCacheFromEnvironment shares the grediceCached array representation
// and expiration jitter with TypeScript readers of the same key.
func NewArrayCacheFromEnvironment(ttlSeconds int, loadTimeout time.Duration) *ForecastCache {
	environment := os.Getenv("VERCEL_ENV")
	projectPrefix := strings.TrimRight(strings.TrimFunc(
		os.Getenv("GREDICE_DIRECTORY_CACHE_PREFIX"),
		// Match ECMAScript String.trim for environment-supplied prefixes.
		func(r rune) bool { return r == '\uFEFF' || (unicode.IsSpace(r) && r != '\u0085') },
	), ":")

	var segments []string
	if projectPrefix != "" {
		segments = append(segments, projectPrefix)
	}
	if environment != "" && environment != "production" {
		segments = append(segments, environment)
	}
	cache := &ForecastCache{
		keyPrefix: strings.Join(append(segments, ""), ":"), ttlSeconds: ttlSeconds, loadTimeout: loadTimeout,
	}

	endpoint, err := url.Parse(os.Getenv("GREDICE_SILO_KV_REST_API_URL"))
	token := os.Getenv("GREDICE_SILO_KV_REST_API_TOKEN")
	if err != nil || endpoint.Hostname() == "" || endpoint.User != nil ||
		endpoint.RawQuery != "" || endpoint.ForceQuery || endpoint.Fragment != "" ||
		token == "" || strings.ContainsAny(token, "\r\n") {
		return cache
	}
	if endpoint.Scheme != "https" {
		if endpoint.Scheme != "http" || os.Getenv("TEST_ENV") != "1" {
			return cache
		}
		switch endpoint.Hostname() {
		case "localhost", "127.0.0.1", "::1":
		default:
			return cache
		}
	}

	cache.endpoint = strings.TrimRight(endpoint.String(), "/") + "/"
	cache.token = token
	return cache
}

// Get returns the stored public forecast array. A Redis or codec error is a miss.
func (c *ForecastCache) Get(ctx context.Context, key string) ([]byte, bool) {
	if c == nil || c.endpoint == "" {
		return nil, false
	}
	result := c.request(ctx, []any{"GET", c.keyPrefix + key})
	if len(result) == 0 || bytes.Equal(result, []byte("null")) {
		return nil, false
	}
	if result[0] == '"' {
		var encoded string
		if err := json.Unmarshal(result, &encoded); err != nil {
			return nil, false
		}
		result = bytes.TrimSpace([]byte(encoded))
		if len(result) == 0 || result[0] != '{' {
			var err error
			result, err = base64.StdEncoding.DecodeString(string(result))
			if err != nil {
				return nil, false
			}
		}
	}

	forecast := decodeForecastEnvelope(result)
	return forecast, forecast != nil
}

// Set stores a valid forecast for an hour, with the same jitter as grediceCached.
// Redis failures do not prevent returning the forecast to the caller.
func (c *ForecastCache) Set(ctx context.Context, key string, forecast []byte) {
	if c == nil || c.endpoint == "" {
		return
	}
	envelope := encodeForecastEnvelope(forecast)
	if envelope == nil {
		return
	}
	jitter := c.ttlSeconds * 15 / 100
	ttl := c.ttlSeconds + rand.IntN(2*jitter+1) - jitter
	c.request(ctx, []any{"SET", c.keyPrefix + key, string(envelope), "EX", ttl})
}

// Load coalesces cache reads and misses. All callers of a shared cold load see
// hit=false. A canceled caller may leave while another still awaits the result.
func (c *ForecastCache) Load(
	ctx context.Context,
	key string,
	loader func(context.Context) ([]byte, error),
) ([]byte, bool, error) {
	if err := ctx.Err(); err != nil {
		return nil, false, err
	}
	if c == nil {
		forecast, err := loader(ctx)
		return forecast, false, err
	}

	c.inFlightMu.Lock()
	if pending := c.inFlight[key]; pending != nil {
		c.inFlightMu.Unlock()
		select {
		case <-pending.done:
			return pending.json, pending.hit, pending.err
		case <-ctx.Done():
			return nil, false, ctx.Err()
		}
	}
	pending := &forecastLoad{
		done: make(chan struct{}),
		err:  errors.New("shared forecast load interrupted"),
	}
	if c.inFlight == nil {
		c.inFlight = make(map[string]*forecastLoad)
	}
	c.inFlight[key] = pending
	c.inFlightMu.Unlock()
	defer func() {
		c.inFlightMu.Lock()
		delete(c.inFlight, key)
		close(pending.done)
		c.inFlightMu.Unlock()
	}()

	// A disconnected initiating request should not cancel the shared load.
	loadContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), c.loadTimeout)
	defer cancel()
	if forecast, hit := c.Get(loadContext, key); hit {
		pending.json, pending.hit, pending.err = forecast, true, nil
	} else {
		pending.json, pending.err = loader(loadContext)
		if pending.err == nil {
			c.Set(loadContext, key, pending.json)
		}
	}
	if err := ctx.Err(); err != nil {
		return nil, false, err
	}
	return pending.json, pending.hit, pending.err
}

func (c *ForecastCache) request(ctx context.Context, command []any) json.RawMessage {
	body, err := json.Marshal(command)
	if err != nil {
		return nil
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.endpoint, bytes.NewReader(body))
	if err != nil {
		return nil
	}
	req.Header.Set("Authorization", "Bearer "+c.token)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Upstash-Encoding", "base64")
	if syncToken := c.syncToken.Load(); syncToken != nil {
		req.Header.Set("Upstash-Sync-Token", *syncToken)
	}
	resp, err := forecastRedisClient.Do(req)
	if err != nil {
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		return nil
	}
	payload, err := io.ReadAll(io.LimitReader(resp.Body, maxRedisResponseBytes+1))
	if err != nil || len(payload) > maxRedisResponseBytes {
		return nil
	}
	var result struct {
		Result json.RawMessage `json:"result"`
		Error  string          `json:"error"`
	}
	if err := json.Unmarshal(payload, &result); err != nil || result.Error != "" {
		return nil
	}
	if syncToken := resp.Header.Get("Upstash-Sync-Token"); syncToken != "" {
		c.syncToken.Store(&syncToken)
	}
	return result.Result
}

func isForecastJSONArray(value []byte) bool {
	value = bytes.TrimSpace(value)
	return len(value) != 0 && value[0] == '[' && json.Valid(value)
}

func decodeForecastEnvelope(payload []byte) []byte {
	var envelope struct {
		Encoding string          `json:"__grediceCacheEnvelope"`
		Value    json.RawMessage `json:"value"`
	}
	if len(payload) > maxStoredForecastBytes || json.Unmarshal(payload, &envelope) != nil {
		return nil
	}

	switch envelope.Encoding {
	case plainForecastEnvelope:
	case brotliForecastEnvelope:
		var value string
		if json.Unmarshal(envelope.Value, &value) != nil {
			return nil
		}
		compressed := base64.NewDecoder(base64.StdEncoding, strings.NewReader(value))
		decoded, err := io.ReadAll(io.LimitReader(
			brotli.NewReader(compressed),
			maxUncompressedForecastBytes+1,
		))
		if err != nil || len(decoded) > maxUncompressedForecastBytes {
			return nil
		}
		envelope.Value = decoded
	default:
		// The TypeScript codec also treats direct (pre-envelope) values as misses.
		return nil
	}
	if !isForecastJSONArray(envelope.Value) {
		return nil
	}
	return envelope.Value
}

func encodeForecastEnvelope(forecast []byte) []byte {
	plainSize := len(plainForecastPrefix) + len(forecast) + 1
	if plainSize > maxUncompressedForecastBytes || !isForecastJSONArray(forecast) {
		return nil
	}
	if plainSize <= maxStoredForecastBytes {
		out := make([]byte, 0, plainSize)
		out = append(out, plainForecastPrefix...)
		out = append(out, forecast...)
		return append(out, '}')
	}

	var compressed bytes.Buffer
	writer := brotli.NewWriterLevel(&compressed, forecastBrotliQuality)
	_, writeErr := writer.Write(forecast)
	closeErr := writer.Close()
	if writeErr != nil || closeErr != nil {
		return nil
	}
	out, err := json.Marshal(struct {
		Encoding string `json:"__grediceCacheEnvelope"`
		Value    string `json:"value"`
	}{
		Encoding: brotliForecastEnvelope,
		Value:    base64.StdEncoding.EncodeToString(compressed.Bytes()),
	})
	if err != nil || len(out) > maxStoredForecastBytes {
		return nil
	}
	return out
}
