package setup

import (
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
)

type fileRef struct {
	path string
	Info os.FileInfo
	Key  string
}
type File struct {
	Token, Key string
	Size       int64
	Conflict   bool
}
type counter struct {
	r     io.Reader
	value *atomic.Int64
}

func (c counter) Read(p []byte) (int, error) { n, e := c.r.Read(p); c.value.Add(int64(n)); return n, e }
func (s *session) stage(a api, q Request, paths []string) ([]File, error) {
	files := []File{}
	for _, p := range paths {
		err := filepath.WalkDir(p, func(path string, d fs.DirEntry, e error) error {
			if e != nil {
				return errors.New("Unable to read selected files")
			}
			if d.IsDir() {
				return nil
			}
			info, e := d.Info()
			if e != nil || !info.Mode().IsRegular() {
				return nil
			}
			rel, e := filepath.Rel(filepath.Dir(p), path)
			if e != nil || !filepath.IsLocal(rel) {
				return errors.New("Invalid relative path")
			}
			key := q.Prefix + filepath.ToSlash(rel)
			if len(key) > 1024 {
				return errors.New("Object key exceeds 1024 bytes")
			}
			_, e = a.head(q.Bucket, key, "")
			if e != nil {
				if v, ok := e.(s3Error); !ok || v.Status != 404 {
					return e
				}
			}
			id := token()
			s.mu.Lock()
			s.files[id] = fileRef{path, info, key}
			s.mu.Unlock()
			files = append(files, File{id, key, info.Size(), e == nil})
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	return files, nil
}
func (s *session) transferFile(a api, q Request, pick Picker) (any, error) {
	switch q.Method {
	case "pick", "drop":
		if q.Arg != "files" && q.Arg != "folder" && q.Arg != "drop" {
			return nil, errors.New("Unknown selection")
		}
		return s.stage(a, q, pick(q.Arg, ""))
	case "discard":
		s.mu.Lock()
		delete(s.files, q.Token)
		s.mu.Unlock()
		return true, nil
	case "url":
		return a.base + objectPath(q.Bucket, q.Key) + func() string {
			if q.Version != "" {
				return "?versionId=" + escape(q.Version)
			}
			return ""
		}(), nil
	case "upload":
		s.mu.Lock()
		ref, ok := s.files[q.Token]
		s.mu.Unlock()
		if !ok || q.Key != ref.Key {
			return nil, errors.New("Select the file again")
		}
		f, e := os.Open(ref.path)
		if e != nil {
			return nil, errors.New("Selected file unavailable")
		}
		defer f.Close()
		info, e := f.Stat()
		if e != nil || !os.SameFile(ref.Info, info) || info.Size() != ref.Info.Size() || !info.ModTime().Equal(ref.Info.ModTime()) {
			return nil, errors.New("Local file changed. Select it again.")
		}
		if info.Size() > 5<<30 {
			return nil, errors.New("Single PUT limit is 5 GiB")
		}
		headers := http.Header{}
		if !q.Overwrite {
			if _, e = a.head(q.Bucket, q.Key, ""); e == nil {
				return nil, errors.New("Object exists. Confirm replacement.")
			} else if v, ok := e.(s3Error); !ok || v.Status != 404 {
				return nil, e
			}
			headers.Set("If-None-Match", "*")
		}
		typ := mime.TypeByExtension(filepath.Ext(ref.path))
		if typ == "" {
			typ = "application/octet-stream"
		}
		var body io.Reader = counter{f, &s.bytes}
		if info.Size() == 0 {
			body = nil
		}
		res, e := a.do("PUT", q.Bucket, q.Key, nil, body, info.Size(), typ, headers)
		if e != nil {
			return nil, e
		}
		res.Body.Close()
		s.mu.Lock()
		delete(s.files, q.Token)
		s.mu.Unlock()
		return true, nil
	case "open":
		o, e := a.head(q.Bucket, q.Key, q.Version)
		if e != nil {
			return nil, e
		}
		data := map[string]any{"Object": o}
		if o.Size < 0 || o.Size > 1<<20 {
			return data, nil
		}
		res, e := a.do("GET", q.Bucket, q.Key, version(q.Version), nil, 0, "", nil)
		if e != nil {
			return nil, e
		}
		defer res.Body.Close()
		b, e := io.ReadAll(io.LimitReader(res.Body, (1<<20)+1))
		if e != nil || len(b) > 1<<20 {
			return data, nil
		}
		typ := http.DetectContentType(b)
		if typ == "image/png" || typ == "image/jpeg" || typ == "image/webp" {
			data["Image"] = "data:" + typ + ";base64," + base64.StdEncoding.EncodeToString(b)
		} else if strings.HasPrefix(typ, "text/") {
			data["Text"] = string(b[:min(len(b), 32768)])
		}
		return data, nil
	case "download":
		paths := pick("save", filepath.Base(q.Key))
		if len(paths) != 1 {
			return false, nil
		}
		res, e := a.do("GET", q.Bucket, q.Key, version(q.Version), nil, 0, "", nil)
		if e != nil {
			return nil, e
		}
		defer res.Body.Close()
		f, e := os.CreateTemp(filepath.Dir(paths[0]), ".vertex-*")
		if e != nil {
			return nil, errors.New("Choose a writable folder")
		}
		defer os.Remove(f.Name())
		n, e := io.Copy(f, counter{res.Body, &s.bytes})
		closed := f.Close()
		if e != nil || closed != nil || a.ctx.Err() != nil || res.ContentLength >= 0 && n != res.ContentLength {
			return nil, errors.New("Download interrupted. Temporary file removed.")
		}
		if os.Rename(f.Name(), paths[0]) != nil {
			return nil, errors.New("Could not save download")
		}
		return fmt.Sprintf("%d bytes saved", n), nil
	}
	return nil, errors.New("Unsupported file action")
}
