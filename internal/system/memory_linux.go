package system

import (
	"os"
	"strconv"
	"strings"
)

func memory() (total, available *uint64) {
	data, err := os.ReadFile("/proc/meminfo")
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(data), "\n") {
		parts := strings.Fields(line)
		if len(parts) != 3 || parts[2] != "kB" {
			continue
		}
		n, err := strconv.ParseUint(parts[1], 10, 64)
		if err != nil {
			continue
		}
		bytes := n * 1024
		switch parts[0] {
		case "MemTotal:":
			total = &bytes
		case "MemAvailable:":
			available = &bytes
		}
	}
	return
}
