package system

import (
	"syscall"
	"unsafe"
)

func memory() (*uint64, *uint64) {
	var state struct {
		Length, Load     uint32
		Total, Available uint64
		Other            [5]uint64
	}
	state.Length = uint32(unsafe.Sizeof(state))
	ok, _, _ := syscall.NewLazyDLL("kernel32.dll").NewProc("GlobalMemoryStatusEx").Call(uintptr(unsafe.Pointer(&state)))
	if ok == 0 {
		return nil, nil
	}
	return &state.Total, &state.Available
}
