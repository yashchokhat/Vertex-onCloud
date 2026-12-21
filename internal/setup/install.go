package setup

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

type action struct{ Kind, Summary string }

func brew() string {
	for _, p := range []string{"/opt/homebrew/bin/brew", "/usr/local/bin/brew"} {
		if exists(p) {
			return p
		}
	}
	return ""
}
func desktopExe() string {
	for _, p := range []string{filepath.Join(os.Getenv("LOCALAPPDATA"), "Programs", "DockerDesktop", "Docker Desktop.exe"), `C:\Program Files\Docker\Docker\Docker Desktop.exe`} {
		if exists(p) {
			return p
		}
	}
	return ""
}
func distro() (string, string) {
	b, _ := os.ReadFile("/etc/os-release")
	m := map[string]string{}
	for _, l := range strings.Split(string(b), "\n") {
		k, v, _ := strings.Cut(l, "=")
		m[k] = strings.Trim(v, "\"")
	}
	return m["ID"], m["VERSION_ID"]
}
func command(ctx context.Context, p string, args ...string) error {
	if ctx.Err() != nil {
		return ctx.Err()
	}
	// Installers must be allowed to reach a safe exit point.
	if exec.Command(p, args...).Run() != nil {
		return errors.New("Operation declined or failed. Check OS prompts, connectivity and disk space, then retry.")
	}
	return ctx.Err()
}
func runtimePlan(ctx context.Context, profile, host string) (action, error) {
	if runtime.GOARCH != "arm64" && runtime.GOARCH != "amd64" {
		return action{}, incompatible
	}
	switch runtime.GOOS {
	case "darwin":
		if profile == "colima" {
			if brew() == "" {
				return action{}, errors.New("Homebrew is required for the Colima option")
			}
			if exists(filepath.Join(filepath.Dir(brew()), "colima")) {
				return action{"colima", "Start Colima profile vertex without switching contexts"}, nil
			}
			return action{"brew", "Install Colima through Homebrew at " + filepath.Dir(brew()) + " and start profile vertex"}, nil
		}
		if strings.Contains(host, ".colima/") {
			return action{}, errors.New("Start your selected Colima profile, then check again.")
		}
		if host != "/var/run/docker.sock" && host != home(".docker/run/docker.sock") {
			return action{}, errors.New("Start the selected local Docker service, then check again.")
		}
		if exists("/Applications/Docker.app") {
			return action{"open", "Open Docker Desktop and complete any first-launch prompts"}, nil
		}
		if exists(home("Applications/Docker.app")) || exists(home(".colima/default/docker.sock")) {
			return action{}, errors.New("Start your existing Docker runtime or choose a local context")
		}
		return action{"mac", "Download signed Docker Desktop from desktop.docker.com to /Applications. Approve installation and review first-launch terms."}, nil
	case "windows":

		if exec.CommandContext(ctx, "wsl.exe", "--status").Run() != nil || exec.CommandContext(ctx, "wsl.exe", "--version").Run() != nil {
			return action{}, errors.New("Enable virtualization and WSL 2. Run wsl --install --no-distribution and wsl --update as administrator, restart Windows, then check again.")
		}
		if desktopExe() != "" {
			return action{"open", "Launch Docker Desktop. Review required prompts and terms."}, nil
		}
		return action{"windows", "Download signed Docker Desktop from desktop.docker.com into LocalAppData (per user, WSL 2). Review prompts and restart if requested."}, nil
	case "linux":
		if host != "/var/run/docker.sock" {
			return action{}, errors.New("Start the selected local engine. For rootless Docker use systemctl --user start docker.")
		}
		if !exists("/usr/bin/pkexec") {
			return action{}, errors.New("Install polkit with your package manager or start Docker manually.")
		}
		if exists("/usr/bin/dockerd") {
			return action{"system", "Authorize systemctl start docker via polkit"}, nil
		}
		id, v := distro()
		if !(id == "ubuntu" && (v == "22.04" || v == "24.04" || v == "26.04") || id == "fedora" && (v == "42" || v == "43" || v == "44")) {
			return action{}, fmt.Errorf("Install Docker Engine 28+ for %s %s manually, start it and select a local socket.", id, v)
		}
		for _, pkg := range []string{"docker.io", "docker-compose", "podman-docker", "containerd", "runc", "moby-engine", "docker-ce"} {
			p, args := "/usr/bin/rpm", []string{"-q", pkg}
			if id == "ubuntu" {
				p, args = "/usr/bin/dpkg-query", []string{"-s", pkg}
			}
			if exec.CommandContext(ctx, p, args...).Run() == nil {
				return action{}, fmt.Errorf("Review existing package %s manually before installing Docker CE. Nothing removed.", pkg)
			}
		}
		return action{id, "Authorize signed Docker CE, docker-ce-cli and containerd.io from download.docker.com. Add system repository under /etc and start docker.service."}, nil
	}
	return action{}, errors.New("Install Docker Engine manually")
}

const ubuntu = `set -eu
. /etc/os-release
case "$VERSION_CODENAME" in jammy|noble|resolute) ;; *) exit 1;; esac
install -d -m 0755 /etc/apt/keyrings
key=/etc/apt/keyrings/vertex-docker.asc
repo=/etc/apt/sources.list.d/vertex-docker.list
if ! test -e "$key"; then
 temp=$(mktemp)
 trap 'rm -f "$temp"' EXIT
 curl -fsS --max-time 90 https://download.docker.com/linux/ubuntu/gpg -o "$temp"
 test "$(gpg --show-keys --with-colons "$temp" | awk -F: '$1=="fpr"{print $10;exit}')" = 9DC858229FC7DD38854AE2D88D81803C0EBFCD88
 install -m 0644 "$temp" "$key"
fi
if ! test -e "$repo"; then
 echo "deb [arch=$(dpkg --print-architecture) signed-by=$key] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" > "$repo"
fi
apt-get update
apt-get install -y --no-remove docker-ce docker-ce-cli containerd.io
systemctl start docker`
const fedora = `set -eu
if ! test -e /etc/yum.repos.d/docker-ce.repo; then
 dnf config-manager addrepo --from-repofile=https://download.docker.com/linux/fedora/docker-ce.repo
fi
dnf -y --setopt=docker-ce-stable.gpgcheck=1 install docker-ce docker-ce-cli containerd.io
systemctl start docker`

func download(ctx context.Context, dir string, report func(string)) (string, error) {
	win := runtime.GOOS == "windows"
	file := "Docker.dmg"
	if win {
		file = "Docker Desktop Installer.exe"
	}
	path := filepath.Join(dir, file)
	if exists(path) {
		return path, nil
	}
	req, e := http.NewRequestWithContext(ctx, "GET", "https://desktop.docker.com/"+map[bool]string{true: "win", false: "mac"}[win]+"/main/"+runtime.GOARCH+"/"+file, nil)
	if e != nil {
		return "", e
	}
	c := http.Client{Timeout: 15 * time.Minute, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if len(via) > 5 || r.URL.Scheme != "https" || r.URL.Hostname() != "desktop.docker.com" {
			return errors.New("blocked redirect")
		}
		return nil
	}}
	resp, e := c.Do(req)
	if e != nil {
		return "", errors.New("Docker Desktop installer unavailable. Check internet access.")
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return "", errors.New("Official installer download failed")
	}
	f, e := os.CreateTemp(dir, "download-")
	if e != nil {
		return "", errors.New("Cannot write installer cache")
	}
	defer os.Remove(f.Name())
	defer f.Close()
	buf := make([]byte, 128*1024)
	var total int64
	for {
		n, err := resp.Body.Read(buf)
		total += int64(n)
		if total > 3<<30 {
			return "", errors.New("Unexpected installer size")
		}
		if _, e = f.Write(buf[:n]); e != nil {
			return "", errors.New("Check free disk space")
		}
		if n > 0 {
			msg := fmt.Sprintf("Docker Desktop · %.1f MiB", float64(total)/(1<<20))
			if resp.ContentLength > 0 {
				msg += fmt.Sprintf(" / %.1f MiB", float64(resp.ContentLength)/(1<<20))
			}
			report(msg)
		}
		if err == io.EOF {
			break
		}
		if err != nil {
			return "", errors.New("Installer download interrupted. Retry.")
		}
	}
	if f.Close() != nil || os.Rename(f.Name(), path) != nil {
		return "", errors.New("Cannot save installer")
	}
	return path, nil
}
func install(ctx context.Context, a action, dir string, report func(string)) error {
	report(a.Summary)
	switch a.Kind {
	case "ubuntu", "fedora":
		return command(ctx, "/usr/bin/pkexec", "/bin/sh", "-c", map[string]string{"ubuntu": ubuntu, "fedora": fedora}[a.Kind])
	case "system":
		return command(ctx, "/usr/bin/pkexec", "/usr/bin/systemctl", "start", "docker")
	case "brew", "colima":
		if a.Kind == "brew" {
			if e := command(ctx, brew(), "install", "colima"); e != nil {
				return e
			}
		}
		return command(ctx, filepath.Join(filepath.Dir(brew()), "colima"), "start", "--profile", "vertex", "--runtime", "docker", "--activate=false")
	case "mac", "windows":
		path, e := download(ctx, dir, report)
		if e != nil {
			return e
		}
		report("Verifying Docker Desktop publisher · review the OS installation prompt")
		if a.Kind == "mac" {
			mount, e := os.MkdirTemp(dir, "mount-")
			if e != nil {
				return errors.New("Cannot create mount directory")
			}
			defer os.Remove(mount)
			if e = command(ctx, "/usr/bin/hdiutil", "attach", path, "-readonly", "-nobrowse", "-mountpoint", mount); e != nil {
				if ctx.Err() != nil {
					exec.Command("/usr/bin/hdiutil", "detach", mount).Run()
				} else {
					os.Remove(path)
				}
				return e
			}
			defer exec.Command("/usr/bin/hdiutil", "detach", mount).Run()
			app := filepath.Join(mount, "Docker.app")
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if command(ctx, "/usr/sbin/spctl", "--assess", "--type", "execute", app) != nil || command(ctx, "/usr/bin/codesign", "--verify", "--deep", "--strict", "-R=anchor apple generic and certificate leaf[subject.OU] = \"9BNSXJN65R\" and identifier \"com.docker.docker\"", app) != nil {
				os.Remove(path)
				return errors.New("Docker signature check failed. Download again.")
			}
			if exists("/Applications/Docker.app") {
				return errors.New("Docker appeared during setup. Check again.")
			}
			script := `on run argv
 do shell script (quoted form of (item 1 of argv) & " install") with administrator privileges
end run`
			if e = command(ctx, "/usr/bin/osascript", "-e", script, app+"/Contents/MacOS/install"); e != nil {
				return e
			}
		} else {
			cmd := exec.Command("powershell.exe", "-NoProfile", "-NonInteractive", "-Command", `$ErrorActionPreference="Stop"; $p=$env:VERTEX_INSTALLER; $sig=Get-AuthenticodeSignature -LiteralPath $p; if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN="?Docker Inc\.?[" ,]'){exit 2}; $proc=Start-Process -FilePath $p -ArgumentList 'install','--user' -PassThru -Wait; exit $proc.ExitCode`)
			cmd.Env = append(os.Environ(), "VERTEX_INSTALLER="+path)
			if ctx.Err() != nil {
				return ctx.Err()
			}
			if cmd.Run() != nil {
				os.Remove(path)
				return errors.New("Check Docker publisher, installation prompts and WSL restart requirements. Retry after restart.")
			}
		}
		fallthrough
	case "open":
		if ctx.Err() != nil {
			return ctx.Err()
		}
		report("Finish Docker Desktop setup and review its terms. Waiting for the Linux engine…")
		if runtime.GOOS == "darwin" {
			return command(ctx, "/usr/bin/open", "/Applications/Docker.app")
		}
		if p := desktopExe(); p != "" && exec.Command(p).Start() == nil {
			return nil
		}
		return errors.New("Open Docker Desktop after restart and check again")
	}
	return errors.New("Unknown runtime plan")
}
