package setup

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"time"
)

// Offline macOS host only. Wails injects the SDK v2 implementation.
func LocalList(ctx context.Context, c *http.Client, base string) error {
	r, e := http.NewRequestWithContext(ctx, "GET", base+"/", nil)
	if e != nil {
		return e
	}
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	empty := fmt.Sprintf("%x", sha256.Sum256(nil))
	scope := day + "/" + Region + "/s3/aws4_request"
	signed := "host;x-amz-content-sha256;x-amz-date"
	cr := "GET\n/\n\nhost:" + r.URL.Host + "\nx-amz-content-sha256:" + empty + "\nx-amz-date:" + now + "\n\n" + signed + "\n" + empty
	key := []byte("AWS4test")
	for _, part := range []string{day, Region, "s3", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(part))
		key = h.Sum(nil)
	}
	r.Header.Set("X-Amz-Date", now)
	r.Header.Set("X-Amz-Content-Sha256", empty)
	r.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
	resp, e := c.Do(r)
	if e != nil {
		return e
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return errors.New("S3 request refused")
	}
	return validateS3(resp.Body)
}
