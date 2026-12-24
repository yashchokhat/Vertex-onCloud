package setup

import (
	"strings"
	"testing"
)

func TestDesktopConsoleEndpoints(t *testing.T) {
	for host, want := range map[string]string{
		`\\.\pipe\dockerDesktopLinuxEngine`: "npipe:////./pipe/dockerDesktopLinuxEngine",
		"/run/user/1000/docker.sock":        "unix:///run/user/1000/docker.sock",
	} {
		if got := dockerEndpoint(host); got != want {
			t.Errorf("%s: got %s, want %s", host, got, want)
		}
	}
}
func TestGuestLookupShell(t *testing.T) {
	for osName, token := range map[string]string{"windows": "Select-Object -First 1", "linux": "head -n1", "darwin": "head -n1"} {
		cmd := guestLookupCommand(osName, "i-0123456789abcdef0")
		if !strings.Contains(cmd, token) || !strings.Contains(cmd, "label=ec2.instance-id=i-0123456789abcdef0") || !strings.Contains(cmd, "docker exec -it") {
			t.Errorf("%s: %s", osName, cmd)
		}
	}
}
