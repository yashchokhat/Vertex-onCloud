//go:build flocismoke

package setup

import (
	"bytes"
	"context"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

// Smoke uses only a cached image, a separate installation ID, an ephemeral
// loopback binding and an empty working directory. Never reset a user service.
func Smoke(ctx context.Context, report func(string)) (result error) {
	for _, cloud := range []string{"gcp", "az", "aws"} {
		report("Testing " + cloud)
		if err := testCloud(ctx, providers[cloud], report); err != nil {
			report(fmt.Sprintf("%s: %v", cloud, err))
			result = err
		}
	}
	return result
}
func testCloud(ctx context.Context, pin provider, report func(string)) (result error) {
	host, e := socket("")
	if e != nil {
		return e
	}
	d := pin.engine(host)
	if e = d.probe(ctx); e != nil {
		return e
	}
	ok, e := d.image(ctx)
	if e != nil {
		return e
	}
	if !ok {
		report("Pulling " + pin.image())
		if e = d.pull(ctx, func(string) {}); e != nil {
			return e
		}
	}
	dir, e := os.MkdirTemp("", "vertex-smoke-")
	if e != nil {
		return e
	}
	defer os.RemoveAll(dir)
	l, e := net.Listen("tcp4", "127.0.0.1:0")
	if e != nil {
		return e
	}
	port := l.Addr().(*net.TCPAddr).Port
	l.Close()
	id := token()
	if v, e := d.volume(ctx, id, false); e != nil || v {
		return errors.New("Expected unused test volume name")
	}
	if v, e := d.inspect(ctx, id); e != nil || v.ID != "" {
		return errors.New("Expected unused test container name")
	}
	defer func() {
		cleanup, stop := context.WithTimeout(context.Background(), 30*time.Second)
		defer stop()
		inst, e := d.inspect(cleanup, id)
		if e == nil && inst.ID != "" {
			e = d.call(cleanup, "DELETE", "/containers/"+inst.ID+"?force=1", nil, nil)
		}
		if e == nil {
			var ok bool
			ok, e = d.volume(cleanup, id, false)
			if ok && e == nil {
				e = d.call(cleanup, "DELETE", "/volumes/"+volume(id), nil, nil)
			}
		}
		if e != nil {
			result = fmt.Errorf("Review test resources %s: %w", name(id), e)
			return
		}
		report("Removed temporary container and volume")
	}()
	c := pin.coordinator(LocalList)
	c.dir = dir
	p := plan{previous: state{Port: pin.port}, state: state{ID: id, Port: port}, host: host, cached: true}
	report("Starting cached Floci on " + endpoint(port))
	con, e := c.run(ctx, p, false)
	if e != nil {
		return e
	}
	report(fmt.Sprintf("%s · %d services · %v", con.Version, con.Services, con.Defaults))
	if pin.ID != "aws" {
		resource := "vertex-" + id
		method, path, read, body := "POST", "/storage/v1/b?project="+url.QueryEscape(con.Defaults["project_id"]), "/storage/v1/b/"+resource, `{"name":"`+resource+`"}`
		if pin.ID == "az" {
			path = "/devstoreaccount1/" + resource + "?restype=container"
			method, read, body = "PUT", "/devstoreaccount1?comp=list", ""
		}
		request := func(verb, route, payload string) error {
			r, err := http.NewRequestWithContext(ctx, verb, endpoint(port)+route, strings.NewReader(payload))
			if err != nil {
				return err
			}
			r.Header.Set("Content-Type", "application/json")
			res, err := localClient(port).Do(r)
			if err != nil {
				return err
			}
			defer res.Body.Close()
			b, _ := io.ReadAll(io.LimitReader(res.Body, 4096))
			if res.StatusCode/100 != 2 || verb == "GET" && !bytes.Contains(b, []byte(resource)) {
				return fmt.Errorf("%s: %d %.130s", verb, res.StatusCode, b)
			}
			return nil
		}
		if err := request(method, path, body); err != nil {
			return err
		}
		inst, err := d.inspect(ctx, id)
		if err != nil || !inst.State.Running {
			return errors.New("Test stack missing")
		}
		if err = d.call(ctx, "POST", "/containers/"+inst.ID+"/stop?t=7", nil, nil); err != nil {
			return err
		}
		p.previous = p.state
		p.existing = true
		if _, err = c.run(ctx, p, false); err != nil {
			return err
		}
		if err = request("GET", read, ""); err != nil {
			return err
		}
		report(pin.ID + " restart and resource persistence passed")
		if pin.ID == "az" {
			return request("DELETE", path, "")
		}
		return request("DELETE", read, "")
	}
	aws := "/opt/homebrew/bin/aws"
	if !exists(aws) {
		aws = "/usr/local/bin/aws"
	}
	if !exists(aws) {
		return errors.New("Install AWS CLI v2 for the smoke test")
	}
	run := func(args ...string) ([]byte, error) {
		cmd := exec.CommandContext(ctx, aws, append([]string{"--endpoint-url", endpoint(port), "--region", Region, "--no-cli-pager", "s3api"}, args...)...)
		cmd.Env = []string{"PATH=/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin", "HOME=" + dir, "AWS_ACCESS_KEY_ID=test", "AWS_SECRET_ACCESS_KEY=test", "AWS_CONFIG_FILE=/dev/null", "AWS_SHARED_CREDENTIALS_FILE=/dev/null", "AWS_EC2_METADATA_DISABLED=true", "NO_PROXY=127.0.0.1"}
		cmd.Dir = dir
		b, e := cmd.Output()
		if e != nil {
			return nil, fmt.Errorf("AWS CLI %s failed: %w", args[0], e)
		}
		return b, nil
	}
	if _, e = run("list-buckets"); e != nil {
		return e
	}
	report("AWS CLI and signed local ListBuckets passed")
	bucket := "vertex-smoke-" + id
	data, _ := base64.StdEncoding.DecodeString("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
	key := "images/cloud + नागपूर.png"
	src := filepath.Join(dir, filepath.Base(key))
	if e = os.WriteFile(src, data, 0600); e != nil {
		return e
	}
	a := api{ctx, localClient(port), endpoint(port), Region, nil}
	s := session{ctx: ctx, c: c, files: map[string]fileRef{}, pending: map[string]pendingCreate{}}
	pick := func(k, n string) []string { return []string{filepath.Join(dir, "download.png")} }
	request := Request{Method: "create", Bucket: bucket, Settings: Settings{Public: [4]bool{true, true, true, true}, Encryption: true, Ownership: true, Versioning: true, Tags: []Tag{{"project", "vertex"}}}}
	resultCreate, err := s.s3(a, request, pick)
	if err != nil {
		return err
	}
	report(fmt.Sprint("Create settings: ", resultCreate))
	if _, err = s.s3(a, request, pick); err == nil {
		return errors.New("Duplicate permitted")
	}
	info := a.properties(bucket)
	report(fmt.Sprintf("Readback: %+v", info))
	if info.Versioning != "Enabled" {
		return errors.New("Versioning not applied")
	}
	files, err := s.stage(a, Request{Bucket: bucket, Prefix: "images/"}, []string{src})
	if err != nil || len(files) != 1 {
		return fmt.Errorf("stage: %v", err)
	}
	if _, err = s.s3(a, Request{Method: "upload", Bucket: bucket, Key: key, Token: "bad"}, pick); err == nil {
		return errors.New("invalid token accepted")
	}
	if _, err = s.s3(a, Request{Method: "upload", Bucket: bucket, Key: key, Token: files[0].Token}, pick); err != nil {
		return err
	}
	if _, err = s.s3(a, Request{Method: "deleteBucket", Bucket: bucket, Confirm: bucket}, pick); err == nil {
		return errors.New("Nonempty deletion allowed")
	}
	page, err := a.page(Request{Bucket: bucket, Prefix: "images/", Versions: true}, false)
	if err != nil || len(page.Items) != 1 || page.Items[0].Key != key {
		return fmt.Errorf("versions: %v %v", page, err)
	}
	if _, err = s.s3(a, Request{Method: "open", Bucket: bucket, Key: key, Version: page.Items[0].Version}, pick); err != nil {
		return err
	}
	report("Duplicate, invalid upload, nonempty delete, PNG preview and versions passed")
	inst, e := d.inspect(ctx, id)
	if e != nil || !inst.State.Running {
		return errors.New("Test instance unavailable")
	}
	report("Restarting isolated container")
	if e = d.call(ctx, "POST", "/containers/"+inst.ID+"/stop?t=5", nil, nil); e != nil {
		return e
	}
	p.previous = p.state
	p.existing = true
	if _, e = c.run(ctx, p, false); e != nil {
		return e
	}
	recheck, e := d.inspect(ctx, id)
	if e != nil || recheck.ID != inst.ID {
		return errors.New("Unexpected replacement")
	}
	if _, e = run("get-object", "--bucket", bucket, "--key", key, "received"); e != nil {
		return e
	}
	b, e := os.ReadFile(filepath.Join(dir, "received"))
	if e != nil || !bytes.Equal(data, b) {
		return errors.New("Persistence mismatch")
	}
	report("Same ID and endpoint · byte comparison passed")
	if _, err = s.s3(a, Request{Method: "download", Bucket: bucket, Key: key}, pick); err != nil {
		return err
	}
	b, err = os.ReadFile(filepath.Join(dir, "download.png"))
	if err != nil || !bytes.Equal(data, b) {
		return errors.New("Download mismatch")
	}
	if _, err = s.s3(a, Request{Method: "delete", Bucket: bucket, Confirm: "delete", Objects: []Object{{Key: key}}}, pick); err != nil {
		return err
	}
	pg, err := a.page(Request{Bucket: bucket, Versions: true}, true)
	if err != nil || len(pg.Items) < 2 {
		return fmt.Errorf("missing delete marker: %v", pg)
	}
	if _, err = s.s3(a, Request{Method: "empty", Bucket: bucket, Confirm: bucket}, pick); err != nil {
		return err
	}
	_, err = s.s3(a, Request{Method: "deleteBucket", Bucket: bucket, Confirm: bucket}, pick)
	return err
}
