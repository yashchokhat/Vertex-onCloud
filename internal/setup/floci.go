package setup

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const Release = "2.7.0"
const Region = "ap-south-1"
const Digest = "sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687"
const Image = "floci/floci@" + Digest

type ListBuckets func(context.Context, *http.Client, string) error
type Connection struct {
	Version, Endpoint, Checked, CLI string
	Services                        int
	Defaults, Catalog               map[string]string
	Degraded                        bool
	Identified, Ready               bool
}

func endpoint(port int) string { return "http://127.0.0.1:" + strconv.Itoa(port) }

type guard struct {
	host string
	base http.RoundTripper
}

func (g guard) RoundTrip(r *http.Request) (*http.Response, error) {
	if r.URL.Scheme != "http" || r.URL.Host != g.host || r.URL.User != nil || (r.Host != "" && r.Host != g.host) || r.URL.Opaque != "" {
		return nil, errors.New("blocked non-local endpoint")
	}
	return g.base.RoundTrip(r)
}
func localClient(port int) *http.Client {
	host := "127.0.0.1:" + strconv.Itoa(port)
	return &http.Client{Timeout: 4 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("redirect blocked") }, Transport: guard{host, &http.Transport{DisableKeepAlives: true, DialContext: func(ctx context.Context, _, addr string) (net.Conn, error) {
		if addr != host || port < 1 || port > 65535 {
			return nil, errors.New("invalid local target")
		}
		return (&net.Dialer{}).DialContext(ctx, "tcp4", host)
	}}}}
}
func readControl(ctx context.Context, c *http.Client, base, path string, v any) error {
	route := "/_floci/" + path
	if path == "ready" {
		route = "/ready"
	}
	req, err := http.NewRequestWithContext(ctx, "GET", base+route, nil)
	if err != nil {
		return err
	}
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return errors.New("unexpected control response")
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 1048577))
	if err != nil || len(b) > 1048576 {
		return errors.New("invalid control response")
	}
	return json.Unmarshal(b, v)
}

func verify(ctx context.Context, port int, managed bool, list ListBuckets) (Connection, error) {
	return providers["aws"].verify(ctx, port, managed, list)
}
func (p provider) verify(ctx context.Context, port int, managed bool, list ListBuckets) (Connection, error) {
	if port < 1 || port > 65535 {
		return Connection{}, errors.New("Invalid loopback endpoint")
	}
	return p.verifyWith(ctx, port, managed, list, localClient(port))
}
func verifyWith(ctx context.Context, port int, managed bool, list ListBuckets, c *http.Client) (Connection, error) {
	return providers["aws"].verifyWith(ctx, port, managed, list, c)
}
func (p provider) verifyWith(ctx context.Context, port int, managed bool, list ListBuckets, c *http.Client) (Connection, error) {
	s := Connection{Endpoint: endpoint(port), Version: "Unknown"}
	var h struct {
		Status, Cloud, Version string
		Services               map[string]json.RawMessage
	}
	if readControl(ctx, c, s.Endpoint, "health", &h) != nil || h.Cloud != p.ID {
		return s, errors.New("No matching Floci health response")
	}
	s.Identified = true
	if h.Status != "UP" {
		return s, errors.New("Floci is starting or unavailable")
	}
	var info manifest
	if readControl(ctx, c, s.Endpoint, "info", &info) == nil && h.Version == "" {
		h.Version = info.Version
	}
	if len(h.Version) > 0 && len(h.Version) < 64 && strings.IndexFunc(h.Version, func(r rune) bool {
		return !strings.ContainsRune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+._-", r)
	}) < 0 {
		s.Version = h.Version
	}
	if e := parseManifest(&s, p.ID, h.Services, info); e != nil {
		return s, e
	}
	if managed && s.Version != p.release {
		return s, errors.New("Managed Floci version does not match " + p.release)
	}
	var init struct{ Completed struct{ Ready bool } }
	if err := readControl(ctx, c, s.Endpoint, "init", &init); (managed && err != nil) || (err == nil && !init.Completed.Ready) {
		return s, errors.New("Waiting for Floci initialization")
	}
	if p.ID == "az" {
		var ready struct{ Status string }
		if readControl(ctx, c, s.Endpoint, "ready", &ready) != nil || ready.Status != "UP" {
			return s, errors.New("Waiting for Azure readiness")
		}
	}
	if p.ID == "aws" {
		if err := list(ctx, c, s.Endpoint); err != nil {
			return s, errors.New("Floci is up but S3 ListBuckets failed. Check local S3 access and service settings.")
		}
		s.CLI = example(s.Endpoint)
	}
	s.Ready = true
	s.Checked = time.Now().Format(time.RFC3339)

	return s, nil
}
func example(base string) string {
	args := "aws --endpoint-url " + base + " --region " + Region + " --no-cli-pager s3api list-buckets"
	if runtime.GOOS == "windows" {
		return "powershell.exe -NoProfile -Command '$env:AWS_ACCESS_KEY_ID=\"test\"; $env:AWS_SECRET_ACCESS_KEY=\"test\"; $env:AWS_SESSION_TOKEN=$null; $env:AWS_PROFILE=$null; $env:AWS_DEFAULT_PROFILE=$null; $env:AWS_CONFIG_FILE=\"NUL\"; $env:AWS_SHARED_CREDENTIALS_FILE=\"NUL\"; $env:NO_PROXY=\"127.0.0.1\"; $env:AWS_EC2_METADATA_DISABLED=\"true\"; " + args + "'"
	}
	return "(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy; AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 " + args + ")"
}

// Reject HTML error pages or an unrelated service returning 200 before the SDK decodes them.
func validateS3(r io.Reader) error {
	var root struct {
		XMLName xml.Name `xml:"ListAllMyBucketsResult"`
	}
	if err := xml.NewDecoder(io.LimitReader(r, 8<<20)).Decode(&root); err != nil {
		return fmt.Errorf("invalid ListBuckets response: %w", err)
	}
	return nil
}
