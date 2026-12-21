package setup

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"sync"
	"time"
	"vertex.local/oncloud/internal/system"
)

type state struct {
	ID, Profile string
	Port        int
	External    bool
}
type Status struct {
	Device                                                                     system.Device
	Docker, Floci, Storage, Link, Plan, PlanID, Action, Step, Problem, Profile string
	Busy, Checking, CanColima, External, CanConnect                            bool
	Connection                                                                 Connection
	Log                                                                        []string
	Started                                                                    int64
}
type plan struct {
	state
	previous         state
	runtime          action
	host             string
	cached, existing bool
}
type Coordinator struct {
	provider provider
	mu       sync.Mutex
	dir      string
	list     ListBuckets
	s        Status
	p        plan
	cancel   context.CancelFunc
}

func New(list ListBuckets) *Coordinator {
	dir, e := os.UserConfigDir()
	if e == nil {
		dir = filepath.Join(dir, "dev.vertex.oncloud", "floci")
	}
	return &Coordinator{provider: providers["aws"], dir: dir, list: list}
}
func token() string { var b [12]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }
func free(port int) bool {
	l, e := net.Listen("tcp4", "127.0.0.1:"+strconv.Itoa(port))
	if e != nil {
		return false
	}
	l.Close()
	return true
}
func lowSpace(size uint64, cached bool) bool { return size > 0 && size < 512<<20 && !cached }
func choosePort(port int) int                { return selectPort(port, free) }
func selectPort(port int, available func(int) bool) int {
	if available(port) {
		return port
	}
	for n := 4567; n < 4620; n++ {
		if n != 4577 && n != 4588 && available(n) {
			return n
		}
	}
	return 0
}
func (c *Coordinator) load() (state, error) {
	var s state
	b, e := os.ReadFile(filepath.Join(c.dir, "connection.json"))
	if os.IsNotExist(e) {
		return state{Port: c.provider.port}, nil
	}
	if e != nil || json.Unmarshal(b, &s) != nil || !regexp.MustCompile("^[a-f0-9]{24}$").MatchString(s.ID) || s.Port < 1 || s.Port > 65535 || (s.Profile != "" && s.Profile != "colima") {
		return state{}, errors.New("Saved connection is unreadable. Review connection.json before retrying.")
	}
	return s, nil
}
func (c *Coordinator) save(s state) error {
	err := errors.New("Could not save local connection settings")
	f, e := os.CreateTemp(c.dir, "state-")
	if e != nil {
		return err
	}
	defer os.Remove(f.Name())
	defer f.Close()
	if json.NewEncoder(f).Encode(s) != nil || f.Sync() != nil || f.Close() != nil || os.Rename(f.Name(), filepath.Join(c.dir, "connection.json")) != nil {
		return err
	}
	return nil
}
func (c *Coordinator) Status() Status {
	c.mu.Lock()
	defer c.mu.Unlock()
	s := c.s
	s.Log = append([]string(nil), s.Log...)
	return s
}
func (c *Coordinator) Cancel() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.cancel != nil {
		c.cancel()
		c.s.Step = "Stopping at the next safe point…"
	}
}
func (c *Coordinator) report(msg string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.s.Step != msg {
		c.s.Step = msg
		if len(c.s.Log) >= 32 {
			c.s.Log = c.s.Log[1:]
		}
		c.s.Log = append(c.s.Log, time.Now().Format("15:04:05")+"  "+msg)
	}
}
func (c *Coordinator) Check(profile string) Status {
	c.mu.Lock()
	if c.cancel != nil {
		c.mu.Unlock()
		return c.Status()
	}
	ctx, cancel := context.WithTimeout(context.Background(), 18*time.Second)
	c.cancel = cancel
	c.s = Status{Checking: true, Step: "Checking local services…", Device: system.Basic()}
	c.mu.Unlock()
	go func() {
		defer cancel()
		s, p, e := c.discover(ctx, profile)
		if e != nil {
			s.Problem = e.Error()
		}
		c.mu.Lock()
		defer c.mu.Unlock()
		c.p = p
		c.s = s
		c.cancel = nil
	}()
	return c.Status()
}
func (c *Coordinator) discover(ctx context.Context, profile string) (Status, plan, error) {
	s := Status{Device: system.Basic(), Docker: "Checking", Storage: "Not checked", Floci: "Not detected", Link: "Not connected"}
	var p plan
	done := make(chan system.Device, 1)
	go func() { done <- system.Inspect() }()
	select {
	case s.Device = <-done:
	case <-time.After(time.Second):
	}
	if c.dir == "" || os.MkdirAll(c.dir, 0700) != nil {
		return s, p, errors.New("Cannot access the user configuration folder")
	}
	f, e := os.CreateTemp(c.dir, "writable-")
	if e != nil {
		return s, p, errors.New("Configuration folder is read-only")
	}
	f.Close()
	os.Remove(f.Name())
	size := disk(c.dir)
	if size != 0 {
		s.Device.Disk = &size
	}
	st, e := c.load()
	if e != nil {
		return s, p, e
	}
	p.previous = st
	if st.ID == "" {
		st.ID = token()
	}
	if runtime.GOOS == "darwin" && brew() != "" {
		s.CanColima = p.previous.ID == "" || st.Profile == "colima"
		if s.CanColima && (profile == "colima" || profile == "default") {
			st.Profile = ""
			if profile == "colima" {
				st.Profile = profile
			}
		}
	}
	s.Profile = st.Profile
	p.state = st
	host, de := socket(st.Profile)
	p.host = host
	d := c.provider.engine(host)
	if de == nil {
		probe, stop := context.WithTimeout(ctx, 3*time.Second)
		de = d.probe(probe)
		stop()
	}
	var inst container
	if de == nil && !st.External {
		s.Docker = d.version + " · linux/" + d.arch
		inst, e = d.inspect(ctx, st.ID)
		if e != nil {
			return s, p, e
		}
		p.existing = inst.ID != ""
		if p.existing {
			p.Port = portOf(inst.HostConfig.PortBindings, c.provider.guest())
			s.Floci = "Managed · " + inst.State.Status
			s.CanColima = false
		}
		vol, e := d.volume(ctx, st.ID, false)
		if e != nil {
			return s, p, e
		}
		if vol {
			s.Storage = "Persistent · " + volume(st.ID)
		} else if p.existing {
			return s, p, errors.New("Managed data volume is missing. Review Docker storage.")
		} else {
			s.Storage = "New persistent volume at /app/data"
		}
		p.cached, e = d.image(ctx)
		if e != nil {
			return s, p, e
		}
		if p.cached && !p.existing {
			s.Floci = c.provider.release + " · image cached"
		}
	} else {
		if de != nil {
			s.Docker = de.Error()
		} else {
			s.Docker = d.version + " · linux/" + d.arch
		}
	}
	if inst.State.Running || !p.existing {
		ports := []int{p.Port}
		if p.Port != c.provider.port && !p.existing && !st.External {
			ports = append(ports, c.provider.port)
		}
		for _, port := range ports {
			con, err := c.provider.verify(ctx, port, inst.State.Running, c.list)
			if con.Identified || inst.State.Running {
				s.Connection = con
				s.Floci = "Floci " + con.Version
				s.Link = con.Endpoint
				p.Port = port
				if err != nil {
					return s, p, err
				}
				if inst.State.Running {
					s.External = false
					return s, p, nil
				}
				s.External = true
				s.Storage = "Externally managed · persistence unknown"
				if st.External && st.Port == port {
					return s, p, nil
				}
				s.Connection.Ready = false
				s.CanConnect = true
				s.PlanID = token()
				s.Action = "Connect existing"
				s.Plan = "Remember this verified local endpoint only. Vertex will not change the external service."
				return s, p, nil
			}
		}
	}
	if st.External {
		return s, p, errors.New("Saved external Floci is offline. Start it and check again.")
	}
	if ctx.Err() != nil {
		return s, p, errors.New("Discovery timed out. Check again.")
	}
	if de != nil && de != stopped {
		return s, p, de
	}
	s.Action = "Auto Setup"
	if de != nil {
		a, err := runtimePlan(ctx, st.Profile, host)
		if err != nil {
			return s, p, err
		}
		p.runtime = a
		s.Plan = a.Summary + " "
		s.Storage = "Reuse or create persistent Docker volume"
		if a.Kind == "mac" || a.Kind == "windows" {
			if size != 0 && size < 3<<30 {
				return s, p, errors.New("Free at least 3 GiB for the installer and Docker Desktop before retrying.")
			}
		}
		if a.Kind == "mac" || a.Kind == "windows" || a.Kind == "brew" || a.Kind == "ubuntu" || a.Kind == "fedora" {
			s.Docker = "Runtime missing"
		} else {
			s.Docker = "Engine stopped"
		}
	}
	if p.existing {
		s.Action = "Start Floci"
		var prefs struct{ Manual bool }
		data, _ := os.ReadFile(filepath.Join(c.dir, "console-"+st.ID+".json"))
		json.Unmarshal(data, &prefs)
		if prefs.Manual {
			s.Action = "Confirm start"
		}
		s.Link = endpoint(p.Port)
		if !free(p.Port) {
			return s, p, errors.New("Managed port occupied. Free it before restarting Floci.")
		}
	} else {
		p.Port = choosePort(p.Port)
		if p.Port == 0 {
			return s, p, errors.New("No available loopback port in 4566–4619")
		}
		if p.Port != c.provider.port {
			s.Link = "Alternate port · " + endpoint(p.Port)
		} else {
			s.Link = endpoint(p.Port)
		}
		if !p.cached {
			s.Plan += "Download Floci " + c.provider.release + " from Docker Hub if missing. "
		}
		if lowSpace(size, p.cached) {
			return s, p, errors.New("Less than 512 MiB free. Free disk space and check again.")
		}
	}
	s.Plan += "Start Floci at " + endpoint(p.Port) + " with persistent Docker storage. Verify local service readiness. Additional disk use depends on the runtime."
	s.PlanID = token()
	return s, p, nil
}

func (c *Coordinator) Start(id string) Status {
	c.mu.Lock()
	if c.cancel != nil || id == "" || id != c.s.PlanID {
		c.mu.Unlock()
		return c.Status()
	}
	p := c.p
	external := c.s.CanConnect
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Minute)
	c.cancel = cancel
	c.s.PlanID = ""
	c.s.Busy = true
	c.s.Started = time.Now().UnixMilli()
	c.s.Step = "Rechecking setup plan"
	c.s.Problem = ""
	c.mu.Unlock()
	go func() {
		defer cancel()
		con, e := c.run(ctx, p, external)
		c.mu.Lock()
		defer c.mu.Unlock()
		c.cancel = nil
		c.s.Busy = false
		c.s.Connection = con
		if e != nil {
			c.s.Problem = e.Error()
			if ctx.Err() == context.Canceled {
				c.s.Problem = "Setup cancelled. Check again to resume."
			}
		} else {
			c.s.External = external
			c.s.Link = con.Endpoint
			c.s.Floci = "Floci " + con.Version
		}
	}()
	return c.Status()
}
func (c *Coordinator) run(ctx context.Context, p plan, external bool) (Connection, error) {
	var zero Connection
	unlock, e := lock(filepath.Join(c.dir, "setup.lock"))
	if e != nil {
		return zero, errors.New("Another setup may be running. Check again after it finishes.")
	}
	defer unlock()
	old, e := c.load()
	if e != nil {
		return zero, e
	}
	changed := errors.New("System or plan changed. Check again to review it.")
	if old != p.previous {
		return zero, changed
	}
	p.External = external
	if external {
		con, e := c.provider.verify(ctx, p.Port, false, c.list)
		if e != nil {
			return zero, e
		}
		if e = c.save(p.state); e != nil {
			return zero, e
		}
		return con, nil
	}
	host, e := socket(p.Profile)
	if e != nil || host != p.host {
		return zero, changed
	}
	d := c.provider.engine(host)
	if err := d.probe(ctx); err != nil {
		if err != stopped || p.runtime.Kind == "" {
			return zero, err
		}
		a, e := runtimePlan(ctx, p.Profile, host)
		if e != nil || a != p.runtime {
			return zero, changed
		}
		if a.Kind == "brew" || a.Kind == "colima" {
			if e = c.save(p.state); e != nil {
				return zero, e
			}
		}
		if e = install(ctx, a, c.dir, c.report); e != nil {
			return zero, e
		}
		c.report("Waiting for Docker · complete OS prompts and first-launch terms")
		wait, stop := context.WithTimeout(ctx, 3*time.Minute)
		defer stop()
		for {
			host, e = socket(p.Profile)
			if e != nil {
				return zero, e
			}
			d = c.provider.engine(host)
			e = d.probe(wait)
			if e == nil {
				break
			}
			if e != stopped {
				return zero, e
			}
			select {
			case <-wait.Done():
				return zero, errors.New("Docker did not start. Review first-launch prompts or restart, then retry.")
			case <-time.After(time.Second):
			}
		}
	}
	inst, e := d.inspect(ctx, p.ID)
	if e != nil {
		return zero, e
	}
	if p.existing && inst.ID == "" {
		return zero, changed
	}
	if inst.ID != "" && portOf(inst.HostConfig.PortBindings, c.provider.guest()) != p.Port {
		return zero, changed
	}
	if !inst.State.Running && !free(p.Port) {
		return zero, changed
	}
	if e = c.save(p.state); e != nil {
		return zero, e
	}
	if inst.ID == "" {
		ok, e := d.image(ctx)
		if e != nil {
			return zero, e
		}
		if !ok {
			if p.cached {
				return zero, changed
			}
			if lowSpace(disk(c.dir), false) {
				return zero, errors.New("Insufficient free space")
			}
			c.report("Pulling Floci " + c.provider.release + " · linux/" + d.arch)
			if e = d.pull(ctx, c.report); e != nil {
				return zero, e
			}
		}
	}
	c.report("Verifying persistent volume")
	ok, e := d.volume(ctx, p.ID, inst.ID == "")
	if e != nil {
		return zero, e
	}
	if !ok {
		return zero, errors.New("Managed volume is missing")
	}
	c.report("Starting Floci on " + endpoint(p.Port))
	if e = d.start(ctx, p.ID, p.Port); e != nil {
		return zero, e
	}
	c.report("Waiting for local service readiness")
	wait, stop := context.WithTimeout(ctx, 90*time.Second)
	defer stop()
	for delay := 300 * time.Millisecond; ; delay = min(delay*2, 4*time.Second) {
		con, e := c.provider.verify(wait, p.Port, true, c.list)
		if e == nil {
			return con, nil
		}
		select {
		case <-wait.Done():
			return zero, fmt.Errorf("Readiness timeout. %w", e)
		case <-time.After(delay):
		}
	}
}
