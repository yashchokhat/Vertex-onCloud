package setup

import (
	"context"
	"encoding/json"
	"errors"
	"path/filepath"
	"strconv"
	"time"
)

type provider struct {
	ID, repo, release, digest, prefix string
	port                              int
	available                         bool
}

var providers = map[string]provider{
	"aws": {"aws", "floci/floci", Release, Digest, "FLOCI", 4566, true},
	"az":  {"az", "floci/floci-az", "0.20.0", "sha256:8e1a114d6c322691e48880dfb8f52b42b62808d86366b962621f948b0aa637f3", "FLOCI_AZ", 4577, false},
	"gcp": {"gcp", "floci/floci-gcp", "0.16.0", "sha256:0c739d6decbd18119713e3945c313a1b5bb409ff8aa872a5c11162912e63a921", "FLOCI_GCP", 4588, false},
	"oci": {"oci", "", "", "", "", 0, false},
}

func (p provider) isAvailable() bool { return p.available }

const cloudLabel = "dev.vertex.oncloud.provider"

func (p provider) image() string { return p.repo + "@" + p.digest }
func (p provider) guest() string { return strconv.Itoa(p.port) + "/tcp" }
func (p provider) env() []string {
	return []string{p.prefix + "_STORAGE_MODE=persistent", p.prefix + "_STORAGE_PERSISTENT_PATH=/app/data"}
}
func (p provider) labels(id string) map[string]string {
	return map[string]string{label: id, cloudLabel: p.ID}
}
func (p provider) owns(l map[string]string, id string) bool {
	return id != "" && l[label] == id && (l[cloudLabel] == p.ID || p.ID == "aws" && l[cloudLabel] == "")
}
func (p provider) engine(host string) *engine { d := newEngine(host); d.provider = p; return d }
func (p provider) coordinator(list ListBuckets) *Coordinator {
	c := New(list)
	c.provider = p
	// Keep the original AWS location and installation ID. No rename or data copy.
	if p.ID != "aws" && c.dir != "" {
		c.dir = filepath.Join(c.dir, p.ID)
	}
	return c
}
func (p provider) probe(list ListBuckets) string {
	c := p.coordinator(list)
	st, e := c.load()
	if e != nil {
		return "Check on open"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	if st.ID == "" {
		return "Check on open"
	}
	if !st.External {
		host, err := socket(st.Profile)
		if err != nil {
			return "Check on open"
		}
		d := p.engine(host)
		if d.probe(ctx) != nil {
			return "Check on open"
		}
		item, err := d.inspect(ctx, st.ID)
		if err != nil || item.ID == "" {
			return "Check on open"
		}
		if !item.State.Running {
			return "Stopped"
		}
		if portOf(item.NetworkSettings.Ports, p.guest()) != st.Port {
			return "Check on open"
		}
	}
	if _, e = p.verify(ctx, st.Port, !st.External, list); e == nil {
		return "Ready"
	}
	return "Check on open"
}
func parseManifest(s *Connection, cloud string, health map[string]json.RawMessage, info manifest) error {
	if info.Cloud != "" && info.Cloud != cloud || info.Version != "" && s.Version != "Unknown" && info.Version != s.Version {
		return errors.New("Floci manifest conflicts with the selected provider")
	}
	s.Defaults = map[string]string{}
	s.Catalog = map[string]string{}
	for _, k := range []string{"account_id", "region", "tenant_id", "subscription_id", "location", "project_id"} {
		var v string
		if json.Unmarshal(info.Defaults[k], &v) == nil && len(v) <= 160 {
			s.Defaults[k] = v
		}
	}
	if s.Defaults["project_id"] == "" {
		s.Defaults["project_id"] = info.DefaultProject
	}
	s.Degraded = len(info.Services) == 0 || len(s.Defaults) == 0 || info.Cloud == ""
	for _, set := range []map[string]json.RawMessage{health, info.Services} {
		for k, raw := range set {
			var v string
			json.Unmarshal(raw, &v)
			switch v {
			case "enabled", "running", "available":
				v = "Enabled"
			case "disabled", "stopped":
				v = "Disabled"
			default:
				v = "Unknown"
			}
			s.Catalog[k] = v
		}
	}
	s.Services = len(s.Catalog)
	return nil
}

type manifest struct {
	Cloud, Version, DefaultProject string
	Defaults, Services             map[string]json.RawMessage
}
