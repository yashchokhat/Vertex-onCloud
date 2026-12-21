package setup

import (
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func response(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}
}
func TestLocalScope(t *testing.T) {
	t.Setenv("AWS_PROFILE", "not-used")
	t.Setenv("AWS_ACCESS_KEY_ID", "wrong")
	t.Setenv("HTTP_PROXY", "http://invalid")
	c := localClient(4566)
	g := c.Transport.(guard)
	if g.base.(*http.Transport).Proxy != nil {
		t.Fatal("proxy enabled")
	}
	hit := 0
	g.base = transport(func(r *http.Request) (*http.Response, error) {
		hit++
		resp := response(302, "")
		resp.Header.Set("Location", "https://s3.amazonaws.com")
		return resp, nil
	})
	c.Transport = g
	for _, u := range []string{"https://s3.amazonaws.com", "http://127.0.0.1:4567", "http://bad@127.0.0.1:4566", "http://localhost:4566", endpoint(4566)} {
		if _, e := c.Get(u); e == nil {
			t.Fatal(u)
		}
	}
	if hit != 1 {
		t.Fatal(hit)
	}
	if _, e := verify(t.Context(), 0, false, LocalList); e == nil {
		t.Fatal("missing endpoint")
	}
}
func TestFloci(t *testing.T) {
	t.Setenv("AWS_PROFILE", "unrelated")
	const ok = `{"status":"UP","cloud":"aws","version":"2.7.0"}`
	const init = `{"completed":{"ready":true}}`
	const buckets = "<ListAllMyBucketsResult><Buckets/></ListAllMyBucketsResult>"
	for _, tt := range []struct {
		name, health, init, xml string
		managed, ready, called  bool
	}{
		{"empty", ok, init, buckets, true, true, true},
		{"external", `{"cloud":"aws","status":"UP"}`, "", buckets, false, true, true},
		{"wrong", `{"cloud":"azure","status":"UP"}`, init, buckets, false, false, false},
		{"malformed", "{", init, buckets, false, false, false},
		{"wrong version", `{"cloud":"aws","status":"UP","version":"1"}`, init, buckets, true, false, false},
		{"pending", ok, "{}", buckets, true, false, false},
		{"disabled", ok, init, "", true, false, true},
		{"html", ok, init, "<html/>", true, false, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			called := false
			c := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
				if r.URL.Host != "127.0.0.1:4566" || r.Method != "GET" {
					t.Fatal(r.URL)
				}
				switch r.URL.Path {
				case "/_floci/health":
					return response(200, tt.health), nil
				case "/_floci/init":
					return response(200, tt.init), nil
				case "/_floci/info":
					return response(404, ""), nil
				case "/":
					called = true
					if a := r.Header.Get("Authorization"); !strings.Contains(a, "Credential=test/") || !strings.Contains(a, "/ap-south-1/s3/") {
						t.Fatal("unexpected signing")
					}
					if tt.xml == "" {
						return response(403, ""), nil
					}
					return response(200, tt.xml), nil
				}
				return nil, errors.New("unknown route")
			})}
			con, e := verifyWith(t.Context(), 4566, tt.managed, LocalList, c)
			if (e == nil) != tt.ready || con.Ready != tt.ready || called != tt.called {
				t.Fatal(con, e, called)
			}
		})
	}
}
func TestDockerRemote(t *testing.T) {
	t.Setenv("DOCKER_CONTEXT", "")
	t.Setenv("DOCKER_HOST", "ssh://host")
	if _, e := socket(""); e != remote {
		t.Fatal(e)
	}
	dir := t.TempDir()
	t.Setenv("DOCKER_CONFIG", dir)
	t.Setenv("DOCKER_HOST", "")
	if e := os.WriteFile(filepath.Join(dir, "config.json"), []byte(`{"currentContext":"remote"}`), 0600); e != nil {
		t.Fatal(e)
	}
	if _, e := socket(""); e != remote {
		t.Fatal(e)
	}
}
func TestOwnership(t *testing.T) {
	id := token()
	var c container
	c.Config.Image = Image
	c.Config.Labels = map[string]string{label: id}
	c.Config.Env = env
	c.ID = "example"
	c.HostConfig.NetworkMode = "bridge"
	c.HostConfig.PortBindings = ports{guest: {{"127.0.0.1", "4567"}}}
	c.Mounts = append(c.Mounts, struct{ Type, Name, Destination string }{"volume", volume(id), "/app/data"})
	if !c.safe(id) || c.safe(token()) {
		t.Fatal("incorrect owner")
	}
	c.State.Running = true
	if c.safe(id) {
		t.Fatal("missing binding")
	}
	c.NetworkSettings.Ports = c.HostConfig.PortBindings
	if !c.safe(id) {
		t.Fatal("valid binding")
	}
	c.HostConfig.Privileged = true
	if c.safe(id) {
		t.Fatal("privileged")
	}
	c.HostConfig.Privileged = false
	c.NetworkSettings.Ports[guest][0].HostIp = "0.0.0.0"
	if c.safe(id) {
		t.Fatal("public binding")
	}
}
func TestSetupStateAndLock(t *testing.T) {
	c := New(LocalList)
	c.dir = t.TempDir()
	release, e := lock(filepath.Join(c.dir, "setup.lock"))
	if e != nil {
		t.Fatal(e)
	}
	defer release()
	st := state{ID: token(), Port: 4567}
	if e = c.save(st); e != nil {
		t.Fatal(e)
	}
	if got, e := c.load(); e != nil || got != st {
		t.Fatal(got, e)
	}
	c.s.PlanID = "valid"
	if c.Start("stale").Busy {
		t.Fatal("stale plan started")
	}
	c.Start("valid")
	c.Start("valid")
	for i := 0; i < 100 && c.Status().Busy; i++ {
		time.Sleep(time.Millisecond)
	}
	if !strings.Contains(c.Status().Problem, "Another setup") || c.Status().PlanID != "" {
		t.Fatal(c.Status())
	}
	ctx, cancel := context.WithCancel(t.Context())
	c.cancel = cancel
	c.Cancel()
	if ctx.Err() != context.Canceled {
		t.Fatal("cancel")
	}
}
func TestDockerResponses(t *testing.T) {
	for _, tt := range []struct {
		code int
		body string
		want error
	}{
		{403, "", denied}, {200, `{"Version":"27.5.0","Os":"linux","Arch":"amd64","ApiVersion":"1.47"}`, incompatible},
		{200, `{"Version":"29.0.0","Os":"windows","Arch":"amd64","ApiVersion":"1.50"}`, windowsMode},
		{200, `{"Version":"29.2.0","Os":"linux","Arch":"arm64","ApiVersion":"1.50"}`, nil},
	} {
		d := newEngine("")
		d.client.Transport = transport(func(*http.Request) (*http.Response, error) { return response(tt.code, tt.body), nil })
		if e := d.probe(t.Context()); e != tt.want {
			t.Fatal(e)
		}
	}
	d := newEngine("")
	d.client.Transport = transport(func(*http.Request) (*http.Response, error) { return response(200, `{"error":"registry offline"}`), nil })
	if d.pull(t.Context(), func(string) {}) == nil {
		t.Fatal("failed pull accepted")
	}
}

func TestPlanRecovery(t *testing.T) {
	if p := selectPort(4566, func(n int) bool { return n == 4568 }); p != 4568 {
		t.Fatal("wrong fallback")
	}
	if selectPort(4566, func(int) bool { return false }) != 0 {
		t.Fatal("should report occupied ports")
	}
	if !lowSpace(1024, false) || lowSpace(1024, true) || lowSpace(0, false) {
		t.Fatal("incorrect disk guard")
	}
	c := New(LocalList)
	c.dir = t.TempDir()
	if e := c.save(state{ID: token(), Port: 4567}); e != nil {
		t.Fatal(e)
	}
	if _, e := c.run(t.Context(), plan{previous: state{Port: 4566}}, false); e == nil || !strings.Contains(e.Error(), "changed") {
		t.Fatal("stale plan not rejected")
	}
	if e := os.WriteFile(filepath.Join(c.dir, "connection.json"), []byte("{"), 0600); e != nil {
		t.Fatal(e)
	}
	if _, e := c.load(); e == nil {
		t.Fatal("corrupt file accepted")
	}
}
func TestStoppedAndCancelled(t *testing.T) {
	d := newEngine("")
	d.client.Transport = transport(func(*http.Request) (*http.Response, error) { return nil, errors.New("not listening") })
	if e := d.probe(t.Context()); e != stopped {
		t.Fatal(e)
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if e := command(ctx, "never-run"); !errors.Is(e, context.Canceled) {
		t.Fatal(e)
	}
}
