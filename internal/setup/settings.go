package setup

import (
	"encoding/xml"
	"errors"
	"fmt"
	"reflect"
	"strconv"
	"strings"
)

var sections = []string{"ownershipControls", "publicAccessBlock", "versioning", "tagging", "encryption"}
var publicKeys = []string{"BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets"}

func (a api) properties(b string) bucketInfo {
	var info bucketInfo
	for _, section := range sections {
		if e := a.xml("GET", b, "", sub(section), "", &info); e != nil {
			if v, ok := e.(s3Error); ok && v.Status == 404 && section == "tagging" {
				continue
			}
			info.Unavailable = append(info.Unavailable, section)
		}
	}
	return info
}

type pendingCreate struct {
	Bucket string
	Steps  []setting
}
type setting struct{ Name, XML string }

func settings(q Request) ([]setting, error) {
	s := q.Settings
	var steps []setting
	if s.Ownership {
		steps = append(steps, setting{"ownershipControls", "<OwnershipControls><Rule><ObjectOwnership>BucketOwnerEnforced</ObjectOwnership></Rule></OwnershipControls>"})
	}
	block := "<PublicAccessBlockConfiguration>"
	for i, key := range publicKeys {
		if !s.Public[i] && q.Confirm != "acknowledge" {
			return nil, errors.New("Acknowledge public access changes")
		}
		block += "<" + key + ">" + strconv.FormatBool(s.Public[i]) + "</" + key + ">"
	}
	steps = append(steps, setting{"publicAccessBlock", block + "</PublicAccessBlockConfiguration>"})
	if s.Versioning {
		steps = append(steps, setting{"versioning", "<VersioningConfiguration><Status>Enabled</Status></VersioningConfiguration>"})
	}
	if len(s.Tags) > 0 {
		seen := map[string]bool{}
		for _, t := range s.Tags {
			if strings.TrimSpace(t.Key) == "" || seen[t.Key] || strings.HasPrefix(t.Key, "aws:") || len(s.Tags) > 50 {
				return nil, errors.New("Check tag names and duplicates")
			}
			seen[t.Key] = true
		}
		raw, e := xml.Marshal(s.Tags)
		if e != nil {
			return nil, e
		}
		steps = append(steps, setting{"tagging", "<Tagging><TagSet>" + string(raw) + "</TagSet></Tagging>"})
	}
	if s.Encryption {
		steps = append(steps, setting{"encryption", "<ServerSideEncryptionConfiguration><Rule><ApplyServerSideEncryptionByDefault><SSEAlgorithm>AES256</SSEAlgorithm></ApplyServerSideEncryptionByDefault></Rule></ServerSideEncryptionConfiguration>"})
	}
	return steps, nil
}
func (s *session) create(a api, q Request) (any, error) {
	if !s.creating.TryLock() {
		return nil, errors.New("Bucket creation in progress")
	}
	defer s.creating.Unlock()
	b, id := q.Bucket, q.Token
	if id == "" {
		steps, e := settings(q)
		if e != nil {
			return nil, e
		}
		rows, e := a.buckets()
		if e != nil {
			return nil, e
		}
		for _, r := range rows {
			if r.Name == b {
				return nil, errors.New("Bucket already exists")
			}
		}
		data := ""
		if a.region != "us-east-1" {
			data = "<CreateBucketConfiguration xmlns=\"http://s3.amazonaws.com/doc/2006-03-01/\"><LocationConstraint>" + a.region + "</LocationConstraint></CreateBucketConfiguration>"
		}
		if e := a.xml("PUT", b, "", nil, data, nil); e != nil {
			return nil, e
		}
		id = token()
		s.pending[id] = pendingCreate{b, steps}
	}
	pending, ok := s.pending[id]
	if !ok || pending.Bucket != b {
		return nil, errors.New("Invalid settings retry")
	}
	var failed []setting
	var messages []string
	for _, step := range pending.Steps {
		e := a.xml("PUT", b, "", sub(step.Name), step.XML, nil)
		if e == nil {
			var info bucketInfo
			e = a.xml("GET", b, "", sub(step.Name), "", &info)
			if e == nil {
				match := true
				switch step.Name {
				case "versioning":
					match = info.Versioning == "Enabled"
				case "ownershipControls":
					match = info.Ownership == "BucketOwnerEnforced"
				case "encryption":
					match = info.Encryption == "AES256"
				case "publicAccessBlock":
					match = q.Settings.Public == [4]bool{info.BlockPublicAcls, info.IgnorePublicAcls, info.BlockPublicPolicy, info.RestrictPublicBuckets}
				case "tagging":
					toMap := func(t []Tag) map[string]string {
						m := map[string]string{}
						for _, tag := range t {
							m[tag.Key] = tag.Value
						}
						return m
					}
					match = reflect.DeepEqual(toMap(info.Tags), toMap(q.Settings.Tags))
				}
				if !match {
					e = errors.New("could not verify saved value")
				}
			}
		}
		if e != nil {
			failed = append(failed, step)
			messages = append(messages, fmt.Sprintf("%s · %v", step.Name, e))
		}
	}
	if len(failed) > 0 {
		s.pending[id] = pendingCreate{b, failed}
		return map[string]any{"Retry": id, "Errors": messages}, nil
	}
	delete(s.pending, id)
	return map[string]string{"Retry": ""}, nil
}
