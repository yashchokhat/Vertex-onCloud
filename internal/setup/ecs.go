package setup

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"runtime"
	"strings"
	"time"
)

type ECSCluster struct {
	ClusterArn                        string `json:"clusterArn"`
	ClusterName                       string `json:"clusterName"`
	Status                            string `json:"status"`
	RegisteredContainerInstancesCount int    `json:"registeredContainerInstancesCount"`
	RunningTasksCount                 int    `json:"runningTasksCount"`
	PendingTasksCount                 int    `json:"pendingTasksCount"`
	ActiveServicesCount               int    `json:"activeServicesCount"`
}

type ECSContainerDef struct {
	Name         string `json:"name"`
	Image        string `json:"image"`
	CPU          int    `json:"cpu,omitempty"`
	Memory       int    `json:"memory,omitempty"`
	Essential    *bool  `json:"essential,omitempty"`
	PortMappings []struct {
		ContainerPort int    `json:"containerPort"`
		Protocol      string `json:"protocol,omitempty"`
	} `json:"portMappings,omitempty"`
}

type ECSTaskDef struct {
	TaskDefinitionArn    string            `json:"taskDefinitionArn"`
	Family               string            `json:"family"`
	Revision             int               `json:"revision"`
	Status               string            `json:"status"`
	NetworkMode          string            `json:"networkMode"`
	CPU                  string            `json:"cpu,omitempty"`
	Memory               string            `json:"memory,omitempty"`
	ContainerDefinitions []ECSContainerDef `json:"containerDefinitions"`
}

type ECSService struct {
	ServiceArn     string `json:"serviceArn"`
	ServiceName    string `json:"serviceName"`
	ClusterArn     string `json:"clusterArn"`
	Status         string `json:"status"`
	DesiredCount   int    `json:"desiredCount"`
	RunningCount   int    `json:"runningCount"`
	PendingCount   int    `json:"pendingCount"`
	TaskDefinition string `json:"taskDefinition"`
	LaunchType     string `json:"launchType"`
}

type ECSTask struct {
	TaskArn           string `json:"taskArn"`
	ClusterArn        string `json:"clusterArn"`
	TaskDefinitionArn string `json:"taskDefinitionArn"`
	LastStatus        string `json:"lastStatus"`
	DesiredStatus     string `json:"desiredStatus"`
	LaunchType        string `json:"launchType"`
	StartedAt         any    `json:"startedAt,omitempty"`
}

type ECSAPI struct {
	ctx    context.Context
	client *http.Client
	base   string
	region string
}

func localSignECS(r *http.Request, payloadHash, region string) {
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	scope := day + "/" + region + "/ecs/aws4_request"
	signed := "content-type;host;x-amz-content-sha256;x-amz-date;x-amz-target"
	cr := r.Method + "\n" + r.URL.EscapedPath() + "\n" + r.URL.RawQuery +
		"\ncontent-type:" + r.Header.Get("Content-Type") +
		"\nhost:" + r.URL.Host +
		"\nx-amz-content-sha256:" + payloadHash +
		"\nx-amz-date:" + now +
		"\nx-amz-target:" + r.Header.Get("X-Amz-Target") +
		"\n\n" + signed + "\n" + payloadHash
	key := []byte("AWS4test")
	for _, v := range []string{day, region, "ecs", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(v))
		key = h.Sum(nil)
	}
	r.Header.Set("X-Amz-Date", now)
	r.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
}

func (a ECSAPI) call(action string, in, out any) error {
	payload := []byte("{}")
	if in != nil {
		b, err := json.Marshal(in)
		if err != nil {
			return err
		}
		payload = b
	}
	req, err := http.NewRequestWithContext(a.ctx, "POST", a.base+"/", bytes.NewReader(payload))
	if err != nil {
		return errors.New("Invalid ECS request")
	}
	req.Header.Set("Content-Type", "application/x-amz-json-1.1")
	req.Header.Set("X-Amz-Target", "AmazonEC2ContainerServiceV20141113."+action)
	hash := fmt.Sprintf("%x", sha256.Sum256(payload))
	req.Header.Set("X-Amz-Content-Sha256", hash)
	localSignECS(req, hash, a.region)
	resp, err := a.client.Do(req)
	if err != nil {
		if a.ctx.Err() != nil {
			return errors.New("Cancelled")
		}
		return errors.New("Local ECS connection lost. Reconnect and retry.")
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(resp.Body, 16<<20))
	if resp.StatusCode/100 != 2 {
		var er struct {
			Type    string `json:"__type"`
			Message string `json:"message"`
		}
		_ = json.Unmarshal(b, &er)
		msg := er.Message
		if msg == "" {
			msg = strings.TrimSpace(string(b))
		}
		if msg == "" {
			msg = http.StatusText(resp.StatusCode)
		}
		return fmt.Errorf("ECS %s · %s", er.Type, msg)
	}
	if out != nil && len(bytes.TrimSpace(b)) > 0 {
		return json.Unmarshal(b, out)
	}
	return nil
}

func ecsCLI(base, region, op, name string) string {
	var args string
	switch op {
	case "clusters":
		args = "ecs list-clusters"
	case "describe-cluster":
		args = "ecs describe-clusters --clusters " + name
	case "taskdefs":
		args = "ecs list-task-definitions"
	default:
		args = "ecs list-clusters"
	}
	cmd := "aws --endpoint-url " + base + " --region " + region + " --no-cli-pager " + args
	if runtime.GOOS == "windows" {
		return "powershell.exe -NoProfile -Command '$env:AWS_ACCESS_KEY_ID=\"test\"; $env:AWS_SECRET_ACCESS_KEY=\"test\"; $env:AWS_SESSION_TOKEN=$null; $env:AWS_PROFILE=$null; $env:AWS_DEFAULT_PROFILE=$null; $env:AWS_CONFIG_FILE=\"NUL\"; $env:AWS_SHARED_CREDENTIALS_FILE=\"NUL\"; $env:NO_PROXY=\"127.0.0.1\"; $env:AWS_EC2_METADATA_DISABLED=\"true\"; " + cmd + "'"
	}
	return "(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy; AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 " + cmd + ")"
}

func (a ECSAPI) handle(q Request) (any, error) {
	switch q.Method {
	case "ecs:cli":
		return ecsCLI(a.base, a.region, q.Arg, q.Key), nil
	case "ecs:clusters":
		var list struct {
			ClusterArns []string `json:"clusterArns"`
		}
		if err := a.call("ListClusters", map[string]any{}, &list); err != nil {
			return nil, err
		}
		if len(list.ClusterArns) == 0 {
			return []ECSCluster{}, nil
		}
		var desc struct {
			Clusters []ECSCluster `json:"clusters"`
		}
		if err := a.call("DescribeClusters", map[string]any{"clusters": list.ClusterArns}, &desc); err != nil {
			return nil, err
		}
		if desc.Clusters == nil {
			desc.Clusters = []ECSCluster{}
		}
		return desc.Clusters, nil
	case "ecs:createCluster":
		name := strings.TrimSpace(q.Arg)
		if name == "" {
			return nil, errors.New("Cluster name is required.")
		}
		var out struct {
			Cluster ECSCluster `json:"cluster"`
		}
		if err := a.call("CreateCluster", map[string]any{"clusterName": name}, &out); err != nil {
			return nil, err
		}
		return out.Cluster, nil
	case "ecs:deleteCluster":
		name := strings.TrimSpace(q.Key)
		if name == "" || q.Confirm != name {
			return nil, errors.New("Type the exact cluster name to confirm deletion.")
		}
		return true, a.call("DeleteCluster", map[string]any{"cluster": name}, nil)
	case "ecs:clusterDetail":
		cluster := strings.TrimSpace(q.Key)
		if cluster == "" {
			return nil, errors.New("Cluster name is required.")
		}
		var sList struct {
			ServiceArns []string `json:"serviceArns"`
		}
		services := []ECSService{}
		if a.call("ListServices", map[string]any{"cluster": cluster}, &sList) == nil && len(sList.ServiceArns) > 0 {
			var sDesc struct {
				Services []ECSService `json:"services"`
			}
			if a.call("DescribeServices", map[string]any{"cluster": cluster, "services": sList.ServiceArns}, &sDesc) == nil {
				services = sDesc.Services
			}
		}
		var tList struct {
			TaskArns []string `json:"taskArns"`
		}
		tasks := []ECSTask{}
		if a.call("ListTasks", map[string]any{"cluster": cluster}, &tList) == nil && len(tList.TaskArns) > 0 {
			var tDesc struct {
				Tasks []ECSTask `json:"tasks"`
			}
			if a.call("DescribeTasks", map[string]any{"cluster": cluster, "tasks": tList.TaskArns}, &tDesc) == nil {
				tasks = tDesc.Tasks
			}
		}
		return map[string]any{"services": services, "tasks": tasks}, nil
	case "ecs:taskDefs":
		var list struct {
			Arns []string `json:"taskDefinitionArns"`
		}
		if err := a.call("ListTaskDefinitions", map[string]any{}, &list); err != nil {
			return nil, err
		}
		out := make([]ECSTaskDef, 0, len(list.Arns))
		for _, arn := range list.Arns {
			var d struct {
				TD ECSTaskDef `json:"taskDefinition"`
			}
			if a.call("DescribeTaskDefinition", map[string]any{"taskDefinition": arn}, &d) == nil {
				out = append(out, d.TD)
			}
		}
		return out, nil
	case "ecs:registerTaskDef":
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid task definition payload.")
		}
		var out struct {
			TD ECSTaskDef `json:"taskDefinition"`
		}
		if err := a.call("RegisterTaskDefinition", body, &out); err != nil {
			return nil, err
		}
		return out.TD, nil
	case "ecs:deregisterTaskDef":
		return true, a.call("DeregisterTaskDefinition", map[string]any{"taskDefinition": q.Key}, nil)
	case "ecs:createService":
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid service payload.")
		}
		var out struct {
			Service ECSService `json:"service"`
		}
		if err := a.call("CreateService", body, &out); err != nil {
			return nil, err
		}
		return out.Service, nil
	case "ecs:updateService":
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid service update payload.")
		}
		return true, a.call("UpdateService", body, nil)
	case "ecs:deleteService":
		var body struct {
			Cluster string `json:"cluster"`
			Service string `json:"service"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid delete service request.")
		}
		return true, a.call("DeleteService", map[string]any{"cluster": body.Cluster, "service": body.Service, "force": true}, nil)
	case "ecs:runTask":
		var body map[string]any
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid run task payload.")
		}
		var out struct {
			Tasks []ECSTask `json:"tasks"`
		}
		if err := a.call("RunTask", body, &out); err != nil {
			return nil, err
		}
		return out.Tasks, nil
	case "ecs:stopTask":
		var body struct {
			Cluster string `json:"cluster"`
			Task    string `json:"task"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &body); err != nil {
			return nil, errors.New("Invalid stop task request.")
		}
		return true, a.call("StopTask", map[string]any{"cluster": body.Cluster, "task": body.Task}, nil)
	}
	return nil, errors.New("Unsupported ECS action")
}
