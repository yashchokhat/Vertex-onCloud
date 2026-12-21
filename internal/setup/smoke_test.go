//go:build flocismoke

package setup

import (
	"context"
	"testing"
	"time"
)

func TestPersistence(t *testing.T) {
	ctx, stop := context.WithTimeout(t.Context(), 3*time.Minute)
	defer stop()
	if err := Smoke(ctx, func(s string) { t.Log(s) }); err != nil {
		t.Fatal(err)
	}
}
