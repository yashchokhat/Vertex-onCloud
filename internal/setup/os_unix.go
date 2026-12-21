//go:build !windows

package setup

import (
	"context"
	"errors"
	"net"
	"os"
	"path/filepath"
	"syscall"
)

func disk(path string) uint64 {
	var s syscall.Statfs_t
	if syscall.Statfs(path, &s) != nil {
		return 0
	}
	return uint64(s.Bavail) * uint64(s.Bsize)
}
func lock(path string) (func(), error) {
	f, e := os.OpenFile(path, os.O_CREATE|os.O_RDWR, 0600)
	if e != nil {
		return nil, e
	}
	if e = syscall.Flock(int(f.Fd()), syscall.LOCK_EX|syscall.LOCK_NB); e != nil {
		f.Close()
		return nil, e
	}
	return func() { f.Close() }, nil
}
func dial(ctx context.Context, host string) (net.Conn, error) {
	if !filepath.IsAbs(host) {
		return nil, errors.New("invalid socket")
	}
	return (&net.Dialer{}).DialContext(ctx, "unix", host)
}
