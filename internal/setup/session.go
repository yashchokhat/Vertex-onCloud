package setup

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type Picker func(kind, name string) []string
type Signer func(context.Context, *http.Request, string, string) error
type Desktop struct {
	mu       sync.Mutex
	current  *session
	list     ListBuckets
	pick     Picker
	sign     Signer
	capacity *CapacityTracker
}
type session struct {
	ctx      context.Context
	stop     context.CancelFunc
	c        *Coordinator
	key      string
	mu       sync.Mutex
	files    map[string]fileRef
	transfer context.CancelFunc
	bytes    atomic.Int64
	creating sync.Mutex
	pending  map[string]pendingCreate
}
type Request struct {
	Provider, Session, Method, Arg, Region, Bucket, Key, Version, Prefix, Cursor, Token, Confirm string
	Versions, Overwrite                                                                          bool
	Settings                                                                                     Settings
	Objects                                                                                      []Object
	IDs                                                                                          []string
	Tags                                                                                         []EC2Tag
	Launch                                                                                       *EC2LaunchSpec
}
type Reply struct {
	Data  any
	Error string
}

func NewDesktop(list ListBuckets, pick Picker, sign Signer) *Desktop {
	return &Desktop{list: list, pick: pick, sign: sign, capacity: newCapacityTracker()}
}
func (d *Desktop) Busy() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	if s := d.current; s != nil {
		s.mu.Lock()
		defer s.mu.Unlock()
		return s.c.Status().Busy || s.transfer != nil
	}
	return false
}
func (d *Desktop) Cancel() {
	d.mu.Lock()
	defer d.mu.Unlock()
	if s := d.current; s != nil {
		s.c.Cancel()
		s.cancelTransfer()
	}
}
func (s *session) cancelTransfer() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.transfer != nil {
		s.transfer()
	}
}
func (d *Desktop) Dispatch(q Request) Reply {
	data, e := d.handle(q)
	if e != nil {
		return Reply{Error: e.Error()}
	}
	return Reply{Data: data}
}
func (d *Desktop) handle(q Request) (any, error) {
	if q.Method == "env:check" {
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return CheckEnvironment(ctx), nil
	}
	p, ok := providers[q.Provider]
	if !ok {
		return nil, errors.New("Unknown provider")
	}
	if !p.isAvailable() {
		if q.Method == "probe" {
			return "Pending", nil
		}
		return nil, errors.New("This provider is pending and not available yet.")
	}
	if q.Method == "probe" {
		return p.probe(d.list), nil
	}
	d.mu.Lock()
	if q.Method == "select" {
		if d.current != nil {
			d.current.stop()
			d.current.c.Cancel()
		}
		ctx, stop := context.WithCancel(context.Background())
		s := &session{ctx: ctx, stop: stop, key: token(), c: p.coordinator(d.list), files: map[string]fileRef{}, pending: map[string]pendingCreate{}}
		d.current = s
		d.mu.Unlock()
		return s.key, nil
	}
	s := d.current
	if s == nil || s.key != q.Session || s.c.provider.ID != q.Provider {
		d.mu.Unlock()
		return nil, errors.New("Connection has changed")
	}
	if q.Method == "leave" {
		s.stop()
		s.c.Cancel()
		d.current = nil
		d.mu.Unlock()
		return true, nil
	}
	d.mu.Unlock()
	c := s.c
	switch q.Method {
	case "check":
		return c.Check(q.Arg), nil
	case "status":
		return c.Status(), nil
	case "start":
		return c.Start(q.Arg), nil
	case "cancel":
		c.Cancel()
		return c.Status(), nil
	case "cancelTransfer":
		s.cancelTransfer()
		return true, nil
	case "progress":
		return s.bytes.Load(), nil
	}
	status := c.Status()
	if !status.Connection.Ready {
		return nil, errors.New("Reconnect to the selected provider")
	}
	st, e := c.load()
	if e != nil || st.ID == "" || endpoint(st.Port) != status.Connection.Endpoint {
		return nil, errors.New("Connection changed. Reconnect.")
	}
	pref := filepath.Join(c.dir, "console-"+st.ID+".json")
	switch q.Method {
	case "preferences":
		b, _ := os.ReadFile(pref)
		if len(b) > 0 && len(b) < 65536 && json.Valid(b) {
			return json.RawMessage(b), nil
		}
		return nil, nil
	case "save":
		if len(q.Arg) > 65536 || !json.Valid([]byte(q.Arg)) {
			return nil, errors.New("Invalid console preferences")
		}
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.ctx.Err() != nil {
			return nil, s.ctx.Err()
		}
		f, e := os.CreateTemp(c.dir, "prefs-")
		if e != nil {
			return nil, errors.New("Cannot save preferences")
		}
		defer os.Remove(f.Name())
		_, e = f.WriteString(q.Arg)
		if f.Close() != nil || e != nil || os.Rename(f.Name(), pref) != nil {
			return nil, errors.New("Cannot save preferences")
		}
		return true, nil
	case "test":
		ctx, end := context.WithTimeout(s.ctx, 12*time.Second)
		defer end()
		return p.verify(ctx, st.Port, !st.External, d.list)
	}
	if p.ID != "aws" || !validRegion.MatchString(q.Region) {
		return nil, errors.New("Select a valid AWS connection and region")
	}
	if q.Method == "cli" {
		cmd := strings.Replace(example(endpoint(st.Port)), Region, q.Region, 1)
		if q.Bucket != "" {
			if !ValidBucket(q.Bucket) {
				return nil, errors.New("Invalid bucket name")
			}
			cmd = strings.Replace(cmd, "list-buckets", "list-objects-v2 --bucket "+q.Bucket, 1)
		}
		return cmd, nil
	}
	ctx, end := context.WithTimeout(s.ctx, 30*time.Minute)
	defer end()
	if q.Method == "upload" || q.Method == "download" || q.Method == "empty" {
		s.mu.Lock()
		if s.transfer != nil {
			s.mu.Unlock()
			return nil, errors.New("Transfer already running")
		}
		s.bytes.Store(0)
		s.transfer = end
		s.mu.Unlock()
		defer func() { s.mu.Lock(); s.transfer = nil; s.mu.Unlock() }()
	}
	if strings.HasPrefix(q.Method, "ec2:") {
		client := localClient(st.Port)
		var h struct{ Status, Cloud string }
		if readControl(ctx, client, endpoint(st.Port), "health", &h) != nil || h.Cloud != "aws" || h.Status != "UP" {
			return nil, errors.New("AWS connection lost. Check Local connection.")
		}
		client.Timeout = 60 * time.Second
		return d.ec2Handle(s, st, ec2API{ctx, client, endpoint(st.Port), q.Region}, q)
	}
	if strings.HasPrefix(q.Method, "lambda:") {
		client := localClient(st.Port)
		var h struct{ Status, Cloud string }
		if readControl(ctx, client, endpoint(st.Port), "health", &h) != nil || h.Cloud != "aws" || h.Status != "UP" {
			return nil, errors.New("AWS connection lost. Check Local connection.")
		}
		client.Timeout = 60 * time.Second
		return LambdaAPI{ctx, client, endpoint(st.Port), q.Region}.handle(q)
	}
	if strings.HasPrefix(q.Method, "ecs:") {
		client := localClient(st.Port)
		var h struct{ Status, Cloud string }
		if readControl(ctx, client, endpoint(st.Port), "health", &h) != nil || h.Cloud != "aws" || h.Status != "UP" {
			return nil, errors.New("AWS connection lost. Check Local connection.")
		}
		client.Timeout = 60 * time.Second
		return ECSAPI{ctx, client, endpoint(st.Port), q.Region}.handle(q)
	}
	client := localClient(st.Port)
	var h struct{ Status, Cloud string }
	if readControl(ctx, client, endpoint(st.Port), "health", &h) != nil || h.Cloud != "aws" || h.Status != "UP" {
		return nil, errors.New("AWS connection lost. Check Local connection.")
	}
	client.Timeout = 30 * time.Minute
	a := api{ctx, client, endpoint(st.Port), q.Region, d.sign}
	return s.s3(a, q, d.pick)
}
