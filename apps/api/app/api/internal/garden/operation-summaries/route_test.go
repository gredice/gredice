package route

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"gredice.local/api/internal/gardenoperations"
)

func TestOperationSummariesRequiresScopedRequest(t *testing.T) {
	secret := strings.Repeat("s", 32)
	valid := `{"accountId":"account-1","gardenId":42}`
	for _, test := range []struct {
		name, authorization, body string
		want                      int
	}{
		{"missing auth", "", valid, http.StatusUnauthorized},
		{"invalid auth", "Bearer other", valid, http.StatusUnauthorized},
		{"unknown fields", "Bearer " + secret, `{"accountId":"account-1","gardenId":42,"other":true}`, http.StatusBadRequest},
		{"missing scope", "Bearer " + secret, `{"accountId":"account-1"}`, http.StatusBadRequest},
		{"extra JSON", "Bearer " + secret, valid + `{}`, http.StatusBadRequest},
		{"oversized body", "Bearer " + secret, valid + strings.Repeat(" ", 2048), http.StatusBadRequest},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(test.body))
			request.Header.Set("Authorization", test.authorization)
			response := httptest.NewRecorder()
			serveOperationSummaries(response, request, secret, func(context.Context, sceneRequest) ([]gardenoperations.Summary, error) {
				t.Fatal("invalid request reached the database")
				return nil, nil
			})
			if response.Code != test.want || response.Header().Get("Cache-Control") != "private, no-store" {
				t.Fatalf("status = %v, headers = %v", response.Code, response.Header())
			}
		})
	}
}

func TestOperationSummariesUsesExactScopeAndReportsUnsupportedHistory(t *testing.T) {
	secret := strings.Repeat("s", 32)
	for _, test := range []struct {
		name string
		err  error
		want int
	}{
		{"empty result", nil, http.StatusOK},
		{"legacy history", fmt.Errorf("wrapped: %w", gardenoperations.ErrUnsupportedHistory), http.StatusConflict},
		{"database failure", fmt.Errorf("database unavailable"), http.StatusServiceUnavailable},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(`{"accountId":"account-1","gardenId":42}`))
			request.Header.Set("Authorization", "Bearer "+secret)
			response := httptest.NewRecorder()
			serveOperationSummaries(response, request, secret, func(_ context.Context, input sceneRequest) ([]gardenoperations.Summary, error) {
				if input.AccountID != "account-1" || input.GardenID != 42 {
					t.Fatalf("scope = %#v", input)
				}
				return nil, test.err
			})
			if response.Code != test.want {
				t.Fatalf("status = %v, body = %q", response.Code, response.Body)
			}
			if test.err == nil && (response.Body.String() != "[]\n" || response.Header().Get("X-Gredice-Garden-Operations") != format) {
				t.Fatalf("body = %q, headers = %v", response.Body, response.Header())
			}
		})
	}
}
