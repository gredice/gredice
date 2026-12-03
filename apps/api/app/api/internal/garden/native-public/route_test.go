package route

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"gredice.local/api/internal/publicgarden"
)

func TestGardenSceneAuthorizationAndContract(t *testing.T) {
	t.Setenv("TEST_ENV", "1")
	t.Setenv("GREDICE_PUBLIC_GARDEN_NATIVE", "")
	t.Setenv("GREDICE_GARDEN_BEDS_BENCHMARK_SECRET", strings.Repeat("x", 32))

	for _, tc := range []struct {
		name, method, id string
		signed           bool
		want             int
		wantRead         bool
	}{
		{"unsigned", "GET", "23", false, 404, false},
		{"invalid", "GET", "invalid", true, 400, false},
		{"private", "GET", "3", true, 404, true},
		{"public", "GET", "23", true, 200, true},
		{"head", "HEAD", "23", true, 200, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			request := httptest.NewRequest(tc.method, "/internal/garden/native-public?gardenId="+tc.id, nil)
			request.Header.Set("Origin", "https://www.gredice.com")
			if tc.signed {
				request.Header.Set("X-Gredice-Garden-Beds-Benchmark-Token", strings.Repeat("x", 32))
			}
			response := httptest.NewRecorder()
			didRead := false
			serveScene(response, request, func(ctx context.Context, id int) (publicgarden.Scene, error) {
				didRead = true
				if id == 3 {
					return publicgarden.Scene{}, publicgarden.ErrNotFound
				}
				if id != 23 {
					t.Fatalf("unexpected ID %d", id)
				}
				return publicgarden.Scene{ID: id}, nil
			})
			if response.Code != tc.want || didRead != tc.wantRead {
				t.Fatalf("response status = %d, query called = %v", response.Code, didRead)
			}
			if got := response.Header().Get("Access-Control-Allow-Origin"); got != "https://www.gredice.com" {
				t.Fatalf("unexpected CORS origin %q", got)
			}
			if tc.method == http.MethodHead && response.Body.Len() != 0 {
				t.Fatalf("HEAD unexpectedly returned a body")
			}
		})
	}
}
