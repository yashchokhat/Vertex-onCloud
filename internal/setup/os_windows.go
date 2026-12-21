package setup

import (
	"context"
	"errors"
	"net"
	"os"
	"syscall"
	"unsafe"
)

var Pipe func(context.Context, string) (net.Conn, error)

func dial(ctx context.Context, host string) (net.Conn, error) {
	if Pipe == nil {
		return nil, errors.New("missing Windows pipe adapter")
	}
	return Pipe(ctx, host)
}
func disk(path string) uint64 {
	p, _ := syscall.UTF16PtrFromString(path)
	var free uint64
	syscall.NewLazyDLL("kernel32.dll").NewProc("GetDiskFreeSpaceExW").Call(uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(&free)), 0, 0)
	return free
}
func lock(path string) (func(), error) {
	p, e := syscall.UTF16PtrFromString(path)
	if e != nil {
		return nil, e
	}
	h, e := syscall.CreateFile(p, syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if e != nil {
		return nil, e
	}
	f := os.NewFile(uintptr(h), path)
	return func() { f.Close() }, nil
}
