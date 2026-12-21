//go:build flocismoke

package main

import (
	"context"
	"sync"
	"time"
	"vertex.local/oncloud/internal/setup"
)

func init() {
	var once sync.Once
	diagnostic = func() {
		once.Do(func() {
			go func() {
				ctx, cancel := context.WithTimeout(context.Background(), 12*time.Minute)
				defer cancel()
				if e := setup.Smoke(ctx, notify); e != nil {
					notify(e.Error())
					return
				}
				notify("PASS")
			}()
		})
	}
}
