package system

import (
	"os"
	"os/user"
	"runtime"
	"time"
)

type Device struct {
	Disk      *uint64 `json:"disk"`
	Timestamp string  `json:"timestamp"`
	OS        string  `json:"os"`
	OSVersion string  `json:"osVersion,omitempty"`
	Arch      string  `json:"arch"`
	CPUs      int     `json:"cpus"`
	Total     *uint64 `json:"total"`
	Available *uint64 `json:"available"`
	Hostname  string  `json:"hostname,omitempty"`
	Username  string  `json:"username,omitempty"`
	Kernel    string  `json:"kernel,omitempty"`
	DataDir   string  `json:"dataDir,omitempty"`
}

func Basic() Device {
	d := Device{OS: runtime.GOOS, Arch: runtime.GOARCH, CPUs: runtime.NumCPU()}
	if h, err := os.Hostname(); err == nil {
		d.Hostname = h
	}
	if u, err := user.Current(); err == nil && u.Username != "" {
		d.Username = u.Username
	}
	return d
}

func Inspect() Device {
	d := Basic()
	d.Total, d.Available = memory()
	d.OSVersion, d.Kernel = platformDetails()
	d.Timestamp = time.Now().UTC().Format(time.RFC3339)
	return d
}
