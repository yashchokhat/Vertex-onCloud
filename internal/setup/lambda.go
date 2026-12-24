package setup

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"time"
)

var validLambdaName = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)
var validEnvKey = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)
var validHandlerFn = regexp.MustCompile(`^[A-Za-z_$][A-Za-z0-9_$]*$`)

type LambdaConfig struct {
	FunctionName     string   `json:"FunctionName"`
	FunctionArn      string   `json:"FunctionArn"`
	Runtime          string   `json:"Runtime"`
	Role             string   `json:"Role"`
	Handler          string   `json:"Handler"`
	Description      string   `json:"Description"`
	Timeout          int      `json:"Timeout"`
	MemorySize       int      `json:"MemorySize"`
	CodeSize         int64    `json:"CodeSize"`
	LastModified     string   `json:"LastModified"`
	Version          string   `json:"Version"`
	State            string   `json:"State"`
	Architectures    []string `json:"Architectures"`
	EphemeralStorage *struct {
		Size int `json:"Size"`
	} `json:"EphemeralStorage,omitempty"`
	Environment *LambdaEnv        `json:"Environment,omitempty"`
	Tags        map[string]string `json:"Tags,omitempty"`
}

type LambdaEnv struct {
	Variables map[string]string `json:"Variables"`
}

type LambdaURLConfig struct {
	FunctionUrl string `json:"FunctionUrl"`
	FunctionArn string `json:"FunctionArn"`
	AuthType    string `json:"AuthType"`
	Cors        *struct {
		AllowOrigins []string `json:"AllowOrigins,omitempty"`
		AllowMethods []string `json:"AllowMethods,omitempty"`
		AllowHeaders []string `json:"AllowHeaders,omitempty"`
	} `json:"Cors,omitempty"`
}

type LambdaAlias struct {
	AliasArn        string `json:"AliasArn"`
	Name            string `json:"Name"`
	FunctionVersion string `json:"FunctionVersion"`
	Description     string `json:"Description"`
}

type LambdaAccountSettings struct {
	AccountLimit struct {
		TotalCodeSize                  int64 `json:"TotalCodeSize"`
		CodeSizeUnzipped               int64 `json:"CodeSizeUnzipped"`
		CodeSizeZipped                 int64 `json:"CodeSizeZipped"`
		ConcurrentExecutions           int   `json:"ConcurrentExecutions"`
		UnreservedConcurrentExecutions int   `json:"UnreservedConcurrentExecutions"`
	} `json:"AccountLimit"`
	AccountUsage struct {
		TotalCodeSize int64 `json:"TotalCodeSize"`
		FunctionCount int   `json:"FunctionCount"`
	} `json:"AccountUsage"`
}

type LambdaAPI struct {
	ctx    context.Context
	client *http.Client
	base   string
	region string
}

func localSignLambda(r *http.Request, payloadHash, region string) {
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	scope := day + "/" + region + "/lambda/aws4_request"
	signed := "host;x-amz-content-sha256;x-amz-date"
	cr := r.Method + "\n" + r.URL.EscapedPath() + "\n" + r.URL.RawQuery +
		"\nhost:" + r.URL.Host +
		"\nx-amz-content-sha256:" + payloadHash +
		"\nx-amz-date:" + now + "\n\n" + signed + "\n" + payloadHash
	key := []byte("AWS4test")
	for _, v := range []string{day, region, "lambda", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(v))
		key = h.Sum(nil)
	}
	r.Header.Set("X-Amz-Date", now)
	r.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
}

func (a LambdaAPI) do(method, path string, q url.Values, payload []byte, extra http.Header) (*http.Response, error) {
	u := a.base + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}
	var body io.Reader
	if len(payload) > 0 {
		body = bytes.NewReader(payload)
	}
	req, err := http.NewRequestWithContext(a.ctx, method, u, body)
	if err != nil {
		return nil, errors.New("Invalid Lambda request")
	}
	if len(payload) > 0 {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range extra {
		req.Header[k] = v
	}
	hash := fmt.Sprintf("%x", sha256.Sum256(payload))
	req.Header.Set("X-Amz-Content-Sha256", hash)
	localSignLambda(req, hash, a.region)
	resp, err := a.client.Do(req)
	if err != nil {
		if a.ctx.Err() != nil {
			return nil, errors.New("Cancelled")
		}
		return nil, errors.New("Local Lambda connection lost. Reconnect and retry.")
	}
	if resp.StatusCode/100 != 2 {
		defer resp.Body.Close()
		var er struct {
			Message string `json:"Message"`
			Msg     string `json:"message"`
			Type    string `json:"__type"`
		}
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		_ = json.Unmarshal(b, &er)
		msg := er.Message
		if msg == "" {
			msg = er.Msg
		}
		if msg == "" {
			msg = strings.TrimSpace(string(b))
		}
		if msg == "" {
			msg = http.StatusText(resp.StatusCode)
		}
		return nil, fmt.Errorf("Lambda HTTP %d · %s", resp.StatusCode, msg)
	}
	return resp, nil
}

func (a LambdaAPI) jsonDo(method, path string, q url.Values, in, out any) error {
	var payload []byte
	var err error
	if in != nil {
		payload, err = json.Marshal(in)
		if err != nil {
			return err
		}
	}
	resp, err := a.do(method, path, q, payload, nil)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if out == nil {
		return nil
	}
	return json.NewDecoder(io.LimitReader(resp.Body, 16<<20)).Decode(out)
}

func buildZipBase64(filename, content string) (string, error) {
	if strings.TrimSpace(filename) == "" || strings.Contains(filename, "..") || strings.HasPrefix(filename, "/") {
		return "", errors.New("Invalid source filename.")
	}
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	f, err := zw.Create(filename)
	if err != nil {
		return "", err
	}
	if _, err := f.Write([]byte(content)); err != nil {
		return "", err
	}
	if err := zw.Close(); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(buf.Bytes()), nil
}

func lambdaCLI(base, region, op, name string) string {
	var args string
	switch op {
	case "list":
		args = "lambda list-functions"
	case "get":
		args = "lambda get-function --function-name " + name
	case "invoke":
		args = "lambda invoke --function-name " + name + " --payload '{}' /tmp/lambda-out.json"
	case "delete":
		args = "lambda delete-function --function-name " + name
	default:
		args = "lambda list-functions"
	}
	cmd := "aws --endpoint-url " + base + " --region " + region + " --no-cli-pager " + args
	if runtime.GOOS == "windows" {
		return "powershell.exe -NoProfile -Command '$env:AWS_ACCESS_KEY_ID=\"test\"; $env:AWS_SECRET_ACCESS_KEY=\"test\"; $env:AWS_SESSION_TOKEN=$null; $env:AWS_PROFILE=$null; $env:AWS_DEFAULT_PROFILE=$null; $env:AWS_CONFIG_FILE=\"NUL\"; $env:AWS_SHARED_CREDENTIALS_FILE=\"NUL\"; $env:NO_PROXY=\"127.0.0.1\"; $env:AWS_EC2_METADATA_DISABLED=\"true\"; " + cmd + "'"
	}
	return "(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy; AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 " + cmd + ")"
}

func (a LambdaAPI) handle(q Request) (any, error) {
	switch q.Method {
	case "lambda:cli":
		return lambdaCLI(a.base, a.region, q.Arg, q.Key), nil
	case "lambda:dashboard":
		var settings LambdaAccountSettings
		_ = a.jsonDo("GET", "/2016-08-19/account-settings/", nil, nil, &settings)
		var fns struct {
			Functions []LambdaConfig `json:"Functions"`
		}
		if err := a.jsonDo("GET", "/2015-03-31/functions/", nil, nil, &fns); err != nil {
			return nil, err
		}
		if fns.Functions == nil {
			fns.Functions = []LambdaConfig{}
		}
		var layers struct {
			Layers []json.RawMessage `json:"Layers"`
		}
		_ = a.jsonDo("GET", "/2018-10-31/layers/", nil, nil, &layers)
		var esms struct {
			EventSourceMappings []json.RawMessage `json:"EventSourceMappings"`
		}
		_ = a.jsonDo("GET", "/2015-03-31/event-source-mappings/", nil, nil, &esms)
		return map[string]any{
			"settings":  settings,
			"functions": fns.Functions,
			"layers":    len(layers.Layers),
			"eventSrcs": len(esms.EventSourceMappings),
		}, nil
	case "lambda:list":
		var out struct {
			Functions []LambdaConfig `json:"Functions"`
		}
		if err := a.jsonDo("GET", "/2015-03-31/functions/", nil, nil, &out); err != nil {
			return nil, err
		}
		if out.Functions == nil {
			out.Functions = []LambdaConfig{}
		}
		return out.Functions, nil
	case "lambda:layers":
		var out struct {
			Layers []map[string]any `json:"Layers"`
		}
		if err := a.jsonDo("GET", "/2018-10-31/layers/", nil, nil, &out); err != nil {
			return nil, err
		}
		if out.Layers == nil {
			out.Layers = []map[string]any{}
		}
		return out.Layers, nil
	case "lambda:eventSources":
		var out struct {
			EventSourceMappings []map[string]any `json:"EventSourceMappings"`
		}
		if err := a.jsonDo("GET", "/2015-03-31/event-source-mappings/", nil, nil, &out); err != nil {
			return nil, err
		}
		if out.EventSourceMappings == nil {
			out.EventSourceMappings = []map[string]any{}
		}
		return out.EventSourceMappings, nil
	case "lambda:create":
		var req struct {
			FunctionName     string `json:"functionName"`
			Runtime          string `json:"runtime"`
			Handler          string `json:"handler"`
			Role             string `json:"role"`
			Description      string `json:"description"`
			Timeout          int    `json:"timeout"`
			MemorySize       int    `json:"memorySize"`
			EphemeralStorage int    `json:"ephemeralStorage"`
			Arch             string `json:"arch"`
			Filename         string `json:"filename"`
			Code             string `json:"code"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil {
			return nil, errors.New("Invalid Lambda create payload.")
		}
		req.FunctionName = strings.TrimSpace(req.FunctionName)
		if !validLambdaName.MatchString(req.FunctionName) {
			return nil, errors.New("Function name must be 1–64 letters, numbers, hyphens, or underscores.")
		}
		if strings.TrimSpace(req.Role) == "" {
			req.Role = "arn:aws:iam::000000000000:role/lambda-role"
		}
		zipB64, err := buildZipBase64(req.Filename, req.Code)
		if err != nil {
			return nil, err
		}
		arch := "arm64"
		if req.Arch == "x86_64" {
			arch = "x86_64"
		}
		body := map[string]any{
			"FunctionName":  req.FunctionName,
			"Runtime":       req.Runtime,
			"Role":          req.Role,
			"Handler":       req.Handler,
			"Description":   req.Description,
			"Timeout":       max(1, min(req.Timeout, 900)),
			"MemorySize":    max(128, min(req.MemorySize, 10240)),
			"Architectures": []string{arch},
			"Code":          map[string]string{"ZipFile": zipB64},
		}
		if req.EphemeralStorage >= 512 && req.EphemeralStorage <= 10240 {
			body["EphemeralStorage"] = map[string]int{"Size": req.EphemeralStorage}
		}
		var out LambdaConfig
		if err := a.jsonDo("POST", "/2015-03-31/functions/", nil, body, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:get":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) {
			return nil, errors.New("Invalid function name.")
		}
		var detail struct {
			Configuration LambdaConfig      `json:"Configuration"`
			Tags          map[string]string `json:"Tags"`
		}
		if err := a.jsonDo("GET", "/2015-03-31/functions/"+url.PathEscape(name), nil, nil, &detail); err != nil {
			return nil, err
		}
		var urlCfg *LambdaURLConfig
		var uc LambdaURLConfig
		if err := a.jsonDo("GET", "/2021-10-31/functions/"+url.PathEscape(name)+"/url", nil, nil, &uc); err == nil && uc.FunctionUrl != "" {
			urlCfg = &uc
		}
		var aliases struct {
			Aliases []LambdaAlias `json:"Aliases"`
		}
		_ = a.jsonDo("GET", "/2015-03-31/functions/"+url.PathEscape(name)+"/aliases", nil, nil, &aliases)
		var versions struct {
			Versions []LambdaConfig `json:"Versions"`
		}
		_ = a.jsonDo("GET", "/2015-03-31/functions/"+url.PathEscape(name)+"/versions", nil, nil, &versions)
		var conc struct {
			ReservedConcurrentExecutions *int `json:"ReservedConcurrentExecutions"`
		}
		_ = a.jsonDo("GET", "/2017-10-31/functions/"+url.PathEscape(name)+"/concurrency", nil, nil, &conc)
		if detail.Tags == nil && detail.Configuration.FunctionArn != "" {
			var tagsRes struct {
				Tags map[string]string `json:"Tags"`
			}
			if a.jsonDo("GET", "/2017-03-31/tags/"+url.PathEscape(detail.Configuration.FunctionArn), nil, nil, &tagsRes) == nil {
				detail.Tags = tagsRes.Tags
			}
		}
		if detail.Tags == nil {
			detail.Tags = map[string]string{}
		}
		if aliases.Aliases == nil {
			aliases.Aliases = []LambdaAlias{}
		}
		if versions.Versions == nil {
			versions.Versions = []LambdaConfig{}
		}
		var policyJSON string
		var pol struct {
			Policy string `json:"Policy"`
		}
		if a.jsonDo("GET", "/2015-03-31/functions/"+url.PathEscape(name)+"/policy", nil, nil, &pol) == nil {
			policyJSON = pol.Policy
		}
		return map[string]any{
			"config":      detail.Configuration,
			"tags":        detail.Tags,
			"url":         urlCfg,
			"aliases":     aliases.Aliases,
			"versions":    versions.Versions,
			"concurrency": conc.ReservedConcurrentExecutions,
			"policy":      policyJSON,
		}, nil
	case "lambda:updateConfig":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) {
			return nil, errors.New("Invalid function name.")
		}
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid configuration JSON.")
		}
		var out LambdaConfig
		if err := a.jsonDo("PUT", "/2015-03-31/functions/"+url.PathEscape(name)+"/configuration", nil, body, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:updateCode":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) {
			return nil, errors.New("Invalid function name.")
		}
		var req struct {
			Filename string `json:"filename"`
			Code     string `json:"code"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil {
			return nil, errors.New("Invalid code payload.")
		}
		zipB64, err := buildZipBase64(req.Filename, req.Code)
		if err != nil {
			return nil, err
		}
		var out LambdaConfig
		if err := a.jsonDo("PUT", "/2015-03-31/functions/"+url.PathEscape(name)+"/code", nil, map[string]any{"ZipFile": zipB64}, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:invoke":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) {
			return nil, errors.New("Invalid function name.")
		}
		invType := q.Token
		if invType != "Event" && invType != "DryRun" {
			invType = "RequestResponse"
		}
		payload := []byte(q.Arg)
		if len(bytes.TrimSpace(payload)) == 0 {
			payload = []byte("{}")
		}
		hdr := http.Header{}
		hdr.Set("X-Amz-Invocation-Type", invType)
		hdr.Set("X-Amz-Log-Type", "Tail")
		resp, err := a.do("POST", "/2015-03-31/functions/"+url.PathEscape(name)+"/invocations", nil, payload, hdr)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		logs := ""
		if logB64 := resp.Header.Get("X-Amz-Log-Result"); logB64 != "" {
			if dec, e := base64.StdEncoding.DecodeString(logB64); e == nil {
				logs = string(dec)
			}
		}
		return map[string]any{
			"statusCode":    resp.StatusCode,
			"functionError": resp.Header.Get("X-Amz-Function-Error"),
			"payload":       string(b),
			"logs":          logs,
		}, nil
	case "lambda:createUrl":
		name := strings.TrimSpace(q.Key)
		var body map[string]any
		if strings.HasPrefix(strings.TrimSpace(q.Arg), "{") {
			if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
				return nil, errors.New("Invalid Function URL config.")
			}
		} else {
			auth := q.Arg
			if auth != "AWS_IAM" {
				auth = "NONE"
			}
			body = map[string]any{"AuthType": auth}
		}
		var out LambdaURLConfig
		if err := a.jsonDo("POST", "/2021-10-31/functions/"+url.PathEscape(name)+"/url", nil, body, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:addPermission":
		name := strings.TrimSpace(q.Key)
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid permission JSON.")
		}
		var out map[string]any
		if err := a.jsonDo("POST", "/2015-03-31/functions/"+url.PathEscape(name)+"/policy", nil, body, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:removePermission":
		name := strings.TrimSpace(q.Key)
		sid := strings.TrimSpace(q.Arg)
		if sid == "" {
			return nil, errors.New("Statement ID is required.")
		}
		return true, a.jsonDo("DELETE", "/2015-03-31/functions/"+url.PathEscape(name)+"/policy/"+url.PathEscape(sid), nil, nil, nil)
	case "lambda:deleteUrl":
		name := strings.TrimSpace(q.Key)
		return true, a.jsonDo("DELETE", "/2021-10-31/functions/"+url.PathEscape(name)+"/url", nil, nil, nil)
	case "lambda:putConcurrency":
		name := strings.TrimSpace(q.Key)
		var req struct {
			Reserved int `json:"reserved"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.Reserved < 0 {
			return nil, errors.New("Enter a non-negative concurrency value.")
		}
		var out map[string]any
		if err := a.jsonDo("PUT", "/2017-10-31/functions/"+url.PathEscape(name)+"/concurrency", nil, map[string]int{"ReservedConcurrentExecutions": req.Reserved}, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:deleteConcurrency":
		name := strings.TrimSpace(q.Key)
		return true, a.jsonDo("DELETE", "/2017-10-31/functions/"+url.PathEscape(name)+"/concurrency", nil, nil, nil)
	case "lambda:publishVersion":
		name := strings.TrimSpace(q.Key)
		var out LambdaConfig
		if err := a.jsonDo("POST", "/2015-03-31/functions/"+url.PathEscape(name)+"/versions", nil, map[string]string{"Description": q.Arg}, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:createAlias":
		name := strings.TrimSpace(q.Key)
		var req struct {
			Name    string `json:"name"`
			Version string `json:"version"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || strings.TrimSpace(req.Name) == "" {
			return nil, errors.New("Enter alias name and version.")
		}
		var out LambdaAlias
		if err := a.jsonDo("POST", "/2015-03-31/functions/"+url.PathEscape(name)+"/aliases", nil, map[string]string{"Name": strings.TrimSpace(req.Name), "FunctionVersion": req.Version}, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "lambda:deleteAlias":
		name := strings.TrimSpace(q.Key)
		return true, a.jsonDo("DELETE", "/2015-03-31/functions/"+url.PathEscape(name)+"/aliases/"+url.PathEscape(q.Arg), nil, nil, nil)
	case "lambda:tag":
		var tags map[string]string
		if err := json.Unmarshal([]byte(q.Arg), &tags); err != nil {
			return nil, errors.New("Invalid tags payload.")
		}
		return true, a.jsonDo("POST", "/2017-03-31/tags/"+url.PathEscape(q.Key), nil, map[string]any{"Tags": tags}, nil)
	case "lambda:untag":
		qv := url.Values{"tagKeys": {q.Arg}}
		return true, a.jsonDo("DELETE", "/2017-03-31/tags/"+url.PathEscape(q.Key), qv, nil, nil)
	case "lambda:delete":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) || q.Confirm != name {
			return nil, errors.New("Type the exact function name to confirm deletion.")
		}
		return true, a.jsonDo("DELETE", "/2015-03-31/functions/"+url.PathEscape(name), nil, nil, nil)
	case "lambda:runLocal", "lambda:openTerminal":
		name := strings.TrimSpace(q.Key)
		if !validLambdaName.MatchString(name) {
			return nil, errors.New("Invalid function name.")
		}
		var req struct {
			Runtime  string            `json:"runtime"`
			Handler  string            `json:"handler"`
			Filename string            `json:"filename"`
			Code     string            `json:"code"`
			Payload  string            `json:"payload"`
			Timeout  int               `json:"timeout"`
			MemoryMB int               `json:"memoryMB"`
			Env      map[string]string `json:"env"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil {
			return nil, errors.New("Invalid local Lambda run request.")
		}
		repo, tag := lambdaRuntimeImage(req.Runtime)
		image := repo + ":" + tag
		workDir, err := os.MkdirTemp("", "vertex-lambda-"+name+"-")
		if err != nil {
			return nil, errors.New("Could not create temporary runtime folder.")
		}
		baseFile := filepath.Base(strings.TrimSpace(req.Filename))
		if baseFile == "" || baseFile == "." || strings.ContainsAny(req.Filename, `/\`) || strings.Contains(req.Filename, "..") {
			os.RemoveAll(workDir)
			return nil, errors.New("Invalid source filename.")
		}
		codePath := filepath.Join(workDir, baseFile)
		if err := os.WriteFile(codePath, []byte(req.Code), 0600); err != nil {
			os.RemoveAll(workDir)
			return nil, err
		}
		eventPath := filepath.Join(workDir, "event.json")
		payload := strings.TrimSpace(req.Payload)
		if payload == "" {
			payload = "{}"
		}
		_ = os.WriteFile(eventPath, []byte(payload), 0600)

		dockerArgs := []string{
			"run",
			"--rm",
			"--network", "none",
			"-m", fmt.Sprintf("%dm", max(128, min(req.MemoryMB, 4096))),
			"-v", workDir + ":/var/task:ro",
			"-w", "/var/task",
		}
		for k, v := range req.Env {
			if validEnvKey.MatchString(k) {
				dockerArgs = append(dockerArgs, "-e", k+"="+v)
			}
		}

		if q.Method == "lambda:openTerminal" {
			if runtime.GOOS != "darwin" {
				host, err := socket("")
				if err == nil {
					args := append([]string{"--host", dockerEndpoint(host), "run", "-it"}, dockerArgs[1:]...)
					err = startDockerConsole(append(args, image, "/bin/sh"))
				}
				if err != nil {
					_ = os.RemoveAll(workDir)
					return nil, fmt.Errorf("open Lambda console: %w", err)
				}
				time.AfterFunc(10*time.Minute, func() { _ = os.RemoveAll(workDir) })
				return map[string]any{"opened": true}, nil
			}
			var envFlags strings.Builder
			for k, v := range req.Env {
				if validEnvKey.MatchString(k) {
					fmt.Fprintf(&envFlags, " -e %s=%s", k, shQuote(v))
				}
			}
			banner := fmt.Sprintf("Connected to Lambda %s (%s · %s)", name, req.Runtime, a.region)
			sub := fmt.Sprintf("Files mounted read-only at /var/task (event.json + %s) — type exit to disconnect.", baseFile)
			cmdStr := fmt.Sprintf(
				"PATH=\"$PATH:/usr/local/bin:/opt/homebrew/bin\"; clear; echo %s; echo %s; echo ''; exec docker run --rm -it --network none -m %dm%s -v %s:/var/task:ro -w /var/task %s /bin/sh",
				shQuote(banner), shQuote(sub), max(128, min(req.MemoryMB, 4096)), envFlags.String(), shQuote(workDir), image,
			)
			esc := strings.ReplaceAll(cmdStr, `\`, `\\`)
			esc = strings.ReplaceAll(esc, `"`, `\"`)
			script := fmt.Sprintf("tell application \"Terminal\"\nactivate\ndo script \"%s\"\nend tell", esc)
			if err := exec.Command("/usr/bin/osascript", "-e", script).Start(); err != nil {
				_ = os.RemoveAll(workDir)
				return nil, fmt.Errorf("Could not open Terminal: %w", err)
			}
			time.AfterFunc(10*time.Minute, func() { _ = os.RemoveAll(workDir) })
			return map[string]any{"opened": true}, nil
		}

		defer os.RemoveAll(workDir)
		timeout := time.Duration(max(2, min(req.Timeout, 120))) * time.Second
		rctx, cancel := context.WithTimeout(a.ctx, timeout)
		defer cancel()

		var runner []string
		if strings.HasPrefix(req.Runtime, "python") {
			mod := strings.TrimSuffix(baseFile, ".py")
			fn := "lambda_handler"
			if parts := strings.Split(req.Handler, "."); len(parts) >= 2 && validHandlerFn.MatchString(parts[len(parts)-1]) {
				fn = parts[len(parts)-1]
			}
			runner = []string{"python3", "-c", fmt.Sprintf(
				"import json, sys, importlib.util; ev=json.load(open('/var/task/event.json')); spec=importlib.util.spec_from_file_location(%q, '/var/task/%s'); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m); res=getattr(m, %q)(ev, {}); print('__VERTEX_RESULT__' + json.dumps(res, default=str))",
				mod, baseFile, fn,
			)}
		} else {
			fn := "handler"
			if parts := strings.Split(req.Handler, "."); len(parts) >= 2 && validHandlerFn.MatchString(parts[len(parts)-1]) {
				fn = parts[len(parts)-1]
			}
			runner = []string{"node", "--input-type=module", "-e", fmt.Sprintf(
				"import fs from 'node:fs'; import * as mod from '/var/task/%s'; const ev = JSON.parse(fs.readFileSync('/var/task/event.json','utf8')); const res = await mod[%q](ev, {}); console.log('__VERTEX_RESULT__' + JSON.stringify(res));",
				baseFile, fn,
			)}
		}
		dockerBin := "docker"
		for _, p := range []string{"/opt/homebrew/bin/docker", "/usr/local/bin/docker"} {
			if exists(p) {
				dockerBin = p
				break
			}
		}
		start := time.Now()
		cmd := exec.CommandContext(rctx, dockerBin, append(append(dockerArgs, image), runner...)...)
		outBytes, runErr := cmd.CombinedOutput()
		durMs := time.Since(start).Milliseconds()
		outStr := string(outBytes)
		resultJSON := ""
		logs := outStr
		if idx := strings.Index(outStr, "__VERTEX_RESULT__"); idx >= 0 {
			logs = strings.TrimSpace(outStr[:idx])
			resultJSON = strings.TrimSpace(outStr[idx+len("__VERTEX_RESULT__"):])
		}
		statusCode := 200
		fnErr := ""
		if runErr != nil {
			statusCode = 500
			fnErr = runErr.Error()
		}
		return map[string]any{
			"statusCode":    statusCode,
			"functionError": fnErr,
			"payload":       resultJSON,
			"logs":          logs,
			"durationMs":    durMs,
			"image":         image,
		}, nil
	}
	return nil, errors.New("Unsupported Lambda action")
}

func lambdaRuntimeImage(rt string) (repo, tag string) {
	if strings.HasPrefix(rt, "python") {
		if strings.Contains(rt, "3.13") {
			return "python", "3.13-slim"
		}
		return "python", "3.12-slim"
	}
	if strings.Contains(rt, "22") {
		return "node", "22-alpine"
	}
	return "node", "20-alpine"
}
