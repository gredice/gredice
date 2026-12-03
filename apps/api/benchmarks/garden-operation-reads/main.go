// read-garden-operations is a warm-process adapter for a local benchmark.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"gredice.local/api/internal/gardenoperations"
)

type request struct {
	AccountID string `json:"accountId"`
	GardenID  int    `json:"gardenId"`
	Explain   bool   `json:"explain"`
}

type response struct {
	ElapsedMs   float64                    `json:"elapsedMs"`
	Summaries   []gardenoperations.Summary `json:"summaries"`
	Unsupported bool                       `json:"unsupported,omitempty"`
	Error       string                     `json:"error,omitempty"`
}

type explainingQuerier struct{ gardenoperations.Querier }

func (db explainingQuerier) Query(ctx context.Context, query string, args ...any) (pgx.Rows, error) {
	plan, err := db.Querier.Query(ctx, "EXPLAIN (ANALYZE, BUFFERS, TIMING FALSE) "+query, args...)
	if err != nil {
		return nil, err
	}
	defer plan.Close()
	for plan.Next() {
		var line string
		if err := plan.Scan(&line); err != nil {
			return nil, err
		}
		fmt.Fprintln(os.Stderr, line)
	}
	if err := plan.Err(); err != nil {
		return nil, err
	}
	return db.Querier.Query(ctx, query, args...)
}

func run() error {
	config, err := pgxpool.ParseConfig(os.Getenv("POSTGRES_URL"))
	if err != nil {
		return errors.New("invalid benchmark database configuration")
	}
	switch config.ConnConfig.Host {
	case "127.0.0.1", "localhost", "::1":
	default:
		return errors.New("the benchmark database server must be local")
	}
	if name := config.ConnConfig.Database; name != "gredice_test" && !strings.HasPrefix(name, "gredice_test_") {
		return errors.New("the benchmark requires a disposable storage test database")
	}
	pool, err := pgxpool.NewWithConfig(context.Background(), config)
	if err != nil {
		return errors.New("could not initialize the benchmark database pool")
	}
	defer pool.Close()

	decoder := bufio.NewScanner(os.Stdin)
	encoder := json.NewEncoder(os.Stdout)
	for decoder.Scan() {
		var input request
		if err := json.Unmarshal(decoder.Bytes(), &input); err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		var db gardenoperations.Querier = pool
		if input.Explain {
			db = explainingQuerier{pool}
		}
		start := time.Now()
		summaries, err := gardenoperations.Read(ctx, db, input.AccountID, input.GardenID)
		result := response{
			ElapsedMs: float64(time.Since(start)) / float64(time.Millisecond),
			Summaries: summaries,
		}
		cancel()
		if errors.Is(err, gardenoperations.ErrUnsupportedHistory) {
			result.Unsupported = true
		} else if err != nil {
			result.Error = err.Error()
		}
		if err := encoder.Encode(result); err != nil {
			return err
		}
	}
	return decoder.Err()
}

func main() {
	if err := run(); err != nil {
		log.Fatal(err)
	}
}
