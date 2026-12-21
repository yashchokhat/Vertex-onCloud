//go:build (!linux && !windows && !darwin) || (darwin && !cgo)

package system

func memory() (*uint64, *uint64) { return nil, nil }
