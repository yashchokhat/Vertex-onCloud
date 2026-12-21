package setup

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/md5"
	"crypto/sha256"
	"encoding/base64"
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
)

var validRegion = regexp.MustCompile("^[a-z]{2}(-[a-z]+){1,3}-[0-9]+$")
var bucketPattern = regexp.MustCompile("^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$")
var ipPattern = regexp.MustCompile("^[0-9]+([.][0-9]+){3}$")

func ValidBucket(n string) bool {
	if !bucketPattern.MatchString(n) || ipPattern.MatchString(n) || strings.Contains(n, "..") {
		return false
	}
	for _, pre := range []string{"xn--", "sthree-", "amzn-s3-demo-"} {
		if strings.HasPrefix(n, pre) {
			return false
		}
	}
	for _, post := range []string{"-s3alias", "--ol-s3", ".mrap", "--x-s3", "--table-s3", "-an"} {
		if strings.HasSuffix(n, post) {
			return false
		}
	}
	return true
}

type api struct {
	ctx          context.Context
	client       *http.Client
	base, region string
	sign         Signer
}
type Bucket struct{ Name, CreationDate, BucketRegion string }
type Object struct {
	Key, LastModified, StorageClass, ETag, ContentType string
	Version                                            string `xml:"VersionId"`
	Size                                               int64
	Folder, Marker, IsLatest                           bool
}
type Page struct {
	Items []Object
	Next  string
}
type Tag struct{ Key, Value string }
type Settings struct {
	Versioning            bool
	Tags                  []Tag
	Public                [4]bool
	Encryption, Ownership bool
}
type bucketInfo struct {
	Versioning                                                                  string `xml:"Status"`
	Tags                                                                        []Tag  `xml:"TagSet>Tag"`
	Encryption                                                                  string `xml:"Rule>ApplyServerSideEncryptionByDefault>SSEAlgorithm"`
	Ownership                                                                   string `xml:"Rule>ObjectOwnership"`
	BlockPublicAcls, IgnorePublicAcls, BlockPublicPolicy, RestrictPublicBuckets bool
	Unavailable                                                                 []string
}
type s3Error struct {
	Code   string
	Status int
}

func (e s3Error) Error() string {
	if e.Status == 403 {
		return "Access denied. Check local S3 permissions."
	}
	return fmt.Sprintf("S3 %d · %s", e.Status, e.Code)
}
func escape(s string) string { return strings.ReplaceAll(url.QueryEscape(s), "+", "%20") }
func objectPath(bucket, key string) string {
	if key == "" {
		return "/" + bucket
	}
	return "/" + bucket + "/" + strings.ReplaceAll(escape(key), "%2F", "/")
}
func (a api) do(method, bucket, key string, q url.Values, body io.Reader, n int64, typ string, headers http.Header) (*http.Response, error) {
	if bucket != "" && !ValidBucket(bucket) {
		return nil, errors.New("Invalid S3 bucket name")
	}
	u := a.base + objectPath(bucket, key)
	if len(q) > 0 {
		u += "?" + strings.ReplaceAll(q.Encode(), "+", "%20")
	}
	r, e := http.NewRequestWithContext(a.ctx, method, u, body)
	if e != nil {
		return nil, errors.New("Invalid request")
	}
	var rawBody []byte
	if body != nil {
		if rs, ok := body.(*bytes.Buffer); ok {
			rawBody = append([]byte(nil), rs.Bytes()...)
		} else if sr, ok := body.(*strings.Reader); ok {
			rawBody = make([]byte, sr.Len())
			_, _ = sr.Read(rawBody)
			_, _ = sr.Seek(0, io.SeekStart)
			r.Body = io.NopCloser(bytes.NewReader(rawBody))
		}
	}
	r.ContentLength = n
	if typ != "" {
		r.Header.Set("Content-Type", typ)
	}
	for k, v := range headers {
		r.Header[k] = v
	}
	hash := "UNSIGNED-PAYLOAD"
	if body == nil {
		hash = fmt.Sprintf("%x", sha256.Sum256(nil))
	}
	r.Header.Set("X-Amz-Content-Sha256", hash)
	signWith := func(req *http.Request, reg string) error {
		if a.sign != nil {
			return a.sign(a.ctx, req, hash, reg)
		}
		localSign(req, hash, reg)
		return nil
	}
	if e = signWith(r, a.region); e != nil {
		return nil, e
	}
	res, e := a.client.Do(r)
	if e != nil {
		if a.ctx.Err() != nil {
			return nil, errors.New("Cancelled")
		}
		return nil, errors.New("Local connection lost. Reconnect and retry.")
	}
	if res.StatusCode == http.StatusMovedPermanently && bucket != "" && (body == nil || rawBody != nil) {
		targetRegion := strings.TrimSpace(res.Header.Get("X-Amz-Bucket-Region"))
		res.Body.Close()
		if validRegion.MatchString(targetRegion) && targetRegion != a.region {
			var retryBody io.Reader
			if rawBody != nil {
				retryBody = bytes.NewReader(rawBody)
			}
			r2, err2 := http.NewRequestWithContext(a.ctx, method, u, retryBody)
			if err2 == nil {
				r2.ContentLength = n
				if typ != "" {
					r2.Header.Set("Content-Type", typ)
				}
				for k, v := range headers {
					r2.Header[k] = v
				}
				r2.Header.Set("X-Amz-Content-Sha256", hash)
				if signWith(r2, targetRegion) == nil {
					if res2, errDo := a.client.Do(r2); errDo == nil {
						res = res2
					}
				}
			}
		}
	}
	if res.StatusCode/100 != 2 {
		defer res.Body.Close()
		var x struct{ Code string }
		xml.NewDecoder(io.LimitReader(res.Body, 65536)).Decode(&x)
		if x.Code == "" {
			x.Code = http.StatusText(res.StatusCode)
		}
		return nil, s3Error{x.Code, res.StatusCode}
	}
	return res, nil
}
func localSign(r *http.Request, hash, region string) {
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	scope := day + "/" + region + "/s3/aws4_request"
	signed := "host;x-amz-content-sha256;x-amz-date"
	cr := r.Method + "\n" + r.URL.EscapedPath() + "\n" + r.URL.RawQuery + "\nhost:" + r.URL.Host + "\nx-amz-content-sha256:" + hash + "\nx-amz-date:" + now + "\n\n" + signed + "\n" + hash
	key := []byte("AWS4test")
	for _, v := range []string{day, region, "s3", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(v))
		key = h.Sum(nil)
	}
	r.Header.Set("X-Amz-Date", now)
	r.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
}
func (a api) xml(method, bucket, key string, q url.Values, data string, out any) error {
	var body io.Reader
	headers := http.Header{}
	if data != "" {
		body = bytes.NewBufferString(data)
		sum := md5.Sum([]byte(data))
		headers.Set("Content-MD5", base64.StdEncoding.EncodeToString(sum[:]))
	}
	res, e := a.do(method, bucket, key, q, body, int64(len(data)), "application/xml", headers)
	if e != nil {
		return e
	}
	defer res.Body.Close()
	if out != nil {
		return xml.NewDecoder(io.LimitReader(res.Body, 32<<20)).Decode(out)
	}
	return nil
}
func sub(k string) url.Values { return url.Values{k: {""}} }
func (a api) buckets() ([]Bucket, error) {
	all := []Bucket{}
	q := url.Values{}
	for {
		var list struct {
			XMLName           xml.Name `xml:"ListAllMyBucketsResult"`
			Items             []Bucket `xml:"Buckets>Bucket"`
			ContinuationToken string
		}
		if e := a.xml("GET", "", "", q, "", &list); e != nil {
			return nil, e
		}
		all = append(all, list.Items...)
		if list.ContinuationToken == "" {
			break
		}
		if list.ContinuationToken == q.Get("continuation-token") {
			return nil, errors.New("Bucket pagination stalled")
		}
		q.Set("continuation-token", list.ContinuationToken)
	}
	return all, nil
}
func (a api) regionFor(b string) string {
	var loc string
	if a.xml("GET", b, "", sub("location"), "", &loc) != nil {
		return ""
	}
	if loc == "" {
		return "us-east-1"
	}
	if loc == "EU" {
		return "eu-west-1"
	}
	return loc
}
func (a api) page(q Request, flat bool) (Page, error) {
	v := url.Values{"prefix": {q.Prefix}, "max-keys": {"100"}}
	if !flat {
		v.Set("delimiter", "/")
	}
	if q.Versions {
		v.Set("versions", "")
		if q.Cursor != "" {
			k, id, _ := strings.Cut(q.Cursor, "\x00")
			v.Set("key-marker", k)
			if id != "" {
				v.Set("version-id-marker", id)
			}
		}
	} else {
		v.Set("list-type", "2")
		if q.Cursor != "" {
			v.Set("continuation-token", q.Cursor)
		}
	}
	var list struct {
		Contents                                                  []Object
		Version                                                   []Object
		DeleteMarker                                              []Object
		Folders                                                   []string `xml:"CommonPrefixes>Prefix"`
		NextContinuationToken, NextKeyMarker, NextVersionIdMarker string
		IsTruncated                                               bool
	}
	var page Page
	if e := a.xml("GET", q.Bucket, "", v, "", &list); e != nil {
		return page, e
	}
	page.Items = []Object{}
	for _, f := range list.Folders {
		page.Items = append(page.Items, Object{Key: f, Folder: true})
	}
	for _, o := range append(list.Contents, list.Version...) {
		if !flat && !q.Versions && o.Key == q.Prefix {
			continue
		}
		page.Items = append(page.Items, o)
	}
	for _, o := range list.DeleteMarker {
		o.Marker = true
		page.Items = append(page.Items, o)
	}
	if list.IsTruncated {
		page.Next = list.NextContinuationToken
		if q.Versions && list.NextKeyMarker != "" {
			page.Next = list.NextKeyMarker + "\x00" + list.NextVersionIdMarker
		}
		if page.Next == q.Cursor || page.Next == "" {
			return page, errors.New("Object pagination stalled")
		}
	}
	return page, nil
}
func version(v string) url.Values {
	if v == "" {
		return nil
	}
	return url.Values{"versionId": {v}}
}
func (a api) head(b, k, v string) (Object, error) {
	r, e := a.do("HEAD", b, k, version(v), nil, 0, "", nil)
	if e != nil {
		return Object{}, e
	}
	defer r.Body.Close()
	return Object{Key: k, Size: r.ContentLength, ETag: r.Header.Get("ETag"), ContentType: r.Header.Get("Content-Type"), Version: r.Header.Get("X-Amz-Version-Id"), LastModified: r.Header.Get("Last-Modified"), StorageClass: r.Header.Get("X-Amz-Storage-Class")}, nil
}
func (a api) remove(b string, items []Object) []string {
	failures := []string{}
	for _, o := range items {
		if a.ctx.Err() != nil {
			return append(failures, "Cancelled")
		}
		if o.Key == "" || o.Folder {
			failures = append(failures, "Select individual objects or markers")
			continue
		}
		if e := a.xml("DELETE", b, o.Key, version(o.Version), "", nil); e != nil {
			failures = append(failures, o.Key+" "+o.Version+" · "+e.Error())
		}
	}
	return failures
}
func (a api) empty(b string) (any, error) {
	for {
		page, e := a.page(Request{Bucket: b, Versions: true}, true)
		if e != nil {
			return nil, e
		}
		if len(page.Items) == 0 {
			return []string{}, nil
		}
		for _, o := range page.Items {
			if o.Version == "" {
				return nil, errors.New("Missing version ID. Empty stopped.")
			}
		}
		if errs := a.remove(b, page.Items); len(errs) > 0 {
			return errs, nil
		}
	}
}
func (s *session) s3(a api, q Request, pick Picker) (any, error) {
	b := q.Bucket
	if q.Method == "buckets" {
		rows, e := a.buckets()
		if e != nil {
			return nil, e
		}
		sem := make(chan struct{}, 6)
		var wg sync.WaitGroup
		for i := range rows {
			if rows[i].BucketRegion == "" {
				sem <- struct{}{}
				wg.Add(1)
				go func() { defer wg.Done(); defer func() { <-sem }(); rows[i].BucketRegion = a.regionFor(rows[i].Name) }()
			}
		}
		wg.Wait()
		return rows, nil
	}
	if !ValidBucket(b) {
		return nil, errors.New("Invalid bucket name")
	}
	if q.Method != "create" {
		if br := a.regionFor(b); validRegion.MatchString(br) {
			a.region = br
		}
	}
	switch q.Method {
	case "objects":
		return a.page(q, false)
	case "properties":
		return a.properties(b), nil
	case "create":
		return s.create(a, q)
	case "folder":
		if !strings.HasSuffix(q.Key, "/") || q.Key == "/" {
			return nil, errors.New("Enter a folder name")
		}
		return true, a.xml("PUT", b, q.Key, nil, "", nil)
	case "delete":
		phrase := "delete"
		for _, o := range q.Objects {
			if o.Version != "" {
				phrase = "permanently delete"
			}
		}
		if q.Confirm == phrase && len(q.Objects) > 0 {
			return a.remove(b, q.Objects), nil
		}
	case "empty":
		if q.Confirm == b {
			return a.empty(b)
		}
	case "deleteBucket":
		if q.Confirm == b {
			pg, e := a.page(Request{Bucket: b, Versions: true}, true)
			if e != nil {
				return nil, e
			}
			if len(pg.Items) > 0 {
				return nil, errors.New("Bucket is not empty. Empty it separately first.")
			}
			return true, a.xml("DELETE", b, "", nil, "", nil)
		}
	case "pick", "drop", "upload", "download", "open", "url", "discard":
		return s.transferFile(a, q, pick)
	case "fullConfig", "setVersioning", "setOwnership", "setEncryption", "setPublicAccess",
		"setBucketTags", "setPolicy", "setCORS", "setWebsite", "setAccelerate",
		"setRequestPayment", "setLifecycle", "metrics", "putMetricsConfig",
		"deleteMetricsConfig", "accessPoints", "createAccessPoint", "deleteAccessPoint",
		"copyObject", "renameObject", "getObjectTags", "setObjectTags":
		return a.s3ConfigAction(q)
	}
	return nil, errors.New("Check the requested action and confirmation")
}
