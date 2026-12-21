//go:build darwin

package system

import (
	"os/exec"
	"strings"
)

func platformDetails() (osVersion, kernel string) {
	if out, err := exec.Command("sw_vers", "-productVersion").Output(); err == nil {
		osVersion = "macOS " + strings.TrimSpace(string(out))
	}
	if out, err := exec.Command("uname", "-sr").Output(); err == nil {
		kernel = strings.TrimSpace(string(out))
	}
	return osVersion, kernel
}
