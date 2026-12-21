package setup

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"
)

type S3Website struct {
	Enabled       bool   `json:"enabled"`
	IndexDocument string `json:"indexDocument"`
	ErrorDocument string `json:"errorDocument"`
}

type S3LifecycleRule struct {
	ID              string `json:"id"`
	Status          string `json:"status"` // Enabled | Disabled
	Prefix          string `json:"prefix"`
	ExpirationDays  int    `json:"expirationDays,omitempty"`
	NoncurrentDays  int    `json:"noncurrentDays,omitempty"`
	AbortMultipartD int    `json:"abortMultipartDays,omitempty"`
}

type S3MetricsConfig struct {
	ID     string `json:"id"`
	Prefix string `json:"prefix"`
}

type S3MetricsSummary struct {
	TotalObjects   int               `json:"totalObjects"`
	TotalBytes     int64             `json:"totalBytes"`
	AverageBytes   int64             `json:"averageBytes"`
	Prefixes       int               `json:"prefixes"`
	StorageClasses map[string]int64  `json:"storageClasses"`
	Largest        []Object          `json:"largest"`
	Configs        []S3MetricsConfig `json:"configs"`
	Truncated      bool              `json:"truncated"`
}

type S3AccessPoint struct {
	Name       string `json:"name"`
	Bucket     string `json:"bucket"`
	NetworkOrg string `json:"networkOrigin"`
	Alias      string `json:"alias,omitempty"`
	ARN        string `json:"arn,omitempty"`
}

type S3FullConfig struct {
	Region          string            `json:"region"`
	Versioning      string            `json:"versioning"`
	Ownership       string            `json:"ownership"`
	Encryption      string            `json:"encryption"`
	BlockPublic     [4]bool           `json:"blockPublic"`
	Tags            []Tag             `json:"tags"`
	Policy          string            `json:"policy"`
	CORS            string            `json:"cors"`
	Website         S3Website         `json:"website"`
	Accelerate      string            `json:"accelerate"`
	RequestPayment  string            `json:"requestPayment"`
	Lifecycle       []S3LifecycleRule `json:"lifecycle"`
	MetricsConfigs  []S3MetricsConfig `json:"metricsConfigs"`
	Unavailable     []string          `json:"unavailable"`
}

type corsRuleJSON struct {
	ID             string   `json:"ID,omitempty"`
	AllowedOrigins []string `json:"AllowedOrigins"`
	AllowedMethods []string `json:"AllowedMethods"`
	AllowedHeaders []string `json:"AllowedHeaders,omitempty"`
	ExposeHeaders  []string `json:"ExposeHeaders,omitempty"`
	MaxAgeSeconds  int      `json:"MaxAgeSeconds,omitempty"`
}

func (a api) getBody(method, bucket, key string, q url.Values) (string, error) {
	res, err := a.do(method, bucket, key, q, nil, 0, "", nil)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	b, err := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func (a api) fullConfig(b string) S3FullConfig {
	cfg := S3FullConfig{
		Region:         a.regionFor(b),
		Versioning:     "Disabled",
		Ownership:      "",
		Encryption:     "",
		Tags:           []Tag{},
		Accelerate:     "Suspended",
		RequestPayment: "BucketOwner",
		Lifecycle:      []S3LifecycleRule{},
		MetricsConfigs: []S3MetricsConfig{},
		Unavailable:    []string{},
	}
	info := a.properties(b)
	if info.Versioning != "" {
		cfg.Versioning = info.Versioning
	}
	cfg.Ownership = info.Ownership
	cfg.Encryption = info.Encryption
	cfg.BlockPublic = [4]bool{info.BlockPublicAcls, info.IgnorePublicAcls, info.BlockPublicPolicy, info.RestrictPublicBuckets}
	if info.Tags != nil {
		cfg.Tags = info.Tags
	}
	if info.Unavailable != nil {
		cfg.Unavailable = append(cfg.Unavailable, info.Unavailable...)
	}

	if body, err := a.getBody("GET", b, "", sub("policy")); err == nil {
		cfg.Policy = strings.TrimSpace(body)
	} else if se, ok := err.(s3Error); !ok || se.Status != 404 {
		cfg.Unavailable = append(cfg.Unavailable, "policy")
	}

	if rules, err := a.getCORS(b); err == nil {
		if raw, e := json.MarshalIndent(rules, "", "  "); e == nil {
			cfg.CORS = string(raw)
		}
	} else if se, ok := err.(s3Error); !ok || se.Status != 404 {
		cfg.Unavailable = append(cfg.Unavailable, "cors")
	}

	var web struct {
		Index struct {
			Suffix string `xml:"Suffix"`
		} `xml:"IndexDocument"`
		Error struct {
			Key string `xml:"Key"`
		} `xml:"ErrorDocument"`
	}
	if err := a.xml("GET", b, "", sub("website"), "", &web); err == nil && web.Index.Suffix != "" {
		cfg.Website = S3Website{Enabled: true, IndexDocument: web.Index.Suffix, ErrorDocument: web.Error.Key}
	} else if se, ok := err.(s3Error); err != nil && (!ok || se.Status != 404) {
		cfg.Unavailable = append(cfg.Unavailable, "website")
	}

	var acc struct {
		Status string `xml:"Status"`
	}
	if err := a.xml("GET", b, "", sub("accelerate"), "", &acc); err == nil && acc.Status != "" {
		cfg.Accelerate = acc.Status
	} else if err != nil {
		cfg.Unavailable = append(cfg.Unavailable, "accelerate")
	}

	var pay struct {
		Payer string `xml:"Payer"`
	}
	if err := a.xml("GET", b, "", sub("requestPayment"), "", &pay); err == nil && pay.Payer != "" {
		cfg.RequestPayment = pay.Payer
	} else if err != nil {
		cfg.Unavailable = append(cfg.Unavailable, "requestPayment")
	}

	if lc, err := a.getLifecycle(b); err == nil {
		cfg.Lifecycle = lc
	} else if se, ok := err.(s3Error); !ok || se.Status != 404 {
		cfg.Unavailable = append(cfg.Unavailable, "lifecycle")
	}

	if mc, err := a.listMetricsConfigs(b); err == nil {
		cfg.MetricsConfigs = mc
	} else if se, ok := err.(s3Error); !ok || se.Status != 404 {
		cfg.Unavailable = append(cfg.Unavailable, "metrics")
	}

	return cfg
}

func (a api) getCORS(b string) ([]corsRuleJSON, error) {
	var raw struct {
		Rules []struct {
			ID             string   `xml:"ID"`
			AllowedOrigins []string `xml:"AllowedOrigin"`
			AllowedMethods []string `xml:"AllowedMethod"`
			AllowedHeaders []string `xml:"AllowedHeader"`
			ExposeHeaders  []string `xml:"ExposeHeader"`
			MaxAgeSeconds  int      `xml:"MaxAgeSeconds"`
		} `xml:"CORSRule"`
	}
	if err := a.xml("GET", b, "", sub("cors"), "", &raw); err != nil {
		return nil, err
	}
	out := make([]corsRuleJSON, 0, len(raw.Rules))
	for _, r := range raw.Rules {
		out = append(out, corsRuleJSON{
			ID:             r.ID,
			AllowedOrigins: r.AllowedOrigins,
			AllowedMethods: r.AllowedMethods,
			AllowedHeaders: r.AllowedHeaders,
			ExposeHeaders:  r.ExposeHeaders,
			MaxAgeSeconds:  r.MaxAgeSeconds,
		})
	}
	return out, nil
}

func (a api) putCORS(b, rawJSON string) error {
	var rules []corsRuleJSON
	if err := json.Unmarshal([]byte(rawJSON), &rules); err != nil {
		return errors.New("CORS must be a valid JSON array of rules.")
	}
	if len(rules) == 0 {
		return a.xml("DELETE", b, "", sub("cors"), "", nil)
	}
	var sb strings.Builder
	sb.WriteString("<CORSConfiguration>")
	for _, r := range rules {
		if len(r.AllowedOrigins) == 0 || len(r.AllowedMethods) == 0 {
			return errors.New("Each CORS rule requires AllowedOrigins and AllowedMethods.")
		}
		sb.WriteString("<CORSRule>")
		if r.ID != "" {
			writeTag(&sb, "ID", r.ID)
		}
		for _, o := range r.AllowedOrigins {
			writeTag(&sb, "AllowedOrigin", o)
		}
		for _, m := range r.AllowedMethods {
			writeTag(&sb, "AllowedMethod", m)
		}
		for _, h := range r.AllowedHeaders {
			writeTag(&sb, "AllowedHeader", h)
		}
		for _, h := range r.ExposeHeaders {
			writeTag(&sb, "ExposeHeader", h)
		}
		if r.MaxAgeSeconds > 0 {
			writeTag(&sb, "MaxAgeSeconds", strconv.Itoa(r.MaxAgeSeconds))
		}
		sb.WriteString("</CORSRule>")
	}
	sb.WriteString("</CORSConfiguration>")
	return a.xml("PUT", b, "", sub("cors"), sb.String(), nil)
}

func writeTag(sb *strings.Builder, name, val string) {
	sb.WriteByte('<')
	sb.WriteString(name)
	sb.WriteByte('>')
	_ = xml.EscapeText(sb, []byte(val))
	sb.WriteString("</")
	sb.WriteString(name)
	sb.WriteByte('>')
}

func (a api) getLifecycle(b string) ([]S3LifecycleRule, error) {
	var raw struct {
		Rules []struct {
			ID     string `xml:"ID"`
			Status string `xml:"Status"`
			Prefix string `xml:"Filter>Prefix"`
			OldPre string `xml:"Prefix"`
			Exp    struct {
				Days int `xml:"Days"`
			} `xml:"Expiration"`
			NC struct {
				Days int `xml:"NoncurrentDays"`
			} `xml:"NoncurrentVersionExpiration"`
			Abort struct {
				Days int `xml:"DaysAfterInitiation"`
			} `xml:"AbortIncompleteMultipartUpload"`
		} `xml:"Rule"`
	}
	if err := a.xml("GET", b, "", sub("lifecycle"), "", &raw); err != nil {
		return nil, err
	}
	out := make([]S3LifecycleRule, 0, len(raw.Rules))
	for _, r := range raw.Rules {
		pre := r.Prefix
		if pre == "" {
			pre = r.OldPre
		}
		out = append(out, S3LifecycleRule{
			ID:              r.ID,
			Status:          r.Status,
			Prefix:          pre,
			ExpirationDays:  r.Exp.Days,
			NoncurrentDays:  r.NC.Days,
			AbortMultipartD: r.Abort.Days,
		})
	}
	return out, nil
}

func (a api) putLifecycle(b string, rules []S3LifecycleRule) error {
	if len(rules) == 0 {
		return a.xml("DELETE", b, "", sub("lifecycle"), "", nil)
	}
	var sb strings.Builder
	sb.WriteString("<LifecycleConfiguration>")
	for _, r := range rules {
		if strings.TrimSpace(r.ID) == "" {
			return errors.New("Lifecycle rule ID is required.")
		}
		st := r.Status
		if st != "Disabled" {
			st = "Enabled"
		}
		sb.WriteString("<Rule>")
		writeTag(&sb, "ID", r.ID)
		sb.WriteString("<Filter>")
		if r.Prefix != "" {
			writeTag(&sb, "Prefix", r.Prefix)
		}
		sb.WriteString("</Filter>")
		writeTag(&sb, "Status", st)
		if r.ExpirationDays > 0 {
			sb.WriteString("<Expiration>")
			writeTag(&sb, "Days", strconv.Itoa(r.ExpirationDays))
			sb.WriteString("</Expiration>")
		}
		if r.NoncurrentDays > 0 {
			sb.WriteString("<NoncurrentVersionExpiration>")
			writeTag(&sb, "NoncurrentDays", strconv.Itoa(r.NoncurrentDays))
			sb.WriteString("</NoncurrentVersionExpiration>")
		}
		if r.AbortMultipartD > 0 {
			sb.WriteString("<AbortIncompleteMultipartUpload>")
			writeTag(&sb, "DaysAfterInitiation", strconv.Itoa(r.AbortMultipartD))
			sb.WriteString("</AbortIncompleteMultipartUpload>")
		}
		sb.WriteString("</Rule>")
	}
	sb.WriteString("</LifecycleConfiguration>")
	return a.xml("PUT", b, "", sub("lifecycle"), sb.String(), nil)
}

func (a api) listMetricsConfigs(b string) ([]S3MetricsConfig, error) {
	var raw struct {
		Items []struct {
			ID     string `xml:"Id"`
			Prefix string `xml:"Filter>Prefix"`
		} `xml:"MetricsConfiguration"`
	}
	if err := a.xml("GET", b, "", sub("metrics"), "", &raw); err != nil {
		return nil, err
	}
	out := make([]S3MetricsConfig, 0, len(raw.Items))
	for _, it := range raw.Items {
		out = append(out, S3MetricsConfig{ID: it.ID, Prefix: it.Prefix})
	}
	return out, nil
}

func (a api) metricsSummary(b string) (S3MetricsSummary, error) {
	sum := S3MetricsSummary{
		StorageClasses: map[string]int64{},
		Largest:        []Object{},
		Configs:        []S3MetricsConfig{},
	}
	prefixes := map[string]bool{}
	all := []Object{}
	cursor := ""
	for i := 0; i < 20; i++ {
		pg, err := a.page(Request{Bucket: b, Cursor: cursor}, true)
		if err != nil {
			return sum, err
		}
		for _, o := range pg.Items {
			if o.Folder || o.Marker {
				continue
			}
			sum.TotalObjects++
			sum.TotalBytes += o.Size
			cls := o.StorageClass
			if cls == "" {
				cls = "STANDARD"
			}
			sum.StorageClasses[cls] += o.Size
			if idx := strings.LastIndex(o.Key, "/"); idx > 0 {
				prefixes[o.Key[:idx+1]] = true
			}
			all = append(all, o)
		}
		if pg.Next == "" {
			break
		}
		if i == 19 {
			sum.Truncated = true
		}
		cursor = pg.Next
	}
	sum.Prefixes = len(prefixes)
	if sum.TotalObjects > 0 {
		sum.AverageBytes = sum.TotalBytes / int64(sum.TotalObjects)
	}
	sort.Slice(all, func(i, j int) bool { return all[i].Size > all[j].Size })
	if len(all) > 10 {
		all = all[:10]
	}
	sum.Largest = all
	if cfgs, err := a.listMetricsConfigs(b); err == nil {
		sum.Configs = cfgs
	}
	return sum, nil
}

func (a api) s3ControlDo(method, path string, q url.Values, body string, out any) error {
	u := a.base + path
	if len(q) > 0 {
		u += "?" + q.Encode()
	}
	var rd io.Reader
	if body != "" {
		rd = strings.NewReader(body)
	}
	req, err := http.NewRequestWithContext(a.ctx, method, u, rd)
	if err != nil {
		return err
	}
	req.Header.Set("x-amz-account-id", "000000000000")
	if body != "" {
		req.Header.Set("Content-Type", "application/xml")
	}
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(body)))
	req.Header.Set("X-Amz-Content-Sha256", hash)
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	scope := day + "/" + a.region + "/s3/aws4_request"
	signed := "host;x-amz-account-id;x-amz-content-sha256;x-amz-date"
	cr := method + "\n" + req.URL.EscapedPath() + "\n" + req.URL.RawQuery +
		"\nhost:" + req.URL.Host +
		"\nx-amz-account-id:000000000000" +
		"\nx-amz-content-sha256:" + hash +
		"\nx-amz-date:" + now + "\n\n" + signed + "\n" + hash
	key := []byte("AWS4test")
	for _, v := range []string{day, a.region, "s3", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(v))
		key = h.Sum(nil)
	}
	req.Header.Set("X-Amz-Date", now)
	req.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
	resp, err := a.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		return s3Error{Code: http.StatusText(resp.StatusCode), Status: resp.StatusCode}
	}
	if out != nil {
		return xml.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(out)
	}
	return nil
}

func (a api) listAccessPoints(b string) ([]S3AccessPoint, error) {
	var raw struct {
		Items []struct {
			Name          string `xml:"Name"`
			Bucket        string `xml:"Bucket"`
			NetworkOrigin string `xml:"NetworkOrigin"`
			Alias         string `xml:"Alias"`
			ARN           string `xml:"AccessPointArn"`
		} `xml:"AccessPointList>AccessPoint"`
	}
	q := url.Values{"bucket": {b}}
	if err := a.s3ControlDo("GET", "/v20180820/accesspoint", q, "", &raw); err != nil {
		return nil, err
	}
	out := make([]S3AccessPoint, 0, len(raw.Items))
	for _, it := range raw.Items {
		out = append(out, S3AccessPoint{it.Name, it.Bucket, it.NetworkOrigin, it.Alias, it.ARN})
	}
	return out, nil
}

func (a api) s3ConfigAction(q Request) (any, error) {
	b := q.Bucket
	switch q.Method {
	case "fullConfig":
		return a.fullConfig(b), nil
	case "setVersioning":
		st := "Suspended"
		if q.Arg == "Enabled" {
			st = "Enabled"
		}
		return true, a.xml("PUT", b, "", sub("versioning"), "<VersioningConfiguration><Status>"+st+"</Status></VersioningConfiguration>", nil)
	case "setOwnership":
		switch q.Arg {
		case "BucketOwnerEnforced", "BucketOwnerPreferred", "ObjectWriter":
		default:
			return nil, errors.New("Invalid Object Ownership value.")
		}
		return true, a.xml("PUT", b, "", sub("ownershipControls"), "<OwnershipControls><Rule><ObjectOwnership>"+q.Arg+"</ObjectOwnership></Rule></OwnershipControls>", nil)
	case "setEncryption":
		if q.Arg == "none" {
			return true, a.xml("DELETE", b, "", sub("encryption"), "", nil)
		}
		algo := "AES256"
		if q.Arg == "aws:kms" {
			algo = "aws:kms"
		}
		return true, a.xml("PUT", b, "", sub("encryption"), "<ServerSideEncryptionConfiguration><Rule><ApplyServerSideEncryptionByDefault><SSEAlgorithm>"+algo+"</SSEAlgorithm></ApplyServerSideEncryptionByDefault></Rule></ServerSideEncryptionConfiguration>", nil)
	case "setPublicAccess":
		block := "<PublicAccessBlockConfiguration>"
		for i, k := range publicKeys {
			if !q.Settings.Public[i] && q.Confirm != "acknowledge" {
				return nil, errors.New("Acknowledge public access changes before disabling block settings.")
			}
			block += "<" + k + ">" + strconv.FormatBool(q.Settings.Public[i]) + "</" + k + ">"
		}
		return true, a.xml("PUT", b, "", sub("publicAccessBlock"), block+"</PublicAccessBlockConfiguration>", nil)
	case "setBucketTags":
		if len(q.Settings.Tags) == 0 {
			return true, a.xml("DELETE", b, "", sub("tagging"), "", nil)
		}
		seen := map[string]bool{}
		for _, t := range q.Settings.Tags {
			if strings.TrimSpace(t.Key) == "" || seen[t.Key] || strings.HasPrefix(t.Key, "aws:") || len(q.Settings.Tags) > 50 {
				return nil, errors.New("Check tag keys (unique, nonempty, no aws: prefix, max 50).")
			}
			seen[t.Key] = true
		}
		raw, err := xml.Marshal(q.Settings.Tags)
		if err != nil {
			return nil, err
		}
		return true, a.xml("PUT", b, "", sub("tagging"), "<Tagging><TagSet>"+string(raw)+"</TagSet></Tagging>", nil)
	case "setPolicy":
		p := strings.TrimSpace(q.Arg)
		if p == "" {
			return true, a.xml("DELETE", b, "", sub("policy"), "", nil)
		}
		if !json.Valid([]byte(p)) {
			return nil, errors.New("Bucket policy must be valid JSON.")
		}
		return true, a.xml("PUT", b, "", sub("policy"), p, nil)
	case "setCORS":
		return true, a.putCORS(b, q.Arg)
	case "setWebsite":
		var w S3Website
		if err := json.Unmarshal([]byte(q.Arg), &w); err != nil {
			return nil, errors.New("Invalid website configuration.")
		}
		if !w.Enabled {
			return true, a.xml("DELETE", b, "", sub("website"), "", nil)
		}
		if strings.TrimSpace(w.IndexDocument) == "" {
			return nil, errors.New("Index document suffix is required (e.g. index.html).")
		}
		var sb strings.Builder
		sb.WriteString("<WebsiteConfiguration><IndexDocument>")
		writeTag(&sb, "Suffix", strings.TrimSpace(w.IndexDocument))
		sb.WriteString("</IndexDocument>")
		if strings.TrimSpace(w.ErrorDocument) != "" {
			sb.WriteString("<ErrorDocument>")
			writeTag(&sb, "Key", strings.TrimSpace(w.ErrorDocument))
			sb.WriteString("</ErrorDocument>")
		}
		sb.WriteString("</WebsiteConfiguration>")
		return true, a.xml("PUT", b, "", sub("website"), sb.String(), nil)
	case "setAccelerate":
		st := "Suspended"
		if q.Arg == "Enabled" {
			st = "Enabled"
		}
		return true, a.xml("PUT", b, "", sub("accelerate"), "<AccelerateConfiguration><Status>"+st+"</Status></AccelerateConfiguration>", nil)
	case "setRequestPayment":
		payer := "BucketOwner"
		if q.Arg == "Requester" {
			payer = "Requester"
		}
		return true, a.xml("PUT", b, "", sub("requestPayment"), "<RequestPaymentConfiguration><Payer>"+payer+"</Payer></RequestPaymentConfiguration>", nil)
	case "setLifecycle":
		var rules []S3LifecycleRule
		if err := json.Unmarshal([]byte(q.Arg), &rules); err != nil {
			return nil, errors.New("Invalid lifecycle rules JSON.")
		}
		return true, a.putLifecycle(b, rules)
	case "metrics":
		return a.metricsSummary(b)
	case "putMetricsConfig":
		var mc S3MetricsConfig
		if err := json.Unmarshal([]byte(q.Arg), &mc); err != nil || strings.TrimSpace(mc.ID) == "" {
			return nil, errors.New("Enter a valid metrics configuration ID.")
		}
		var sb strings.Builder
		sb.WriteString("<MetricsConfiguration>")
		writeTag(&sb, "Id", strings.TrimSpace(mc.ID))
		if strings.TrimSpace(mc.Prefix) != "" {
			sb.WriteString("<Filter>")
			writeTag(&sb, "Prefix", strings.TrimSpace(mc.Prefix))
			sb.WriteString("</Filter>")
		}
		sb.WriteString("</MetricsConfiguration>")
		return true, a.xml("PUT", b, "", url.Values{"metrics": {""}, "id": {strings.TrimSpace(mc.ID)}}, sb.String(), nil)
	case "deleteMetricsConfig":
		return true, a.xml("DELETE", b, "", url.Values{"metrics": {""}, "id": {strings.TrimSpace(q.Arg)}}, "", nil)
	case "accessPoints":
		aps, err := a.listAccessPoints(b)
		if err != nil {
			return map[string]any{"items": []S3AccessPoint{}, "unavailable": err.Error()}, nil
		}
		return map[string]any{"items": aps, "unavailable": ""}, nil
	case "createAccessPoint":
		apName := strings.TrimSpace(q.Arg)
		if apName == "" {
			return nil, errors.New("Enter an access point name.")
		}
		var sb strings.Builder
		sb.WriteString("<CreateAccessPointRequest>")
		writeTag(&sb, "Bucket", b)
		sb.WriteString("</CreateAccessPointRequest>")
		return true, a.s3ControlDo("PUT", "/v20180820/accesspoint/"+escape(apName), nil, sb.String(), nil)
	case "deleteAccessPoint":
		apName := strings.TrimSpace(q.Arg)
		if apName == "" {
			return nil, errors.New("Access point name is required.")
		}
		return true, a.s3ControlDo("DELETE", "/v20180820/accesspoint/"+escape(apName), nil, "", nil)
	case "copyObject":
		// Arg = "destBucket/destKey" or "destKey" (same bucket)
		destBucket, destKey := b, strings.TrimSpace(q.Arg)
		if q.Token != "" && ValidBucket(q.Token) {
			destBucket = q.Token
		}
		if destKey == "" || q.Key == "" {
			return nil, errors.New("Source and destination keys are required.")
		}
		h := http.Header{}
		src := "/" + b + "/" + strings.ReplaceAll(escape(q.Key), "%2F", "/")
		if q.Version != "" {
			src += "?versionId=" + escape(q.Version)
		}
		h.Set("x-amz-copy-source", src)
		res, err := a.do("PUT", destBucket, destKey, nil, nil, 0, "", h)
		if err != nil {
			return nil, err
		}
		res.Body.Close()
		return true, nil
	case "renameObject":
		destKey := strings.TrimSpace(q.Arg)
		if destKey == "" || q.Key == "" || destKey == q.Key {
			return nil, errors.New("Enter a new destination key.")
		}
		h := http.Header{}
		h.Set("x-amz-copy-source", "/"+b+"/"+strings.ReplaceAll(escape(q.Key), "%2F", "/"))
		res, err := a.do("PUT", b, destKey, nil, nil, 0, "", h)
		if err != nil {
			return nil, err
		}
		res.Body.Close()
		return true, a.xml("DELETE", b, q.Key, nil, "", nil)
	case "getObjectTags":
		var out struct {
			Tags []Tag `xml:"TagSet>Tag"`
		}
		if err := a.xml("GET", b, q.Key, url.Values{"tagging": {""}}, "", &out); err != nil {
			return nil, err
		}
		if out.Tags == nil {
			out.Tags = []Tag{}
		}
		return out.Tags, nil
	case "setObjectTags":
		if len(q.Settings.Tags) == 0 {
			return true, a.xml("DELETE", b, q.Key, url.Values{"tagging": {""}}, "", nil)
		}
		raw, err := xml.Marshal(q.Settings.Tags)
		if err != nil {
			return nil, err
		}
		return true, a.xml("PUT", b, q.Key, url.Values{"tagging": {""}}, "<Tagging><TagSet>"+string(raw)+"</TagSet></Tagging>", nil)
	}
	return nil, errors.New("Unsupported S3 config action")
}
