//go:build !windows

package setup

import (
	"errors"
	"os/exec"
)

func startDockerConsole(args []string) error {
	docker, err := exec.LookPath("docker")
	if err != nil {
		return err
	}
	for _, term := range []struct{ name, flag string }{
		{"xdg-terminal-exec", "--"}, {"gnome-terminal", "--"}, {"konsole", "-e"}, {"x-terminal-emulator", "-e"}, {"xterm", "-e"},
	} {
		path, err := exec.LookPath(term.name)
		if err != nil {
			continue
		}
		cmd := exec.Command(path, append([]string{term.flag, docker}, args...)...)
		if err := cmd.Start(); err != nil {
			continue
		}
		go func() { _ = cmd.Wait() }()
		return nil
	}
	return errors.New("no supported terminal found; install a desktop terminal and try again")
}
