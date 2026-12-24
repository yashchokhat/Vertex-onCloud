package setup

import (
	"os/exec"
	"strings"
	"syscall"
	"unsafe"
)

// A GUI process has no interactive stdin. Let Windows attach docker.exe to a
// new console with its own standard handles, without interpreting shell input.
func startDockerConsole(args []string) error {
	path, err := exec.LookPath("docker.exe")
	if err != nil {
		return err
	}
	exe, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	words := []string{syscall.EscapeArg(path)}
	for _, s := range args {
		words = append(words, syscall.EscapeArg(s))
	}
	line, err := syscall.UTF16PtrFromString(strings.Join(words, " "))
	if err != nil {
		return err
	}
	var si syscall.StartupInfo
	si.Cb = uint32(unsafe.Sizeof(si))
	var pi syscall.ProcessInformation
	const createNewConsole = 0x10
	if err = syscall.CreateProcess(exe, line, nil, nil, false, createNewConsole, nil, nil, &si, &pi); err != nil {
		return err
	}
	syscall.CloseHandle(pi.Thread)
	syscall.CloseHandle(pi.Process)
	return nil
}
