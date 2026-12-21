package setup

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const label = "dev.vertex.oncloud.installation"
const guest = "4566/tcp"

var absent = errors.New("Docker resource absent")
var remote = errors.New("Select a local Docker context. Remote hosts are blocked.")
var denied = errors.New("Docker access denied. Allow this app to use the local engine or use a rootless context.")
var stopped = errors.New("Docker engine is not responding")
var windowsMode = errors.New("Windows containers are active. Switch Docker Desktop to Linux containers, then check again.")
var incompatible = errors.New("Use Docker Engine 28+ in Linux container mode on ARM64 or AMD64")

func exists(path string) bool { _, e := os.Stat(path); return e == nil }
func home(path string) string { h, _ := os.UserHomeDir(); return filepath.Join(h, path) }
func colimaSocket() string    { return home(".colima/vertex/docker.sock") }
func socket(profile string) (string, error) {
	if profile == "colima" {
		return colimaSocket(), nil
	}
	dir := os.Getenv("DOCKER_CONFIG")
	if dir == "" {
		dir = home(".docker")
	}
	name := os.Getenv("DOCKER_CONTEXT")
	host := os.Getenv("DOCKER_HOST")
	if name == "" && host == "" {
		var cfg struct{ CurrentContext string }
		if b, e := os.ReadFile(filepath.Join(dir, "config.json")); e == nil {
			if json.Unmarshal(b, &cfg) != nil {
				return "", remote
			}
			name = cfg.CurrentContext
		} else if !os.IsNotExist(e) {
			return "", denied
		}
	}
	if name != "" {
		host = ""
		if name != "default" {
			paths, _ := filepath.Glob(filepath.Join(dir, "contexts/meta/*/meta.json"))
			for _, path := range paths {
				var m struct {
					Name      string
					Endpoints struct{ Docker struct{ Host string } }
				}
				b, e := os.ReadFile(path)
				if e == nil && json.Unmarshal(b, &m) == nil && m.Name == name {
					host = m.Endpoints.Docker.Host
					break
				}
			}
			if host == "" {
				return "", remote
			}
		}
	}
	if runtime.GOOS == "windows" {
		if host == "" {
			host = "npipe:////./pipe/docker_engine"
		}
		if host == "npipe:////./pipe/docker_engine" || host == "npipe:////./pipe/dockerDesktopLinuxEngine" {
			return strings.ReplaceAll(strings.TrimPrefix(host, "npipe://"), "/", `\`), nil
		}
		return "", remote
	}
	if host != "" {
		if !strings.HasPrefix(host, "unix:///") {
			return "", remote
		}
		return strings.TrimPrefix(host, "unix://"), nil
	}
	if name == "" {
		for _, p := range []string{home(".docker/run/docker.sock"), home(".docker/desktop/docker.sock"), filepath.Join(os.Getenv("XDG_RUNTIME_DIR"), "docker.sock")} {
			if filepath.IsAbs(p) && exists(p) {
				return p, nil
			}
		}
	}
	return "/var/run/docker.sock", nil
}

type engine struct {
	provider                 provider
	client                   *http.Client
	arch, api, version, host string
}

func newEngine(host string) *engine {
	tr := &http.Transport{DisableKeepAlives: true, DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) { return dial(ctx, host) }}
	return &engine{provider: providers["aws"], host: host, client: &http.Client{Transport: tr, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}
func (d *engine) call(ctx context.Context, method, path string, body, out any) error {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	r, e := d.request(ctx, method, path, body)
	if e != nil {
		return e
	}
	defer r.Close()
	if out == nil {
		return nil
	}
	if json.NewDecoder(io.LimitReader(r, 8<<20)).Decode(out) != nil {
		return errors.New("Malformed Docker response")
	}
	return nil
}
func (d *engine) request(ctx context.Context, method, path string, body any) (io.ReadCloser, error) {
	var buf bytes.Buffer
	if body != nil {
		if e := json.NewEncoder(&buf).Encode(body); e != nil {
			return nil, e
		}
	}
	req, e := http.NewRequestWithContext(ctx, method, "http://docker"+d.api+path, &buf)
	if e != nil {
		return nil, e
	}
	req.Header.Set("Content-Type", "application/json")
	resp, e := d.client.Do(req)
	if e != nil {
		if errors.Is(e, os.ErrPermission) || strings.Contains(e.Error(), "operation not permitted") {
			return nil, denied
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		return nil, stopped
	}
	if resp.StatusCode/100 == 2 {
		return resp.Body, nil
	}
	resp.Body.Close()
	switch resp.StatusCode {
	case 404:
		return nil, absent
	case 401, 403:
		return nil, denied
	case 409:
		return nil, errors.New("Docker name or port conflict. Check again.")
	}
	return nil, fmt.Errorf("Docker returned HTTP %d. Inspect Docker logs and free space, then retry.", resp.StatusCode)
}
func (d *engine) probe(ctx context.Context) error {
	var v struct{ Version, Os, Arch, ApiVersion string }
	if e := d.call(ctx, "GET", "/version", nil, &v); e != nil {
		return e
	}
	major, _ := strconv.Atoi(strings.Split(v.Version, ".")[0])
	if v.Os == "windows" {
		return windowsMode
	}
	if major < 28 || v.Os != "linux" || (v.Arch != "arm64" && v.Arch != "amd64") || !strings.HasPrefix(v.ApiVersion, "1.") {
		return incompatible
	}
	minor, e := strconv.Atoi(v.ApiVersion[2:])
	if e != nil || minor < 48 {
		return incompatible
	}
	d.api = "/v1." + strconv.Itoa(minor)
	d.arch = v.Arch
	d.version = v.Version
	return nil
}
func (d *engine) image(ctx context.Context) (bool, error) {
	var i struct {
		Architecture, Os string
		RepoDigests      []string
	}
	e := d.call(ctx, "GET", "/images/"+d.provider.image()+"/json", nil, &i)
	if e == absent {
		return false, nil
	}
	if e != nil {
		return false, e
	}
	for _, ref := range i.RepoDigests {
		if strings.HasSuffix(ref, "@"+d.provider.digest) && i.Architecture == d.arch && i.Os == "linux" {
			return true, nil
		}
	}
	return false, errors.New("Cached image platform or digest differs. Inspect Docker images before retrying.")
}
func (d *engine) pull(ctx context.Context, progress func(string)) error {
	q := url.Values{"fromImage": {d.provider.repo}, "tag": {d.provider.digest}, "platform": {"linux/" + d.arch}}
	r, e := d.request(ctx, "POST", "/images/create?"+q.Encode(), nil)
	if e != nil {
		return e
	}
	defer r.Close()
	dec := json.NewDecoder(r)
	for {
		var p struct {
			Error, Status  string
			ProgressDetail struct{ Current, Total int64 }
		}
		e = dec.Decode(&p)
		if e == io.EOF {
			break
		}
		if e != nil || p.Error != "" {
			return errors.New("Image download failed. Check Docker Hub connectivity and available disk space.")
		}
		if p.ProgressDetail.Total > 0 {
			progress(fmt.Sprintf("Image layer · %d / %d KiB", p.ProgressDetail.Current/1024, p.ProgressDetail.Total/1024))
		}
	}
	ok, e := d.image(ctx)
	if e != nil {
		return e
	}
	if !ok {
		return errors.New("Pinned image missing after pull")
	}
	return nil
}
func name(id string) string   { return "vertex-floci-" + id }
func volume(id string) string { return name(id) + "-data" }
func (d *engine) volume(ctx context.Context, id string, create bool) (bool, error) {
	var v struct {
		Labels, Options map[string]string
		Driver          string
	}
	e := d.call(ctx, "GET", "/volumes/"+volume(id), nil, &v)
	if e == absent {
		if !create {
			return false, nil
		}
		e = d.call(ctx, "POST", "/volumes/create", map[string]any{"Name": volume(id), "Labels": d.provider.labels(id)}, nil)
		if e != nil {
			return false, e
		}
		return d.volume(ctx, id, false)
	}
	if e != nil {
		return false, e
	}
	if !d.provider.owns(v.Labels, id) || v.Driver != "local" || len(v.Options) != 0 {
		return false, errors.New("Unrecognized volume. Existing storage left untouched.")
	}
	return true, nil
}

type binding struct{ HostIp, HostPort string }
type ports map[string][]binding
type container struct {
	ID    string
	State struct {
		Running bool
		Status  string
	}
	Config struct {
		Image  string
		Labels map[string]string
		Env    []string
	}
	Mounts     []struct{ Type, Name, Destination string }
	HostConfig struct {
		NetworkMode                 string
		Privileged, PublishAllPorts bool
		PortBindings                ports
	}
	NetworkSettings struct{ Ports ports }
}

func portOf(ps ports, guest string) int {
	for key, v := range ps {
		if key != guest && len(v) > 0 {
			return 0
		}
	}
	b := ps[guest]
	if len(b) != 1 || b[0].HostIp != "127.0.0.1" {
		return 0
	}
	n, _ := strconv.Atoi(b[0].HostPort)
	if n < 1 || n > 65535 {
		return 0
	}
	return n
}

var env = []string{"FLOCI_STORAGE_MODE=persistent", "FLOCI_STORAGE_PERSISTENT_PATH=/app/data"}

func (c container) safe(id string) bool { return c.matches(id, providers["aws"]) }
func (c container) matches(id string, pin provider) bool {
	guest, env := pin.guest(), pin.env()
	h := c.HostConfig
	if id == "" || c.ID == "" || !pin.owns(c.Config.Labels, id) || c.Config.Image != pin.image() || h.Privileged || h.PublishAllPorts || h.NetworkMode != "bridge" || len(c.Mounts) != 1 {
		return false
	}
	m := c.Mounts[0]
	for _, want := range env {
		found := false
		for _, v := range c.Config.Env {
			if v == want {
				found = true
			}
		}
		if !found {
			return false
		}
	}
	p := portOf(h.PortBindings, guest)
	return m.Type == "volume" && m.Name == volume(id) && m.Destination == "/app/data" && p > 0 && (!c.State.Running || portOf(c.NetworkSettings.Ports, guest) == p)
}
func (d *engine) inspect(ctx context.Context, id string) (container, error) {
	var c container
	e := d.call(ctx, "GET", "/containers/"+name(id)+"/json", nil, &c)
	if e == absent {
		return container{}, nil
	}
	if e == nil && !c.matches(id, d.provider) {
		return container{}, errors.New("Container ownership, image, storage or binding differs. Nothing changed.")
	}
	return c, e
}
func (d *engine) payload(id string, port int) map[string]any {
	guest, env, Image := d.provider.guest(), d.provider.env(), d.provider.image()
	return map[string]any{"Image": Image, "Labels": d.provider.labels(id), "Env": env,
		"ExposedPorts": map[string]any{guest: struct{}{}},
		"HostConfig":   map[string]any{"NetworkMode": "bridge", "PortBindings": ports{guest: {{"127.0.0.1", strconv.Itoa(port)}}}, "Mounts": []map[string]string{{"Type": "volume", "Source": volume(id), "Target": "/app/data"}}}}
}
func (d *engine) start(ctx context.Context, id string, port int) error {
	c, e := d.inspect(ctx, id)
	if e != nil {
		return e
	}
	if c.ID == "" {
		if !free(port) {
			return errors.New("Selected port is busy. Check again to choose a new port.")
		}
		e = d.call(ctx, "POST", "/containers/create?name="+name(id), d.payload(id, port), nil)
		if e != nil {
			return e
		}
		c, e = d.inspect(ctx, id)
		if e != nil {
			return e
		}
	}
	if c.ID == "" || portOf(c.HostConfig.PortBindings, d.provider.guest()) != port {
		return errors.New("Container binding changed. Check again.")
	}
	if !c.State.Running {
		if !free(port) {
			return errors.New("Managed port in use. Free the port and retry.")
		}
		if e = d.call(ctx, "POST", "/containers/"+url.PathEscape(c.ID)+"/start", nil, nil); e != nil {
			return e
		}
	}
	c, e = d.inspect(ctx, id)
	if e != nil {
		return e
	}
	if !c.State.Running || portOf(c.NetworkSettings.Ports, d.provider.guest()) != port {
		return errors.New("Floci failed to start with the expected loopback binding")
	}
	return nil
}
