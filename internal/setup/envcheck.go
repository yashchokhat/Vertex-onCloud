package setup

import (
	"context"
	"fmt"
	"net/http"
	"os/exec"
	"runtime"
	"strings"
	"time"
)

type EnvItem struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Required bool   `json:"required"`
	OK       bool   `json:"ok"`
	Status   string `json:"status"`
	Detail   string `json:"detail"`
	URL      string `json:"url,omitempty"`
	Label    string `json:"label,omitempty"`
	Command  string `json:"command,omitempty"`
}

type EnvReport struct {
	OS       string    `json:"os"`
	Arch     string    `json:"arch"`
	OSLabel  string    `json:"osLabel"`
	CPUs     int       `json:"cpus"`
	AllReady bool      `json:"allReady"`
	Items    []EnvItem `json:"items"`
}

func dockerDownloadInfo(goos, arch string) (url, label, cmd string) {
	switch goos {
	case "darwin":
		if arch == "arm64" {
			return "https://desktop.docker.com/mac/main/arm64/Docker.dmg",
				"Download Docker Desktop (Apple Silicon)",
				"brew install --cask docker  # or: brew install colima docker && colima start vertex"
		}
		return "https://desktop.docker.com/mac/main/amd64/Docker.dmg",
			"Download Docker Desktop (Intel Mac)",
			"brew install --cask docker"
	case "windows":
		if arch == "arm64" {
			return "https://desktop.docker.com/win/main/arm64/Docker%20Desktop%20Installer.exe",
				"Download Docker Desktop (Windows ARM64)",
				"winget install -e --id Docker.DockerDesktop"
		}
		return "https://desktop.docker.com/win/main/amd64/Docker%20Desktop%20Installer.exe",
			"Download Docker Desktop (Windows x64)",
			"winget install -e --id Docker.DockerDesktop"
	default:
		return "https://docs.docker.com/engine/install/",
			"Open Docker Engine Linux Guide",
			"curl -fsSL https://get.docker.com | sh"
	}
}

func awsCLIDownloadInfo(goos, arch string) (url, label, cmd string) {
	switch goos {
	case "darwin":
		return "https://awscli.amazonaws.com/AWSCLIV2.pkg",
			"Download AWS CLI v2 (.pkg)",
			"brew install awscli"
	case "windows":
		return "https://awscli.amazonaws.com/AWSCLIV2.msi",
			"Download AWS CLI v2 (.msi)",
			"winget install -e --id Amazon.AWSCLI"
	default:
		if arch == "arm64" {
			return "https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip",
				"Download AWS CLI v2 (ARM64 .zip)",
				"curl -s https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip -o awscliv2.zip && unzip -q awscliv2.zip && sudo ./aws/install"
		}
		return "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip",
			"Download AWS CLI v2 (x64 .zip)",
			"curl -s https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip -o awscliv2.zip && unzip -q awscliv2.zip && sudo ./aws/install"
	}
}

func CheckEnvironment(ctx context.Context) EnvReport {
	goos := runtime.GOOS
	arch := runtime.GOARCH
	osLabel := map[string]string{
		"darwin":  "macOS",
		"windows": "Windows",
		"linux":   "Linux",
	}[goos]
	if osLabel == "" {
		osLabel = goos
	}

	// 1. Docker Engine check (read-only socket probe, never modifies host).
	dURL, dLabel, dCmd := dockerDownloadInfo(goos, arch)
	dockerOK := false
	dockerStatus := "Not running"
	dockerDetail := "Docker Engine is required to run Floci and isolated EC2/Lambda containers."
	if sock, err := socket("default"); err == nil {
		eng := providers["aws"].engine(sock)
		pctx, cancel := context.WithTimeout(ctx, 2*time.Second)
		if err := eng.probe(pctx); err == nil {
			dockerOK = true
			dockerStatus = "Ready"
			dockerDetail = "Local Docker Engine reachable."
		} else {
			dockerStatus = "Installed / stopped"
			dockerDetail = fmt.Sprintf("Start Docker Desktop (or Colima): %s", err.Error())
		}
		cancel()
	} else {
		if _, lp := exec.LookPath("docker"); lp == nil {
			dockerStatus = "Installed / stopped"
			dockerDetail = "Docker CLI found, but the Docker daemon socket is not running."
		} else {
			dockerStatus = "Not installed"
			dockerDetail = "Install Docker Desktop (or Docker Engine on Linux) to power local cloud emulation."
		}
	}

	// 2. Floci AWS local emulator check (loopback health endpoint).
	flociOK := false
	flociStatus := "Not running"
	flociDetail := "Vertex starts Floci automatically on 127.0.0.1:4566 once Docker Engine is ready."
	cli := &http.Client{Timeout: 1500 * time.Millisecond}
	req, _ := http.NewRequestWithContext(ctx, "GET", "http://127.0.0.1:4566/_floci/health", nil)
	if resp, err := cli.Do(req); err == nil {
		_ = resp.Body.Close()
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			flociOK = true
			flociStatus = "Running"
			flociDetail = "Verified Floci AWS emulator on http://127.0.0.1:4566."
		}
	} else if dockerOK {
		flociStatus = "Ready to start"
		flociDetail = "Docker is running — Vertex will start Floci automatically when you open AWS."
		flociOK = true
	}

	// 3. Optional AWS CLI v2 check (for copied commands / terminal workflows).
	aURL, aLabel, aCmd := awsCLIDownloadInfo(goos, arch)
	awsOK := false
	awsStatus := "Optional · not found"
	awsDetail := "Recommended for running copied AWS CLI commands in your terminal."
	if p, err := exec.LookPath("aws"); err == nil {
		awsOK = true
		awsStatus = "Installed"
		awsDetail = p
		cctx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
		if out, err := exec.CommandContext(cctx, p, "--version").Output(); err == nil {
			line := strings.TrimSpace(string(out))
			if line != "" {
				awsDetail = strings.Split(line, "\n")[0]
			}
		}
		cancel()
	}

	items := []EnvItem{
		{
			ID:       "docker",
			Name:     "Docker Engine",
			Required: true,
			OK:       dockerOK,
			Status:   dockerStatus,
			Detail:   dockerDetail,
			URL:      dURL,
			Label:    dLabel,
			Command:  dCmd,
		},
		{
			ID:       "floci",
			Name:     "Floci AWS Emulator",
			Required: true,
			OK:       flociOK,
			Status:   flociStatus,
			Detail:   flociDetail,
			URL:      "https://github.com/floci-io/floci/releases/tag/2.7.0",
			Label:    "View Floci 2.7.0 release",
			Command:  "docker pull floci/floci:2.7.0",
		},
		{
			ID:       "awscli",
			Name:     "AWS CLI v2 (optional)",
			Required: false,
			OK:       awsOK,
			Status:   awsStatus,
			Detail:   awsDetail,
			URL:      aURL,
			Label:    aLabel,
			Command:  aCmd,
		},
	}

	return EnvReport{
		OS:       goos,
		Arch:     arch,
		OSLabel:  osLabel,
		CPUs:     runtime.NumCPU(),
		AllReady: dockerOK && flociOK,
		Items:    items,
	}
}
