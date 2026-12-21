package setup

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strings"
	"testing"
)

func TestProviderAvailabilityAndPendingEnforcement(t *testing.T) {
	if !providers["aws"].isAvailable() {
		t.Fatal("aws must be active")
	}
	for _, id := range []string{"az", "gcp", "oci"} {
		p, ok := providers[id]
		if !ok {
			t.Fatalf("missing provider %s", id)
		}
		if p.isAvailable() {
			t.Fatalf("%s must be pending", id)
		}
	}
	d := NewDesktop(LocalList, nil, nil)
	for _, id := range []string{"az", "gcp", "oci"} {
		rep := d.Dispatch(Request{Provider: id, Method: "probe"})
		if rep.Error != "" || rep.Data != "Pending" {
			t.Fatalf("probe %s: got %+v", id, rep)
		}
		for _, m := range []string{"select", "check", "start", "ec2:instances", "buckets"} {
			rep = d.Dispatch(Request{Provider: id, Method: m})
			if rep.Error == "" || !strings.Contains(strings.ToLower(rep.Error), "pending") {
				t.Fatalf("%s %s should be blocked: %+v", id, m, rep)
			}
		}
	}
	// Session isolation: unknown/stale session rejected.
	if rep := d.Dispatch(Request{Provider: "aws", Session: "stale", Method: "status"}); rep.Error == "" {
		t.Fatal("expected stale session rejection")
	}
}

func TestAzureAndGCPVerify(t *testing.T) {
	// Azure requires /ready == UP
	azClient := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Path {
		case "/_floci/health":
			return response(200, `{"status":"UP","cloud":"az","version":"0.20.0"}`), nil
		case "/_floci/info":
			return response(200, `{"cloud":"az","version":"0.20.0","defaults":{"subscription_id":"sub1","tenant_id":"ten1","location":"eastus"},"services":{"blob":"enabled"}}`), nil
		case "/_floci/init":
			return response(200, `{"completed":{"ready":true}}`), nil
		case "/ready":
			return response(200, `{"status":"UP"}`), nil
		}
		return response(404, ""), nil
	})}
	con, err := providers["az"].verifyWith(t.Context(), 4577, true, LocalList, azClient)
	if err != nil || !con.Ready || con.Defaults["subscription_id"] != "sub1" || con.Catalog["blob"] != "Enabled" {
		t.Fatalf("az verify failed: %+v %v", con, err)
	}
	azNotReady := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		if r.URL.Path == "/ready" {
			return response(503, `{"status":"STARTING"}`), nil
		}
		return azClient.Transport.RoundTrip(r)
	})}
	if _, err := providers["az"].verifyWith(t.Context(), 4577, true, LocalList, azNotReady); err == nil {
		t.Fatal("expected Azure /ready failure")
	}

	// GCP does not require /ready or S3 ListBuckets
	gcpClient := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		switch r.URL.Path {
		case "/_floci/health":
			return response(200, `{"status":"UP","cloud":"gcp","version":"0.16.0"}`), nil
		case "/_floci/info":
			return response(200, `{"cloud":"gcp","version":"0.16.0","defaultProject":"floci-local","services":{"storage":"enabled"}}`), nil
		case "/_floci/init":
			return response(200, `{"completed":{"ready":true}}`), nil
		}
		return response(404, ""), nil
	})}
	con, err = providers["gcp"].verifyWith(t.Context(), 4588, true, func(context.Context, *http.Client, string) error {
		t.Fatal("GCP must not call S3 ListBuckets")
		return nil
	}, gcpClient)
	if err != nil || !con.Ready || con.Defaults["project_id"] != "floci-local" {
		t.Fatalf("gcp verify failed: %+v %v", con, err)
	}
}

func TestParseManifestConflict(t *testing.T) {
	s := Connection{Version: "2.7.0"}
	err := parseManifest(&s, "aws", nil, manifest{Cloud: "gcp", Version: "2.7.0"})
	if err == nil {
		t.Fatal("expected cloud mismatch error")
	}
	err = parseManifest(&s, "aws", nil, manifest{
		Cloud:    "aws",
		Version:  "2.7.0",
		Services: map[string]json.RawMessage{"s3": json.RawMessage(`"enabled"`), "ec2": json.RawMessage(`"disabled"`)},
		Defaults: map[string]json.RawMessage{"account_id": json.RawMessage(`"000000000000"`)},
	})
	if err != nil || s.Catalog["s3"] != "Enabled" || s.Catalog["ec2"] != "Disabled" || s.Degraded {
		t.Fatalf("unexpected manifest parse: %+v %v", s, err)
	}
}

func TestCapacityPolicy(t *testing.T) {
	const GiB uint64 = 1 << 30
	// 16 GiB host, 4 GiB used (12 GiB available), 0 guests, adequate Docker -> 8 GiB budget; two 4 GiB guests fit.
	tr := newCapacityTracker()
	base := CapacityInput{
		HostTotalBytes:     16 * GiB,
		HostAvailableBytes: 12 * GiB,
		RuntimeTotalBytes:  16 * GiB,
		RequestedBytes:     4 * GiB,
		LiveMode:           true,
	}
	d1 := tr.Reserve("g1", base)
	if !d1.Allowed || d1.PracticeBudgetBytes != 8*GiB || d1.EffectiveAvailableBytes != 8*GiB {
		t.Fatalf("guest 1 failed: %+v", d1)
	}
	d2 := tr.Reserve("g2", base)
	if !d2.Allowed {
		t.Fatalf("guest 2 should fit: %+v", d2)
	}
	d3 := tr.Reserve("g3", base)
	if d3.Allowed {
		t.Fatalf("guest 3 should exceed 8 GiB budget: %+v", d3)
	}
	tr.Release("g1")
	tr.Release("g2")

	// Docker VM limited to 5 GiB -> 8 GiB choice must be disabled.
	tight := EvaluateCapacity(CapacityInput{
		HostTotalBytes:     16 * GiB,
		HostAvailableBytes: 12 * GiB,
		RuntimeTotalBytes:  5 * GiB,
		RequestedBytes:     8 * GiB,
		LiveMode:           true,
	})
	if tight.Allowed || !strings.Contains(tight.LimitingFactor, "Docker") {
		t.Fatalf("expected Docker limit rejection: %+v", tight)
	}

	// Host available RAM <= 2 GiB blocks live launches.
	low := EvaluateCapacity(CapacityInput{
		HostTotalBytes:     16 * GiB,
		HostAvailableBytes: 2 * GiB,
		RuntimeTotalBytes:  16 * GiB,
		RequestedBytes:     1 * GiB,
		LiveMode:           true,
	})
	if low.Allowed {
		t.Fatalf("expected 2 GiB host reserve block: %+v", low)
	}

	// Unconsumed promise math avoids double-counting already consumed guest memory.
	// 16 GiB host, 10 GiB available (4 GiB OS + 2 GiB already consumed by 4 GiB guest => 2 GiB unconsumed promise).
	noDouble := EvaluateCapacity(CapacityInput{
		HostTotalBytes:        16 * GiB,
		HostAvailableBytes:    10 * GiB,
		RuntimeTotalBytes:     16 * GiB,
		ExistingPromisedBytes: 4 * GiB,
		ExistingConsumedBytes: 2 * GiB,
		RequestedBytes:        4 * GiB,
		LiveMode:              true,
	})
	if !noDouble.Allowed || noDouble.UnconsumedPromiseBytes != 2*GiB || noDouble.HostHeadroomBytes != 6*GiB {
		t.Fatalf("unexpected double-count check: %+v", noDouble)
	}

	// Practice mode allows without reserving even if oversized.
	prac := EvaluateCapacity(CapacityInput{
		HostTotalBytes:     16 * GiB,
		HostAvailableBytes: 1 * GiB,
		RequestedBytes:     12 * GiB,
		LiveMode:           false,
	})
	if !prac.Allowed {
		t.Fatalf("practice mode must not block: %+v", prac)
	}
}

func TestEC2ModeDetection(t *testing.T) {
	if m := ec2ModeFromEnv(false, nil, false); m.Mode != "practice" || m.CanExecute {
		t.Fatalf("expected practice mode: %+v", m)
	}
	if m := ec2ModeFromEnv(true, nil, false); m.Mode != "setup_required" || m.CanExecute {
		t.Fatalf("expected setup_required for external: %+v", m)
	}
	if m := ec2ModeFromEnv(false, []string{"FLOCI_DOCKER_PUBLISHED_PORT_BIND_ADDRESS=127.0.0.1"}, true); m.Mode != "setup_required" {
		t.Fatalf("expected missing resource limits block: %+v", m)
	}
	if m := ec2ModeFromEnv(false, []string{
		"FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS=true",
		"FLOCI_DOCKER_PUBLISHED_PORT_BIND_ADDRESS=0.0.0.0",
	}, true); m.Mode != "setup_required" {
		t.Fatalf("expected non-loopback block: %+v", m)
	}
	if m := ec2ModeFromEnv(false, []string{
		"FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS=true",
		"FLOCI_DOCKER_PUBLISHED_PORT_BIND_ADDRESS=127.0.0.1",
		"FLOCI_SERVICES_EC2_PUBLISH_SECURITY_GROUP_PORTS=false",
	}, true); m.Mode != "docker" || !m.CanExecute {
		t.Fatalf("expected docker mode: %+v", m)
	}
}

func TestEC2ParsingAndCLI(t *testing.T) {
	var captured url.Values
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		b, _ := io.ReadAll(r.Body)
		captured, _ = url.ParseQuery(string(b))
		switch captured.Get("Action") {
		case "RunInstances":
			return response(200, `<RunInstancesResponse><instancesSet><item><instanceId>i-0123456789abcdef0</instanceId></item></instancesSet></RunInstancesResponse>`), nil
		case "DescribeInstances":
			return response(200, `<DescribeInstancesResponse><reservationSet><item><instancesSet><item><instanceId>i-0123456789abcdef0</instanceId><instanceType>t3.micro</instanceType><instanceState><code>16</code><name>running</name></instanceState><tagSet><item><key>Name</key><value>vertex-web</value></item></tagSet></item></instancesSet></item></reservationSet></DescribeInstancesResponse>`), nil
		case "DescribeInstanceStatus":
			return response(200, `<DescribeInstanceStatusResponse><instanceStatusSet><item><instanceId>i-0123456789abcdef0</instanceId><systemStatus><status>ok</status></systemStatus><instanceStatus><status>initializing</status></instanceStatus></item></instanceStatusSet></DescribeInstanceStatusResponse>`), nil
		}
		return response(404, ""), nil
	})}
	a := ec2API{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "ap-south-1"}
	ids, err := a.runInstances(EC2LaunchSpec{
		Name:         "vertex-web",
		ImageID:      "ami-ubuntu2404-arm64",
		InstanceType: "t3.micro",
		Count:        1,
		WithoutKey:   true,
		UserData:     "#!/bin/sh\necho hi\n",
		ClientToken:  "tok-123",
	})
	if err != nil || len(ids) != 1 || ids[0] != "i-0123456789abcdef0" {
		t.Fatalf("runInstances: %v %v", ids, err)
	}
	if captured.Get("ClientToken") != "tok-123" || captured.Get("UserData") != base64.StdEncoding.EncodeToString([]byte("#!/bin/sh\necho hi\n")) {
		t.Fatalf("unexpected RunInstances params: %v", captured)
	}
	insts, err := a.describeInstances(ids)
	if err != nil || len(insts) != 1 || insts[0].Name != "vertex-web" || insts[0].InstanceStatus != "initializing" {
		t.Fatalf("describeInstances: %+v %v", insts, err)
	}
	cmd := ec2CLI("http://127.0.0.1:4566", "ap-south-1", "terminate", ids)
	if !strings.Contains(cmd, "terminate-instances") || !strings.Contains(cmd, "127.0.0.1:4566") || !strings.Contains(cmd, "AWS_EC2_METADATA_DISABLED") {
		t.Fatalf("unexpected CLI command: %s", cmd)
	}
}

func TestS3RulesAndSettings(t *testing.T) {
	if !ValidBucket("vertex-valid-123") || ValidBucket("Bad") || ValidBucket("192.168.0.1") || ValidBucket("xn--bad") {
		t.Fatal("bucket validation mismatch")
	}
	if got := objectPath("b", "images/cloud + नागपूर.png"); !strings.Contains(got, "%20%2B%20") {
		t.Fatalf("unexpected objectPath: %s", got)
	}
	if _, err := settings(Request{Settings: Settings{Public: [4]bool{false, true, true, true}}}); err == nil {
		t.Fatal("expected ack required error")
	}
	if _, err := settings(Request{Settings: Settings{Public: [4]bool{true, true, true, true}, Tags: []Tag{{"aws:bad", "1"}}}}); err == nil {
		t.Fatal("expected aws: tag prefix rejection")
	}
	if _, err := settings(Request{Settings: Settings{Public: [4]bool{true, true, true, true}, Tags: []Tag{{"k", "1"}, {"k", "2"}}}}); err == nil {
		t.Fatal("expected duplicate tag rejection")
	}
}

func TestS3ConfigActions(t *testing.T) {
	var lastMethod, lastQuery, lastBody string
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		lastMethod = r.Method
		lastQuery = r.URL.RawQuery
		if r.Body != nil {
			b, _ := io.ReadAll(r.Body)
			lastBody = string(b)
		} else {
			lastBody = ""
		}
		if r.Method == "GET" && strings.Contains(r.URL.RawQuery, "list-type=2") {
			return response(200, `<ListBucketResult><Contents><Key>logs/a.txt</Key><Size>120</Size><StorageClass>STANDARD</StorageClass></Contents><Contents><Key>b.bin</Key><Size>280</Size><StorageClass>GLACIER</StorageClass></Contents><IsTruncated>false</IsTruncated></ListBucketResult>`), nil
		}
		if r.Method == "GET" && strings.Contains(r.URL.RawQuery, "metrics") {
			return response(200, `<ListMetricsConfigurationsResult></ListMetricsConfigurationsResult>`), nil
		}
		return response(200, ""), nil
	})}
	a := api{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "ap-south-1"}

	if _, err := a.s3ConfigAction(Request{Method: "setPublicAccess", Bucket: "vertex-test-bucket", Settings: Settings{Public: [4]bool{false, true, true, true}}}); err == nil {
		t.Fatal("expected ack required for public access")
	}
	if _, err := a.s3ConfigAction(Request{Method: "setPolicy", Bucket: "vertex-test-bucket", Arg: "{bad"}); err == nil {
		t.Fatal("expected invalid JSON rejection")
	}
	if _, err := a.s3ConfigAction(Request{Method: "setCORS", Bucket: "vertex-test-bucket", Arg: `[{"AllowedOrigins":["*"],"AllowedMethods":["GET"]}]`}); err != nil {
		t.Fatalf("setCORS failed: %v", err)
	}
	if lastMethod != "PUT" || !strings.Contains(lastQuery, "cors") || !strings.Contains(lastBody, "<AllowedOrigin>*</AllowedOrigin>") {
		t.Fatalf("unexpected CORS request: %s %s %s", lastMethod, lastQuery, lastBody)
	}
	if _, err := a.s3ConfigAction(Request{Method: "setLifecycle", Bucket: "vertex-test-bucket", Arg: `[{"id":"r1","status":"Enabled","prefix":"logs/","expirationDays":30}]`}); err != nil {
		t.Fatalf("setLifecycle failed: %v", err)
	}
	if !strings.Contains(lastBody, "<Days>30</Days>") {
		t.Fatalf("unexpected lifecycle XML: %s", lastBody)
	}
	sum, err := a.metricsSummary("vertex-test-bucket")
	if err != nil || sum.TotalObjects != 2 || sum.TotalBytes != 400 || sum.Prefixes != 1 || sum.StorageClasses["GLACIER"] != 280 {
		t.Fatalf("unexpected metricsSummary: %+v %v", sum, err)
	}
}

func TestS3RegionRedirectResolution(t *testing.T) {
	calls := 0
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		calls++
		auth := r.Header.Get("Authorization")
		if strings.Contains(auth, "/us-east-1/s3/") {
			resp := response(301, `<Error><Code>PermanentRedirect</Code></Error>`)
			resp.Header.Set("X-Amz-Bucket-Region", "ap-south-1")
			return resp, nil
		}
		if strings.Contains(auth, "/ap-south-1/s3/") {
			return response(200, `<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>`), nil
		}
		return response(400, ""), nil
	})}
	a := api{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "us-east-1"}
	res, err := a.do("GET", "yash", "", url.Values{"list-type": {"2"}}, nil, 0, "", nil)
	if err != nil {
		t.Fatalf("expected 301 retry to succeed: %v", err)
	}
	res.Body.Close()
	if calls != 2 {
		t.Fatalf("expected 2 calls (301 then retry), got %d", calls)
	}
}

func TestLambdaZipAndAPI(t *testing.T) {
	z, err := buildZipBase64("index.mjs", "export const handler = async () => ({ok:true});")
	if err != nil || len(z) < 40 {
		t.Fatalf("buildZipBase64 failed: %v", err)
	}
	if _, err := buildZipBase64("../evil.js", "x"); err == nil {
		t.Fatal("expected traversal rejection")
	}
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		switch {
		case r.Method == "GET" && r.URL.Path == "/2015-03-31/functions/":
			return response(200, `{"Functions":[{"FunctionName":"hello","Runtime":"nodejs20.x"}]}`), nil
		case r.Method == "POST" && r.URL.Path == "/2015-03-31/functions/hello/invocations":
			resp := response(200, `{"ok":true}`)
			resp.Header.Set("X-Amz-Log-Result", "bG9nLW9r")
			return resp, nil
		}
		return response(404, `{"message":"not found"}`), nil
	})}
	a := LambdaAPI{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "ap-south-1"}
	list, err := a.handle(Request{Method: "lambda:list"})
	if err != nil || len(list.([]LambdaConfig)) != 1 {
		t.Fatalf("lambda:list failed: %+v %v", list, err)
	}
	inv, err := a.handle(Request{Method: "lambda:invoke", Key: "hello", Arg: "{}"})
	if err != nil || inv.(map[string]any)["logs"] != "log-ok" {
		t.Fatalf("lambda:invoke failed: %+v %v", inv, err)
	}
	if _, err := a.handle(Request{Method: "lambda:delete", Key: "hello", Confirm: "wrong"}); err == nil {
		t.Fatal("expected confirmation mismatch rejection")
	}
}

func TestEC2GuestHelpers(t *testing.T) {
	if got := guestContainerName("i-3516330f629159874"); got != "vertex-ec2-i-3516330f629159874" {
		t.Fatalf("unexpected container name: %s", got)
	}
	if got := sanitizeHostname("Web Server 01!", "i-abc"); got != "web-server-01" {
		t.Fatalf("unexpected hostname: %s", got)
	}
	if got := sanitizeHostname("!!!", "i-abc"); got != "i-abc" {
		t.Fatalf("expected fallback hostname, got: %s", got)
	}
	if r, tag := amiToDockerImage("ami-amazonlinux2023-arm64", "al2023"); !strings.Contains(r, "amazonlinux") || tag != "2023" {
		t.Fatalf("unexpected AL2023 mapping: %s:%s", r, tag)
	}
	if r, tag := amiToDockerImage("ami-ubuntu2404-arm64", "ubuntu-noble"); r != "ubuntu" || tag != "24.04" {
		t.Fatalf("unexpected Ubuntu mapping: %s:%s", r, tag)
	}
	if r, tag := lambdaRuntimeImage("nodejs20.x"); r != "node" || tag != "20-alpine" {
		t.Fatalf("unexpected Node image: %s:%s", r, tag)
	}
	if r, tag := lambdaRuntimeImage("python3.12"); r != "python" || tag != "3.12-slim" {
		t.Fatalf("unexpected Python image: %s:%s", r, tag)
	}
	if got := shQuote("Web 'prod' $1"); got != "'Web '\\''prod'\\'' $1'" {
		t.Fatalf("unexpected shQuote: %s", got)
	}
	if !validEnvKey.MatchString("MY_VAR_1") || validEnvKey.MatchString("BAD;KEY") || !validHandlerFn.MatchString("lambda_handler") || validHandlerFn.MatchString("x;rm") {
		t.Fatal("env/handler validation mismatch")
	}
}

func TestECSAPI(t *testing.T) {
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		target := r.Header.Get("X-Amz-Target")
		switch target {
		case "AmazonEC2ContainerServiceV20141113.ListClusters":
			return response(200, `{"clusterArns":["arn:aws:ecs:ap-south-1:000000000000:cluster/c1"]}`), nil
		case "AmazonEC2ContainerServiceV20141113.DescribeClusters":
			return response(200, `{"clusters":[{"clusterName":"c1","status":"ACTIVE"}]}`), nil
		case "AmazonEC2ContainerServiceV20141113.CreateCluster":
			return response(200, `{"cluster":{"clusterName":"c2","status":"ACTIVE"}}`), nil
		}
		return response(404, `{"__type":"ClusterNotFoundException","message":"missing"}`), nil
	})}
	a := ECSAPI{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "ap-south-1"}
	res, err := a.handle(Request{Method: "ecs:clusters"})
	if err != nil || len(res.([]ECSCluster)) != 1 || res.([]ECSCluster)[0].ClusterName != "c1" {
		t.Fatalf("ecs:clusters failed: %+v %v", res, err)
	}
	if _, err := a.handle(Request{Method: "ecs:deleteCluster", Key: "c1", Confirm: "wrong"}); err == nil {
		t.Fatal("expected cluster confirm mismatch error")
	}
}

func TestEC2ResourceActions(t *testing.T) {
	var actions []string
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		body, _ := io.ReadAll(r.Body)
		vals, _ := url.ParseQuery(string(body))
		act := vals.Get("Action")
		actions = append(actions, act)
		switch act {
		case "CreateVolume":
			return response(200, `<CreateVolumeResponse><volumeId>vol-123</volumeId></CreateVolumeResponse>`), nil
		case "AttachVolume":
			return response(200, `<AttachVolumeResponse><status>attaching</status></AttachVolumeResponse>`), nil
		case "CreateVpc":
			return response(200, `<CreateVpcResponse><vpc><vpcId>vpc-abc</vpcId></vpc></CreateVpcResponse>`), nil
		case "CreateSecurityGroup":
			return response(200, `<CreateSecurityGroupResponse><groupId>sg-123</groupId></CreateSecurityGroupResponse>`), nil
		case "DescribeSecurityGroups":
			return response(200, `<DescribeSecurityGroupsResponse><securityGroupInfo><item><groupId>sg-123</groupId><groupName>web</groupName><groupDescription>Web SG</groupDescription><vpcId>vpc-abc</vpcId><ipPermissions><item><ipProtocol>tcp</ipProtocol><fromPort>443</fromPort><toPort>443</toPort><ipRanges><item><cidrIp>127.0.0.1/32</cidrIp></item></ipRanges></item></ipPermissions></item></securityGroupInfo></DescribeSecurityGroupsResponse>`), nil
		case "AuthorizeSecurityGroupIngress":
			if vals.Get("IpPermissions.1.FromPort") != "443" {
				t.Fatalf("unexpected port: %v", vals)
			}
			return response(200, `<AuthorizeSecurityGroupIngressResponse><return>true</return></AuthorizeSecurityGroupIngressResponse>`), nil
		case "RevokeSecurityGroupIngress":
			if vals.Get("GroupId") != "sg-123" || vals.Get("IpPermissions.1.IpRanges.1.CidrIp") != "127.0.0.1/32" {
				t.Fatalf("unexpected revoke params: %v", vals)
			}
			return response(200, `<RevokeSecurityGroupIngressResponse><return>true</return></RevokeSecurityGroupIngressResponse>`), nil
		case "AllocateAddress":
			return response(200, `<AllocateAddressResponse><allocationId>eipalloc-1</allocationId><publicIp>198.51.100.1</publicIp></AllocateAddressResponse>`), nil
		case "CreateLaunchTemplate":
			return response(200, `<CreateLaunchTemplateResponse><launchTemplate><launchTemplateId>lt-1</launchTemplateId></launchTemplate></CreateLaunchTemplateResponse>`), nil
		case "DescribeAvailabilityZones":
			return response(200, `<DescribeAvailabilityZonesResponse><availabilityZoneInfo><item><zoneName>us-east-1a</zoneName><zoneState>available</zoneState><zoneId>use1-az1</zoneId></item></availabilityZoneInfo></DescribeAvailabilityZonesResponse>`), nil
		}
		return response(400, `<Response><Errors><Error><Code>InvalidAction</Code><Message>`+act+`</Message></Error></Errors></Response>`), nil
	})}
	a := ec2API{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "us-east-1"}

	vol, err := a.resourceAction(Request{Method: "ec2:createVolume", Arg: `{"az":"us-east-1a","size":10,"volumeType":"gp3"}`})
	if err != nil || vol != "vol-123" {
		t.Fatalf("createVolume: %v %v", vol, err)
	}
	if _, err := a.resourceAction(Request{Method: "ec2:attachVolume", Arg: `{"volumeId":"vol-123","instanceId":"i-1","device":"/dev/sdf"}`}); err != nil {
		t.Fatalf("attachVolume: %v", err)
	}
	vpc, err := a.resourceAction(Request{Method: "ec2:createVpc", Arg: "10.0.0.0/16"})
	if err != nil || vpc != "vpc-abc" {
		t.Fatalf("createVpc: %v %v", vpc, err)
	}
	sg, err := a.resourceAction(Request{Method: "ec2:createSG", Arg: `{"name":"web","description":"Web SG","vpcId":"vpc-abc"}`})
	if err != nil || sg != "sg-123" {
		t.Fatalf("createSG: %v %v", sg, err)
	}
	sgs, err := a.resourceAction(Request{Method: "ec2:sgDetails"})
	if err != nil {
		t.Fatalf("sgDetails: %v", err)
	}
	list := sgs.([]EC2SGDetail)
	if len(list) != 1 || len(list[0].Ingress) != 1 || list[0].Ingress[0].FromPort != 443 || list[0].Ingress[0].CIDR != "127.0.0.1/32" {
		t.Fatalf("unexpected sgDetails: %+v", list)
	}
	if _, err := a.resourceAction(Request{Method: "ec2:sgIngress", Arg: `{"groupId":"sg-123","protocol":"tcp","fromPort":443,"toPort":443,"cidr":"127.0.0.1/32"}`}); err != nil {
		t.Fatalf("authorize sgIngress: %v", err)
	}
	if _, err := a.resourceAction(Request{Method: "ec2:sgIngress", Arg: `{"groupId":"sg-123","protocol":"tcp","fromPort":443,"toPort":443,"cidr":"127.0.0.1/32","revoke":true}`}); err != nil {
		t.Fatalf("revoke sgIngress: %v", err)
	}
	if _, err := a.resourceAction(Request{Method: "ec2:allocateEIP"}); err != nil {
		t.Fatalf("allocateEIP: %v", err)
	}
	lt, err := a.resourceAction(Request{Method: "ec2:createLT", Arg: `{"name":"web-lt","imageId":"ami-123","instanceType":"t4g.micro"}`})
	if err != nil || lt != "lt-1" {
		t.Fatalf("createLT: %v %v", lt, err)
	}
	if _, err := a.resourceAction(Request{Method: "ec2:createVolume", Arg: `{"az":"","size":10,"volumeType":"gp3"}`}); err != nil {
		t.Fatalf("createVolume empty az fallback failed: %v", err)
	}
	if len(actions) != 11 {
		t.Fatalf("expected 11 EC2 actions (incl AZ fallback + createVolume), got %d: %v", len(actions), actions)
	}
}

func TestEC2ZoneXMLUnmarshal(t *testing.T) {
	cli := &http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		return response(200, `<DescribeAvailabilityZonesResponse><availabilityZoneInfo><item><zoneName>us-east-1a</zoneName><zoneState>available</zoneState><zoneId>use1-az1</zoneId></item><item><zoneName>us-east-1b</zoneName><zoneState>available</zoneState><zoneId>use1-az2</zoneId></item></availabilityZoneInfo></DescribeAvailabilityZonesResponse>`), nil
	})}
	a := ec2API{ctx: t.Context(), client: cli, base: "http://127.0.0.1:4566", region: "us-east-1"}
	zones, err := a.describeZones()
	if err != nil {
		t.Fatalf("describeZones: %v", err)
	}
	if len(zones) != 2 || zones[0].ZoneName != "us-east-1a" || zones[0].ZoneID != "use1-az1" || zones[0].State != "available" {
		t.Fatalf("unexpected zones parsed: %+v", zones)
	}
}

func TestEnvDownloadInfo(t *testing.T) {
	u, _, _ := dockerDownloadInfo("darwin", "arm64")
	if !strings.Contains(u, "arm64/Docker.dmg") {
		t.Fatalf("unexpected mac arm64 docker url: %s", u)
	}
	u, _, _ = dockerDownloadInfo("windows", "amd64")
	if !strings.Contains(u, "Docker%20Desktop%20Installer.exe") {
		t.Fatalf("unexpected windows docker url: %s", u)
	}
	u, _, _ = awsCLIDownloadInfo("linux", "amd64")
	if !strings.Contains(u, "awscli-exe-linux-x86_64.zip") {
		t.Fatalf("unexpected linux aws cli url: %s", u)
	}
}
