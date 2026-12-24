package setup

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"encoding/xml"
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
	"sort"
	"strconv"
	"strings"
	"time"
	"vertex.local/oncloud/internal/system"
)

const ec2Version = "2016-11-15"

var validInstanceID = regexp.MustCompile(`^i-[a-f0-9]{8,20}$`)
var validResourceID = regexp.MustCompile(`^[a-z0-9-]+$`)

type EC2Mode struct {
	Mode                  string `json:"mode"` // "practice" | "docker" | "setup_required"
	Label                 string `json:"label"`
	Detail                string `json:"detail"`
	DockerSocketMounted   bool   `json:"dockerSocketMounted"`
	ResourceLimitsEnabled bool   `json:"resourceLimitsEnabled"`
	PublishSGPorts        bool   `json:"publishSGPorts"`
	LoopbackBind          bool   `json:"loopbackBind"`
	External              bool   `json:"external"`
	CanExecute            bool   `json:"canExecute"`
	Blocker               string `json:"blocker,omitempty"`
}

type EC2Tag struct {
	Key   string `xml:"key" json:"key"`
	Value string `xml:"value" json:"value"`
}

type EC2GroupRef struct {
	GroupID   string `xml:"groupId" json:"groupId"`
	GroupName string `xml:"groupName" json:"groupName"`
}

type EC2BlockDevice struct {
	DeviceName          string `json:"deviceName"`
	VolumeID            string `json:"volumeId"`
	Status              string `json:"status"`
	DeleteOnTermination bool   `json:"deleteOnTermination"`
	VolumeSize          int    `json:"volumeSize,omitempty"`
	VolumeType          string `json:"volumeType,omitempty"`
}

type EC2Instance struct {
	InstanceID         string           `json:"instanceId"`
	Name               string           `json:"name"`
	State              string           `json:"state"`
	StateCode          int              `json:"stateCode"`
	StateReason        string           `json:"stateReason,omitempty"`
	InstanceType       string           `json:"instanceType"`
	ImageID            string           `json:"imageId"`
	Architecture       string           `json:"architecture"`
	AvailabilityZone   string           `json:"availabilityZone"`
	VpcID              string           `json:"vpcId"`
	SubnetID           string           `json:"subnetId"`
	PrivateIP          string           `json:"privateIp"`
	PublicIP           string           `json:"publicIp"`
	PrivateDNS         string           `json:"privateDns"`
	PublicDNS          string           `json:"publicDns"`
	KeyName            string           `json:"keyName"`
	LaunchTime         string           `json:"launchTime"`
	RootDeviceName     string           `json:"rootDeviceName"`
	RootDeviceType     string           `json:"rootDeviceType"`
	Platform           string           `json:"platform,omitempty"`
	SecurityGroups     []EC2GroupRef    `json:"securityGroups"`
	BlockDevices       []EC2BlockDevice `json:"blockDevices"`
	Tags               []EC2Tag         `json:"tags"`
	SystemStatus       string           `json:"systemStatus"`
	InstanceStatus     string           `json:"instanceStatus"`
	TerminationProtect *bool            `json:"terminationProtected,omitempty"`
}

type EC2Image struct {
	ImageID          string `json:"imageId"`
	Name             string `json:"name"`
	Description      string `json:"description"`
	Architecture     string `json:"architecture"`
	OwnerAlias       string `json:"ownerAlias"`
	State            string `json:"state"`
	RootDeviceName   string `json:"rootDeviceName"`
	RootDeviceType   string `json:"rootDeviceType"`
	VolumeSize       int    `json:"volumeSize"`
	VolumeType       string `json:"volumeType"`
	Virtualization   string `json:"virtualization"`
	PlatformDetails  string `json:"platformDetails"`
	ExecutableReason string `json:"executableReason,omitempty"`
	Executable       bool   `json:"executable"`
}

type EC2InstanceType struct {
	InstanceType  string   `json:"instanceType"`
	VCpus         int      `json:"vCpus"`
	MemoryMiB     int      `json:"memoryMiB"`
	Architectures []string `json:"architectures"`
	CurrentGen    bool     `json:"currentGeneration"`
	Burstable     bool     `json:"burstable"`
	Fits          bool     `json:"fits"`
	DisabledWhy   string   `json:"disabledWhy,omitempty"`
}

type EC2Vpc struct {
	VpcID     string   `json:"vpcId"`
	CidrBlock string   `json:"cidrBlock"`
	State     string   `json:"state"`
	IsDefault bool     `json:"isDefault"`
	Tags      []EC2Tag `json:"tags"`
}

type EC2Subnet struct {
	SubnetID         string `json:"subnetId"`
	VpcID            string `json:"vpcId"`
	CidrBlock        string `json:"cidrBlock"`
	AvailabilityZone string `json:"availabilityZone"`
	AvailableIPs     int    `json:"availableIps"`
	DefaultForAZ     bool   `json:"defaultForAz"`
	State            string `json:"state"`
}

type EC2SecurityGroup struct {
	GroupID     string `json:"groupId"`
	GroupName   string `json:"groupName"`
	Description string `json:"description"`
	VpcID       string `json:"vpcId"`
}

type EC2KeyPair struct {
	KeyName        string `json:"keyName"`
	KeyFingerprint string `json:"keyFingerprint"`
	KeyPairID      string `json:"keyPairId"`
	KeyType        string `json:"keyType"`
}

type EC2Volume struct {
	VolumeID         string `json:"volumeId"`
	Size             int    `json:"size"`
	VolumeType       string `json:"volumeType"`
	State            string `json:"state"`
	AvailabilityZone string `json:"availabilityZone"`
	InstanceID       string `json:"instanceId"`
	Device           string `json:"device"`
}

type EC2Zone struct {
	ZoneName string `json:"zoneName" xml:"zoneName"`
	ZoneID   string `json:"zoneId" xml:"zoneId"`
	State    string `json:"state" xml:"zoneState"`
}

type EC2Catalog struct {
	Region         string             `json:"region"`
	Mode           EC2Mode            `json:"mode"`
	Capacity       CapacityDecision   `json:"capacity"`
	HostArch       string             `json:"hostArch"`
	CPUs           int                `json:"cpus"`
	DiskFreeBytes  uint64             `json:"diskFreeBytes"`
	Images         []EC2Image         `json:"images"`
	InstanceTypes  []EC2InstanceType  `json:"instanceTypes"`
	Zones          []EC2Zone          `json:"zones"`
	Vpcs           []EC2Vpc           `json:"vpcs"`
	Subnets        []EC2Subnet        `json:"subnets"`
	SecurityGroups []EC2SecurityGroup `json:"securityGroups"`
	KeyPairs       []EC2KeyPair       `json:"keyPairs"`
	Volumes        []EC2Volume        `json:"volumes"`
	Warnings       []string           `json:"warnings,omitempty"`
}

type EC2Dashboard struct {
	Region        string           `json:"region"`
	Mode          EC2Mode          `json:"mode"`
	Capacity      CapacityDecision `json:"capacity"`
	Total         int              `json:"total"`
	Running       int              `json:"running"`
	Stopped       int              `json:"stopped"`
	Pending       int              `json:"pending"`
	Terminated    int              `json:"terminated"`
	KeyPairs      int              `json:"keyPairs"`
	SecurityGrps  int              `json:"securityGroups"`
	Volumes       int              `json:"volumes"`
	Subnets       int              `json:"subnets"`
	Vpcs          int              `json:"vpcs"`
	Unavailable   []string         `json:"unavailable,omitempty"`
	LastCheckedAt string           `json:"lastCheckedAt"`
}

type EC2LaunchSpec struct {
	Name               string   `json:"name"`
	Tags               []EC2Tag `json:"tags"`
	ImageID            string   `json:"imageId"`
	InstanceType       string   `json:"instanceType"`
	Count              int      `json:"count"`
	KeyName            string   `json:"keyName"`
	WithoutKey         bool     `json:"withoutKey"`
	VpcID              string   `json:"vpcId"`
	SubnetID           string   `json:"subnetId"`
	SecurityGroupIDs   []string `json:"securityGroupIds"`
	AssociatePublicIP  bool     `json:"associatePublicIp"`
	VolumeSizeGiB      int      `json:"volumeSizeGiB"`
	VolumeType         string   `json:"volumeType"`
	DeleteOnTerminate  bool     `json:"deleteOnTerminate"`
	RootDeviceName     string   `json:"rootDeviceName"`
	UserData           string   `json:"userData"`
	TerminationProtect bool     `json:"terminationProtect"`
	MetadataTokens     string   `json:"metadataTokens"`   // "optional" | "required"
	MetadataEndpoint   string   `json:"metadataEndpoint"` // "enabled" | "disabled"
	ClientToken        string   `json:"clientToken"`
}

type EC2LaunchResult struct {
	ClientToken string        `json:"clientToken"`
	Instances   []EC2Instance `json:"instances"`
	Warnings    []string      `json:"warnings,omitempty"`
}

type ec2Recovery struct {
	ClientToken  string   `json:"clientToken"`
	Region       string   `json:"region"`
	ImageID      string   `json:"imageId"`
	InstanceType string   `json:"instanceType"`
	Count        int      `json:"count"`
	Status       string   `json:"status"`
	InstanceIDs  []string `json:"instanceIds,omitempty"`
	CreatedAt    string   `json:"createdAt"`
}

type ec2API struct {
	ctx    context.Context
	client *http.Client
	base   string
	region string
}

func localSignEC2(r *http.Request, payloadHash, region string) {
	now := time.Now().UTC().Format("20060102T150405Z")
	day := now[:8]
	scope := day + "/" + region + "/ec2/aws4_request"
	signed := "content-type;host;x-amz-content-sha256;x-amz-date"
	cr := r.Method + "\n" + r.URL.EscapedPath() + "\n" + r.URL.RawQuery +
		"\ncontent-type:" + r.Header.Get("Content-Type") +
		"\nhost:" + r.URL.Host +
		"\nx-amz-content-sha256:" + payloadHash +
		"\nx-amz-date:" + now + "\n\n" + signed + "\n" + payloadHash
	key := []byte("AWS4test")
	for _, v := range []string{day, region, "ec2", "aws4_request", "AWS4-HMAC-SHA256\n" + now + "\n" + scope + "\n" + fmt.Sprintf("%x", sha256.Sum256([]byte(cr)))} {
		h := hmac.New(sha256.New, key)
		h.Write([]byte(v))
		key = h.Sum(nil)
	}
	r.Header.Set("X-Amz-Date", now)
	r.Header.Set("Authorization", fmt.Sprintf("AWS4-HMAC-SHA256 Credential=test/%s, SignedHeaders=%s, Signature=%x", scope, signed, key))
}

func (a ec2API) do(action string, params url.Values, out any) error {
	if params == nil {
		params = url.Values{}
	}
	params.Set("Action", action)
	params.Set("Version", ec2Version)
	body := params.Encode()
	req, err := http.NewRequestWithContext(a.ctx, "POST", a.base+"/", strings.NewReader(body))
	if err != nil {
		return errors.New("Invalid EC2 request")
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	hash := fmt.Sprintf("%x", sha256.Sum256([]byte(body)))
	req.Header.Set("X-Amz-Content-Sha256", hash)
	localSignEC2(req, hash, a.region)
	resp, err := a.client.Do(req)
	if err != nil {
		if a.ctx.Err() != nil {
			return errors.New("Cancelled")
		}
		return errors.New("Local EC2 connection lost. Reconnect and retry.")
	}
	defer resp.Body.Close()
	if resp.StatusCode/100 != 2 {
		var er struct {
			Errors []struct {
				Code    string `xml:"Code"`
				Message string `xml:"Message"`
			} `xml:"Errors>Error"`
		}
		_ = xml.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&er)
		if len(er.Errors) > 0 {
			if resp.StatusCode == 403 {
				return fmt.Errorf("Access denied (%s). Check local EC2 settings.", er.Errors[0].Code)
			}
			return fmt.Errorf("EC2 %s · %s", er.Errors[0].Code, er.Errors[0].Message)
		}
		return fmt.Errorf("EC2 HTTP %d", resp.StatusCode)
	}
	if out == nil {
		return nil
	}
	return xml.NewDecoder(io.LimitReader(resp.Body, 32<<20)).Decode(out)
}

func tagValue(tags []EC2Tag, key string) string {
	for _, t := range tags {
		if t.Key == key {
			return t.Value
		}
	}
	return ""
}

func (a ec2API) describeInstances(ids []string) ([]EC2Instance, error) {
	p := url.Values{}
	for i, id := range ids {
		p.Set(fmt.Sprintf("InstanceId.%d", i+1), id)
	}
	var res struct {
		Reservations []struct {
			Items []struct {
				InstanceID       string `xml:"instanceId"`
				ImageID          string `xml:"imageId"`
				InstanceType     string `xml:"instanceType"`
				Architecture     string `xml:"architecture"`
				KeyName          string `xml:"keyName"`
				LaunchTime       string `xml:"launchTime"`
				PrivateIP        string `xml:"privateIpAddress"`
				PublicIP         string `xml:"ipAddress"`
				PrivateDNS       string `xml:"privateDnsName"`
				PublicDNS        string `xml:"dnsName"`
				VpcID            string `xml:"vpcId"`
				SubnetID         string `xml:"subnetId"`
				RootDeviceName   string `xml:"rootDeviceName"`
				RootDeviceType   string `xml:"rootDeviceType"`
				Platform         string `xml:"platform"`
				AvailabilityZone string `xml:"placement>availabilityZone"`
				State            struct {
					Code int    `xml:"code"`
					Name string `xml:"name"`
				} `xml:"instanceState"`
				StateReason    string        `xml:"stateReason>message"`
				SecurityGroups []EC2GroupRef `xml:"groupSet>item"`
				Tags           []EC2Tag      `xml:"tagSet>item"`
				BlockDevices   []struct {
					DeviceName string `xml:"deviceName"`
					Ebs        struct {
						VolumeID            string `xml:"volumeId"`
						Status              string `xml:"status"`
						DeleteOnTermination bool   `xml:"deleteOnTermination"`
					} `xml:"ebs"`
				} `xml:"blockDeviceMapping>item"`
			} `xml:"instancesSet>item"`
		} `xml:"reservationSet>item"`
	}
	if err := a.do("DescribeInstances", p, &res); err != nil {
		return nil, err
	}
	statuses := map[string][2]string{}
	if st, err := a.describeInstanceStatus(ids); err == nil {
		for _, s := range st {
			statuses[s.InstanceID] = [2]string{s.SystemStatus, s.InstanceStatus}
		}
	}
	out := []EC2Instance{}
	for _, r := range res.Reservations {
		for _, it := range r.Items {
			bdm := make([]EC2BlockDevice, 0, len(it.BlockDevices))
			for _, b := range it.BlockDevices {
				bdm = append(bdm, EC2BlockDevice{
					DeviceName:          b.DeviceName,
					VolumeID:            b.Ebs.VolumeID,
					Status:              b.Ebs.Status,
					DeleteOnTermination: b.Ebs.DeleteOnTermination,
				})
			}
			sysSt, instSt := "Not checked", "Not checked"
			if pair, ok := statuses[it.InstanceID]; ok {
				if pair[0] != "" {
					sysSt = pair[0]
				}
				if pair[1] != "" {
					instSt = pair[1]
				}
			}
			sgs := it.SecurityGroups
			if sgs == nil {
				sgs = []EC2GroupRef{}
			}
			tags := it.Tags
			if tags == nil {
				tags = []EC2Tag{}
			}
			out = append(out, EC2Instance{
				InstanceID:       it.InstanceID,
				Name:             tagValue(tags, "Name"),
				State:            it.State.Name,
				StateCode:        it.State.Code,
				StateReason:      it.StateReason,
				InstanceType:     it.InstanceType,
				ImageID:          it.ImageID,
				Architecture:     it.Architecture,
				AvailabilityZone: it.AvailabilityZone,
				VpcID:            it.VpcID,
				SubnetID:         it.SubnetID,
				PrivateIP:        it.PrivateIP,
				PublicIP:         it.PublicIP,
				PrivateDNS:       it.PrivateDNS,
				PublicDNS:        it.PublicDNS,
				KeyName:          it.KeyName,
				LaunchTime:       it.LaunchTime,
				RootDeviceName:   it.RootDeviceName,
				RootDeviceType:   it.RootDeviceType,
				Platform:         it.Platform,
				SecurityGroups:   sgs,
				BlockDevices:     bdm,
				Tags:             tags,
				SystemStatus:     sysSt,
				InstanceStatus:   instSt,
			})
		}
	}
	return out, nil
}

type ec2StatusRow struct {
	InstanceID     string
	SystemStatus   string
	InstanceStatus string
}

func (a ec2API) describeInstanceStatus(ids []string) ([]ec2StatusRow, error) {
	p := url.Values{"IncludeAllInstances": {"true"}}
	for i, id := range ids {
		p.Set(fmt.Sprintf("InstanceId.%d", i+1), id)
	}
	var res struct {
		Items []struct {
			InstanceID     string `xml:"instanceId"`
			SystemStatus   string `xml:"systemStatus>status"`
			InstanceStatus string `xml:"instanceStatus>status"`
		} `xml:"instanceStatusSet>item"`
	}
	if err := a.do("DescribeInstanceStatus", p, &res); err != nil {
		return nil, err
	}
	out := make([]ec2StatusRow, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, ec2StatusRow{it.InstanceID, it.SystemStatus, it.InstanceStatus})
	}
	return out, nil
}

func (a ec2API) describeTerminationProtection(id string) (*bool, error) {
	p := url.Values{"InstanceId": {id}, "Attribute": {"disableApiTermination"}}
	var res struct {
		DisableApiTermination struct {
			Value string `xml:"value"`
		} `xml:"disableApiTermination"`
	}
	if err := a.do("DescribeInstanceAttribute", p, &res); err != nil {
		return nil, err
	}
	if res.DisableApiTermination.Value == "" {
		return nil, errors.New("termination protection state unavailable")
	}
	v := strings.EqualFold(res.DisableApiTermination.Value, "true")
	return &v, nil
}

func (a ec2API) describeImages() ([]EC2Image, error) {
	var res struct {
		Items []struct {
			ImageID        string `xml:"imageId"`
			Name           string `xml:"name"`
			Description    string `xml:"description"`
			Architecture   string `xml:"architecture"`
			OwnerAlias     string `xml:"imageOwnerAlias"`
			State          string `xml:"imageState"`
			RootDeviceName string `xml:"rootDeviceName"`
			RootDeviceType string `xml:"rootDeviceType"`
			Virtualization string `xml:"virtualizationType"`
			PlatformDetail string `xml:"platformDetails"`
			BlockDevices   []struct {
				VolumeSize int    `xml:"ebs>volumeSize"`
				VolumeType string `xml:"ebs>volumeType"`
			} `xml:"blockDeviceMapping>item"`
		} `xml:"imagesSet>item"`
	}
	if err := a.do("DescribeImages", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2Image, 0, len(res.Items))
	for _, it := range res.Items {
		volSize, volType := 8, "gp2"
		if len(it.BlockDevices) > 0 {
			if it.BlockDevices[0].VolumeSize > 0 {
				volSize = it.BlockDevices[0].VolumeSize
			}
			if it.BlockDevices[0].VolumeType != "" {
				volType = it.BlockDevices[0].VolumeType
			}
		}
		out = append(out, EC2Image{
			ImageID:         it.ImageID,
			Name:            it.Name,
			Description:     it.Description,
			Architecture:    it.Architecture,
			OwnerAlias:      it.OwnerAlias,
			State:           it.State,
			RootDeviceName:  it.RootDeviceName,
			RootDeviceType:  it.RootDeviceType,
			VolumeSize:      volSize,
			VolumeType:      volType,
			Virtualization:  it.Virtualization,
			PlatformDetails: it.PlatformDetail,
		})
	}
	return out, nil
}

func (a ec2API) describeInstanceTypes() ([]EC2InstanceType, error) {
	var res struct {
		Items []struct {
			InstanceType  string   `xml:"instanceType"`
			CurrentGen    bool     `xml:"currentGeneration"`
			Burstable     bool     `xml:"burstablePerformanceSupported"`
			VCpus         int      `xml:"vCpuInfo>defaultVCpus"`
			MemoryMiB     int      `xml:"memoryInfo>sizeInMiB"`
			Architectures []string `xml:"processorInfo>supportedArchitectures>item"`
		} `xml:"instanceTypeSet>item"`
	}
	if err := a.do("DescribeInstanceTypes", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2InstanceType, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, EC2InstanceType{
			InstanceType:  it.InstanceType,
			VCpus:         it.VCpus,
			MemoryMiB:     it.MemoryMiB,
			Architectures: it.Architectures,
			CurrentGen:    it.CurrentGen,
			Burstable:     it.Burstable,
			Fits:          true,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].MemoryMiB != out[j].MemoryMiB {
			return out[i].MemoryMiB < out[j].MemoryMiB
		}
		return out[i].InstanceType < out[j].InstanceType
	})
	return out, nil
}

func (a ec2API) describeZones() ([]EC2Zone, error) {
	var res struct {
		Items []EC2Zone `xml:"availabilityZoneInfo>item"`
	}
	if err := a.do("DescribeAvailabilityZones", nil, &res); err != nil {
		return nil, err
	}
	if res.Items == nil {
		return []EC2Zone{}, nil
	}
	return res.Items, nil
}

func (a ec2API) describeVpcs() ([]EC2Vpc, error) {
	var res struct {
		Items []struct {
			VpcID     string   `xml:"vpcId"`
			CidrBlock string   `xml:"cidrBlock"`
			State     string   `xml:"state"`
			IsDefault bool     `xml:"isDefault"`
			Tags      []EC2Tag `xml:"tagSet>item"`
		} `xml:"vpcSet>item"`
	}
	if err := a.do("DescribeVpcs", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2Vpc, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, EC2Vpc{it.VpcID, it.CidrBlock, it.State, it.IsDefault, it.Tags})
	}
	return out, nil
}

func (a ec2API) describeSubnets() ([]EC2Subnet, error) {
	var res struct {
		Items []struct {
			SubnetID         string `xml:"subnetId"`
			VpcID            string `xml:"vpcId"`
			CidrBlock        string `xml:"cidrBlock"`
			AvailabilityZone string `xml:"availabilityZone"`
			AvailableIPs     int    `xml:"availableIpAddressCount"`
			DefaultForAZ     bool   `xml:"defaultForAz"`
			State            string `xml:"state"`
		} `xml:"subnetSet>item"`
	}
	if err := a.do("DescribeSubnets", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2Subnet, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, EC2Subnet{it.SubnetID, it.VpcID, it.CidrBlock, it.AvailabilityZone, it.AvailableIPs, it.DefaultForAZ, it.State})
	}
	return out, nil
}

func (a ec2API) describeSecurityGroups() ([]EC2SecurityGroup, error) {
	var res struct {
		Items []struct {
			GroupID     string `xml:"groupId"`
			GroupName   string `xml:"groupName"`
			Description string `xml:"groupDescription"`
			VpcID       string `xml:"vpcId"`
		} `xml:"securityGroupInfo>item"`
	}
	if err := a.do("DescribeSecurityGroups", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2SecurityGroup, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, EC2SecurityGroup{it.GroupID, it.GroupName, it.Description, it.VpcID})
	}
	return out, nil
}

func (a ec2API) describeKeyPairs() ([]EC2KeyPair, error) {
	var res struct {
		Items []struct {
			KeyName        string `xml:"keyName"`
			KeyFingerprint string `xml:"keyFingerprint"`
			KeyPairID      string `xml:"keyPairId"`
			KeyType        string `xml:"keyType"`
		} `xml:"keySet>item"`
	}
	if err := a.do("DescribeKeyPairs", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2KeyPair, 0, len(res.Items))
	for _, it := range res.Items {
		out = append(out, EC2KeyPair{it.KeyName, it.KeyFingerprint, it.KeyPairID, it.KeyType})
	}
	return out, nil
}

func (a ec2API) describeVolumes() ([]EC2Volume, error) {
	var res struct {
		Items []struct {
			VolumeID         string `xml:"volumeId"`
			Size             int    `xml:"size"`
			VolumeType       string `xml:"volumeType"`
			State            string `xml:"status"`
			AvailabilityZone string `xml:"availabilityZone"`
			Attachments      []struct {
				InstanceID string `xml:"instanceId"`
				Device     string `xml:"device"`
			} `xml:"attachmentSet>item"`
		} `xml:"volumeSet>item"`
	}
	if err := a.do("DescribeVolumes", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2Volume, 0, len(res.Items))
	for _, it := range res.Items {
		instID, dev := "", ""
		if len(it.Attachments) > 0 {
			instID, dev = it.Attachments[0].InstanceID, it.Attachments[0].Device
		}
		out = append(out, EC2Volume{it.VolumeID, it.Size, it.VolumeType, it.State, it.AvailabilityZone, instID, dev})
	}
	return out, nil
}

func (a ec2API) createKeyPair(name string) (EC2KeyPair, string, error) {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 255 {
		return EC2KeyPair{}, "", errors.New("Enter a valid key pair name (1-255 characters).")
	}
	var res struct {
		KeyName        string `xml:"keyName"`
		KeyFingerprint string `xml:"keyFingerprint"`
		KeyPairID      string `xml:"keyPairId"`
		KeyMaterial    string `xml:"keyMaterial"`
	}
	if err := a.do("CreateKeyPair", url.Values{"KeyName": {name}}, &res); err != nil {
		return EC2KeyPair{}, "", err
	}
	return EC2KeyPair{KeyName: res.KeyName, KeyFingerprint: res.KeyFingerprint, KeyPairID: res.KeyPairID}, res.KeyMaterial, nil
}

func (a ec2API) createTags(resourceID string, tags []EC2Tag) error {
	if !validResourceID.MatchString(resourceID) {
		return errors.New("Invalid EC2 resource ID")
	}
	p := url.Values{"ResourceId.1": {resourceID}}
	for i, t := range tags {
		if strings.TrimSpace(t.Key) == "" || len(t.Key) > 128 || len(t.Value) > 256 {
			return errors.New("Invalid tag key or value")
		}
		p.Set(fmt.Sprintf("Tag.%d.Key", i+1), t.Key)
		p.Set(fmt.Sprintf("Tag.%d.Value", i+1), t.Value)
	}
	return a.do("CreateTags", p, nil)
}

func (a ec2API) deleteTags(resourceID string, keys []string) error {
	if !validResourceID.MatchString(resourceID) {
		return errors.New("Invalid EC2 resource ID")
	}
	p := url.Values{"ResourceId.1": {resourceID}}
	for i, k := range keys {
		p.Set(fmt.Sprintf("Tag.%d.Key", i+1), k)
	}
	return a.do("DeleteTags", p, nil)
}

func (a ec2API) runInstances(spec EC2LaunchSpec) ([]string, error) {
	if spec.Count < 1 || spec.Count > 10 {
		return nil, errors.New("Launch count must be between 1 and 10.")
	}
	if spec.ImageID == "" || !validResourceID.MatchString(spec.ImageID) {
		return nil, errors.New("Select a valid AMI ID.")
	}
	if spec.InstanceType == "" {
		return nil, errors.New("Select a valid instance type.")
	}
	if !spec.WithoutKey && spec.KeyName == "" {
		return nil, errors.New("Select a key pair or choose to proceed without one.")
	}
	seenTags := map[string]bool{}
	tags := make([]EC2Tag, 0, len(spec.Tags)+1)
	if name := strings.TrimSpace(spec.Name); name != "" {
		tags = append(tags, EC2Tag{Key: "Name", Value: name})
		seenTags["Name"] = true
	}
	for _, t := range spec.Tags {
		k := strings.TrimSpace(t.Key)
		if k == "" {
			return nil, errors.New("Tag keys cannot be empty.")
		}
		if seenTags[k] {
			return nil, fmt.Errorf("Duplicate tag key: %s", k)
		}
		seenTags[k] = true
		tags = append(tags, EC2Tag{Key: k, Value: t.Value})
	}
	p := url.Values{
		"ImageId":      {spec.ImageID},
		"InstanceType": {spec.InstanceType},
		"MinCount":     {strconv.Itoa(spec.Count)},
		"MaxCount":     {strconv.Itoa(spec.Count)},
	}
	if spec.ClientToken != "" {
		p.Set("ClientToken", spec.ClientToken)
	}
	if spec.KeyName != "" && !spec.WithoutKey {
		p.Set("KeyName", spec.KeyName)
	}
	if spec.SubnetID != "" {
		p.Set("SubnetId", spec.SubnetID)
	}
	for i, sg := range spec.SecurityGroupIDs {
		if sg != "" {
			p.Set(fmt.Sprintf("SecurityGroupId.%d", i+1), sg)
		}
	}
	if spec.AssociatePublicIP {
		p.Set("NetworkInterface.1.DeviceIndex", "0")
		p.Set("NetworkInterface.1.AssociatePublicIpAddress", "true")
		if spec.SubnetID != "" {
			p.Set("NetworkInterface.1.SubnetId", spec.SubnetID)
			p.Del("SubnetId")
		}
		for i, sg := range spec.SecurityGroupIDs {
			p.Set(fmt.Sprintf("NetworkInterface.1.SecurityGroupId.%d", i+1), sg)
			p.Del(fmt.Sprintf("SecurityGroupId.%d", i+1))
		}
	}
	if spec.RootDeviceName != "" && spec.VolumeSizeGiB > 0 {
		p.Set("BlockDeviceMapping.1.DeviceName", spec.RootDeviceName)
		p.Set("BlockDeviceMapping.1.Ebs.VolumeSize", strconv.Itoa(spec.VolumeSizeGiB))
		if spec.VolumeType != "" {
			p.Set("BlockDeviceMapping.1.Ebs.VolumeType", spec.VolumeType)
		}
		p.Set("BlockDeviceMapping.1.Ebs.DeleteOnTermination", strconv.FormatBool(spec.DeleteOnTerminate))
	}
	if spec.UserData != "" {
		// Encode plain-text user data once at the SDK boundary.
		p.Set("UserData", base64.StdEncoding.EncodeToString([]byte(spec.UserData)))
	}
	if spec.TerminationProtect {
		p.Set("DisableApiTermination.Value", "true")
	}
	if spec.MetadataTokens == "required" || spec.MetadataTokens == "optional" {
		p.Set("MetadataOptions.HttpTokens", spec.MetadataTokens)
	}
	if spec.MetadataEndpoint == "enabled" || spec.MetadataEndpoint == "disabled" {
		p.Set("MetadataOptions.HttpEndpoint", spec.MetadataEndpoint)
	}
	if len(tags) > 0 {
		p.Set("TagSpecification.1.ResourceType", "instance")
		for i, t := range tags {
			p.Set(fmt.Sprintf("TagSpecification.1.Tag.%d.Key", i+1), t.Key)
			p.Set(fmt.Sprintf("TagSpecification.1.Tag.%d.Value", i+1), t.Value)
		}
	}
	var res struct {
		Items []struct {
			InstanceID string `xml:"instanceId"`
		} `xml:"instancesSet>item"`
	}
	if err := a.do("RunInstances", p, &res); err != nil {
		return nil, err
	}
	ids := make([]string, 0, len(res.Items))
	for _, it := range res.Items {
		if it.InstanceID != "" {
			ids = append(ids, it.InstanceID)
		}
	}
	return ids, nil
}

func (a ec2API) lifecycle(action string, ids []string) error {
	if len(ids) == 0 {
		return errors.New("Select at least one instance.")
	}
	p := url.Values{}
	for i, id := range ids {
		if !validInstanceID.MatchString(id) {
			return fmt.Errorf("Invalid instance ID: %s", id)
		}
		p.Set(fmt.Sprintf("InstanceId.%d", i+1), id)
	}
	if action == "TerminateInstances" {
		for _, id := range ids {
			protected, err := a.describeTerminationProtection(id)
			if err != nil {
				return fmt.Errorf("Cannot verify termination protection on %s (%w). Termination aborted safely.", id, err)
			}
			if protected != nil && *protected {
				return fmt.Errorf("Termination protection is enabled on %s. Disable it before terminating.", id)
			}
		}
	}
	return a.do(action, p, nil)
}

func ec2ModeFromEnv(external bool, envList []string, hasDockerSock bool) EC2Mode {
	if external {
		return EC2Mode{
			Mode:     "setup_required",
			Label:    "Setup required",
			Detail:   "External Floci stack execution mode cannot be verified automatically. Verify capabilities before running guest containers.",
			External: true,
			Blocker:  "External stack execution mode is unknown.",
		}
	}
	envMap := map[string]string{}
	for _, kv := range envList {
		k, v, ok := strings.Cut(kv, "=")
		if ok {
			envMap[k] = v
		}
	}
	mock := strings.EqualFold(envMap["FLOCI_SERVICES_EC2_MOCK"], "true")
	limits := strings.EqualFold(envMap["FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS"], "true")
	loopback := envMap["FLOCI_DOCKER_PUBLISHED_PORT_BIND_ADDRESS"] == "127.0.0.1"
	pubSG := strings.EqualFold(envMap["FLOCI_SERVICES_EC2_PUBLISH_SECURITY_GROUP_PORTS"], "true")

	if hasDockerSock && !mock {
		if !limits {
			return EC2Mode{
				Mode:                "setup_required",
				Label:               "Setup required",
				Detail:              "Docker-backed EC2 requires FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS=true before launching guests.",
				DockerSocketMounted: true,
				LoopbackBind:        loopback,
				PublishSGPorts:      pubSG,
				Blocker:             "Missing FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS=true.",
			}
		}
		if !loopback || pubSG {
			return EC2Mode{
				Mode:                  "setup_required",
				Label:                 "Setup required",
				Detail:                "Live compute requires loopback published port binding (127.0.0.1) and disabled automatic security-group port publishing.",
				DockerSocketMounted:   true,
				ResourceLimitsEnabled: true,
				LoopbackBind:          loopback,
				PublishSGPorts:        pubSG,
				Blocker:               "Unsafe port publishing settings detected.",
			}
		}
		return EC2Mode{
			Mode:                  "docker",
			Label:                 "Local compute · Docker",
			Detail:                "Launches isolated local Linux containers (distinct from AWS VMs) with memory/CPU limits and loopback-only binding.",
			DockerSocketMounted:   true,
			ResourceLimitsEnabled: true,
			LoopbackBind:          true,
			PublishSGPorts:        false,
			CanExecute:            true,
		}
	}
	return EC2Mode{
		Mode:                  "practice",
		Label:                 "Practice · simulated",
		Detail:                "Uses Floci simulated EC2 lifecycle APIs without host Docker socket access. CPU, RAM, SSH and user data do not execute.",
		DockerSocketMounted:   false,
		ResourceLimitsEnabled: limits,
		LoopbackBind:          loopback,
		PublishSGPorts:        pubSG,
		CanExecute:            false,
	}
}

func (c *Coordinator) detectEC2Mode(ctx context.Context, st state) EC2Mode {
	if st.External {
		return ec2ModeFromEnv(true, nil, false)
	}
	host, err := socket(st.Profile)
	if err != nil {
		return EC2Mode{
			Mode:    "practice",
			Label:   "Practice · simulated",
			Detail:  "Uses Floci simulated EC2 lifecycle APIs. Docker socket is not inspected or mounted into Floci.",
			Blocker: err.Error(),
		}
	}
	d := c.provider.engine(host)
	pctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	if d.probe(pctx) != nil {
		return ec2ModeFromEnv(false, nil, false)
	}
	var raw struct {
		Config struct {
			Env []string
		}
		Mounts []struct {
			Type, Source, Destination string
		}
	}
	if d.call(pctx, "GET", "/containers/"+name(st.ID)+"/json", nil, &raw) != nil {
		return ec2ModeFromEnv(false, nil, false)
	}
	hasSock := false
	for _, m := range raw.Mounts {
		if strings.Contains(m.Destination, "docker.sock") || strings.Contains(m.Source, "docker.sock") {
			hasSock = true
		}
	}
	mode := ec2ModeFromEnv(false, raw.Config.Env, hasSock)
	if mode.Mode == "practice" {
		mode.Label = "Local container · Host-managed"
		mode.Detail = "Floci stores the EC2 API state without mounting a Docker socket inside Floci. Vertex runs isolated CPU/RAM-limited Linux containers with User Data on Connect."
		mode.CanExecute = true
	}
	return mode
}

func ec2CLI(base, region, op string, ids []string) string {
	var args string
	switch op {
	case "describe":
		if len(ids) > 0 {
			args = "ec2 describe-instances --instance-ids " + strings.Join(ids, " ")
		} else {
			args = "ec2 describe-instances"
		}
	case "start":
		args = "ec2 start-instances --instance-ids " + strings.Join(ids, " ")
	case "stop":
		args = "ec2 stop-instances --instance-ids " + strings.Join(ids, " ")
	case "reboot":
		args = "ec2 reboot-instances --instance-ids " + strings.Join(ids, " ")
	case "terminate":
		args = "ec2 terminate-instances --instance-ids " + strings.Join(ids, " ")
	default:
		args = "ec2 describe-instances"
	}
	cmd := "aws --endpoint-url " + base + " --region " + region + " --no-cli-pager " + args
	if runtime.GOOS == "windows" {
		return "powershell.exe -NoProfile -Command '$env:AWS_ACCESS_KEY_ID=\"test\"; $env:AWS_SECRET_ACCESS_KEY=\"test\"; $env:AWS_SESSION_TOKEN=$null; $env:AWS_PROFILE=$null; $env:AWS_DEFAULT_PROFILE=$null; $env:AWS_CONFIG_FILE=\"NUL\"; $env:AWS_SHARED_CREDENTIALS_FILE=\"NUL\"; $env:NO_PROXY=\"127.0.0.1\"; $env:AWS_EC2_METADATA_DISABLED=\"true\"; " + cmd + "'"
	}
	return "(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy; AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 " + cmd + ")"
}

func shQuote(s string) string {
	return "'" + strings.ReplaceAll(s, "'", "'\\''") + "'"
}

func guestContainerName(instanceID string) string { return "vertex-ec2-" + instanceID }

func sanitizeHostname(raw, fallback string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(raw) {
		if (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' {
			b.WriteRune(r)
		} else if r == ' ' || r == '_' {
			b.WriteByte('-')
		}
		if b.Len() >= 48 {
			break
		}
	}
	out := strings.Trim(b.String(), "-")
	if out == "" {
		return fallback
	}
	return out
}

func amiToDockerImage(imageID, imageName string) (repo, tag string) {
	s := strings.ToLower(imageID + " " + imageName)
	switch {
	case strings.Contains(s, "ubuntu"):
		return "ubuntu", "24.04"
	case strings.Contains(s, "debian"):
		return "debian", "12"
	case strings.Contains(s, "alpine"):
		return "alpine", "3.21"
	case strings.Contains(s, "rocky"):
		return "rockylinux", "9"
	default:
		return "public.ecr.aws/amazonlinux/amazonlinux", "2023"
	}
}

func (d *engine) pickGuestImage(ctx context.Context, imageID, imageName string) (string, error) {
	repo, tag := amiToDockerImage(imageID, imageName)
	target := repo + ":" + tag
	var meta struct{ Os string }
	if err := d.call(ctx, "GET", "/images/"+url.PathEscape(target)+"/json", nil, &meta); err == nil && meta.Os == "linux" {
		return target, nil
	}
	// Try pulling the matching official image (falls back cleanly if offline).
	q := url.Values{"fromImage": {repo}, "tag": {tag}, "platform": {"linux/" + d.arch}}
	if r, err := d.request(ctx, "POST", "/images/create?"+q.Encode(), nil); err == nil {
		_, _ = io.Copy(io.Discard, r)
		r.Close()
		if err := d.call(ctx, "GET", "/images/"+url.PathEscape(target)+"/json", nil, &meta); err == nil && meta.Os == "linux" {
			return target, nil
		}
	}
	for _, img := range []string{"public.ecr.aws/amazonlinux/amazonlinux:2023", "alpine:3.21", "alpine:latest", "vertex-web:local"} {
		if err := d.call(ctx, "GET", "/images/"+url.PathEscape(img)+"/json", nil, &meta); err == nil && meta.Os == "linux" {
			return img, nil
		}
	}
	return "", errors.New("No local Linux image available. Check Docker connectivity and retry.")
}

func (d *engine) ensureEC2Guest(ctx context.Context, st state, inst EC2Instance, imageName, userData string, memMiB, vCpus int) (string, string, error) {
	if inst.State != "running" {
		return "", "", fmt.Errorf("Instance %s is %s. Start it before connecting.", inst.InstanceID, inst.State)
	}
	img, err := d.pickGuestImage(ctx, inst.ImageID, imageName)
	if err != nil {
		return "", "", err
	}
	cname := guestContainerName(inst.InstanceID)
	var existing struct {
		ID    string
		State struct {
			Running bool
		}
		Config struct {
			Image  string
			Labels map[string]string
		}
	}
	err = d.call(ctx, "GET", "/containers/"+cname+"/json", nil, &existing)
	if err == nil && existing.ID != "" {
		if existing.Config.Labels["dev.vertex.oncloud.ec2"] != inst.InstanceID || existing.Config.Labels["dev.vertex.oncloud.installation"] != st.ID {
			return "", "", errors.New("Existing container name conflicts with another workload.")
		}
		// Upgrade automatically if previously launched with the fallback Alpine binary image.
		if existing.Config.Image == "vertex-web:local" && img != "vertex-web:local" {
			_ = d.call(ctx, "DELETE", "/containers/"+url.PathEscape(existing.ID)+"?force=1", nil, nil)
		} else {
			if !existing.State.Running {
				if err := d.call(ctx, "POST", "/containers/"+url.PathEscape(existing.ID)+"/start", nil, nil); err != nil {
					return "", "", err
				}
			}
			return cname, existing.Config.Image, nil
		}
	}
	if memMiB < 128 {
		memMiB = 512
	}
	if vCpus < 1 {
		vCpus = 1
	}
	entry := "while true; do sleep 3600; done"
	envList := []string{
		"VERTEX_INSTANCE_ID=" + inst.InstanceID,
		"VERTEX_INSTANCE_NAME=" + inst.Name,
		"VERTEX_INSTANCE_TYPE=" + inst.InstanceType,
	}
	if strings.TrimSpace(userData) != "" {
		// Execute user data strictly inside the isolated guest container on first boot.
		envList = append(envList, "VERTEX_USER_DATA_B64="+base64.StdEncoding.EncodeToString([]byte(userData)))
		entry = "if [ -n \"$VERTEX_USER_DATA_B64\" ] && [ ! -f /var/lib/vertex-userdata.done ]; then echo \"$VERTEX_USER_DATA_B64\" | base64 -d > /tmp/vertex-userdata.sh && chmod +x /tmp/vertex-userdata.sh && /bin/sh /tmp/vertex-userdata.sh > /var/log/vertex-userdata.log 2>&1; touch /var/lib/vertex-userdata.done; fi; while true; do sleep 3600; done"
	}
	payload := map[string]any{
		"Image":      img,
		"Hostname":   sanitizeHostname(inst.Name, inst.InstanceID),
		"WorkingDir": "/root",
		"Entrypoint": []string{"/bin/sh", "-c", entry},
		"Env":        envList,
		"Labels": map[string]string{
			label:                    st.ID,
			cloudLabel:               "aws",
			"dev.vertex.oncloud.ec2": inst.InstanceID,
		},
		"HostConfig": map[string]any{
			"Privileged":      false,
			"PublishAllPorts": false,
			"Memory":          int64(memMiB) * 1024 * 1024,
			"NanoCpus":        int64(vCpus) * 1_000_000_000,
			"NetworkMode":     "bridge",
		},
	}
	if err := d.call(ctx, "POST", "/containers/create?name="+cname, payload, nil); err != nil {
		return "", "", err
	}
	if err := d.call(ctx, "POST", "/containers/"+cname+"/start", nil, nil); err != nil {
		return "", "", err
	}
	return cname, img, nil
}

func (d *engine) cleanupEC2Guest(ctx context.Context, st state, instanceID string, remove bool) {
	cname := guestContainerName(instanceID)
	var existing struct {
		ID     string
		Config struct {
			Labels map[string]string
		}
	}
	if d.call(ctx, "GET", "/containers/"+cname+"/json", nil, &existing) != nil || existing.ID == "" {
		return
	}
	if existing.Config.Labels["dev.vertex.oncloud.ec2"] != instanceID || existing.Config.Labels["dev.vertex.oncloud.installation"] != st.ID {
		return
	}
	if remove {
		_ = d.call(ctx, "DELETE", "/containers/"+url.PathEscape(existing.ID)+"?force=1", nil, nil)
	} else {
		_ = d.call(ctx, "POST", "/containers/"+url.PathEscape(existing.ID)+"/stop?t=3", nil, nil)
	}
}

func (d *Desktop) ec2Handle(s *session, st state, a ec2API, q Request) (any, error) {
	c := s.c
	mode := c.detectEC2Mode(a.ctx, st)
	dev := system.Inspect()
	diskFree := disk(c.dir)
	var hostTotal, hostAvail uint64
	if dev.Total != nil {
		hostTotal = *dev.Total
	}
	if dev.Available != nil {
		hostAvail = *dev.Available
	}
	baseCap := CapacityInput{
		HostTotalBytes:        hostTotal,
		HostAvailableBytes:    hostAvail,
		InFlightReservedBytes: d.capacity.Total(),
		LiveMode:              mode.Mode == "docker",
	}

	switch q.Method {
	case "ec2:connectCmd":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) {
			return nil, errors.New("Select one valid instance.")
		}
		id := q.IDs[0]
		cname := guestContainerName(id)
		if mode.Mode == "docker" {
			return map[string]any{
				"mode":    "docker",
				"command": guestLookupCommand(runtime.GOOS, id),
				"cli":     ec2CLI(a.base, a.region, "describe", []string{id}),
				"note":    "Opens an interactive shell in the local isolated container backing this EC2 instance.",
			}, nil
		}
		return map[string]any{
			"mode":    "container_bridge",
			"command": fmt.Sprintf("docker exec -it %s /bin/sh", cname),
			"cli":     ec2CLI(a.base, a.region, "describe", []string{id}),
			"note":    "Opens a direct interactive Linux shell in an isolated, unprivileged container managed by Vertex (CPU/RAM limits applied, no Docker socket or host mounts). Floci control plane stays in simulated mode.",
		}, nil
	case "ec2:openTerminal":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) {
			return nil, errors.New("Select one valid instance.")
		}
		id := q.IDs[0]
		var shellCmd string
		var terminalArgs []string
		if mode.Mode == "docker" {
			shellCmd = guestLookupCommand(runtime.GOOS, id)
			if runtime.GOOS != "darwin" {
				host, err := socket(st.Profile)
				if err != nil {
					return nil, err
				}
				endpoint := dockerEndpoint(host)
				out, err := exec.CommandContext(a.ctx, "docker", "--host", endpoint, "ps", "-q", "--filter", "label=ec2.instance-id="+id).Output()
				if err != nil {
					return nil, fmt.Errorf("query local Docker containers: %w", err)
				}
				ids := strings.Fields(string(out))
				if len(ids) != 1 {
					return nil, errors.New("Expected exactly one running local container for this instance.")
				}
				terminalArgs = []string{"--host", endpoint, "exec", "-it", ids[0], "/bin/sh"}
			}
		} else {
			insts, err := a.describeInstances([]string{id})
			if err != nil || len(insts) == 0 {
				return nil, errors.New("Could not find instance details in Floci.")
			}
			inst := insts[0]
			memMiB, vCpus := 512, 1
			if types, err := a.describeInstanceTypes(); err == nil {
				for _, t := range types {
					if t.InstanceType == inst.InstanceType {
						memMiB, vCpus = t.MemoryMiB, t.VCpus
						break
					}
				}
			}
			capIn := baseCap
			capIn.LiveMode = true
			capIn.RequestedBytes = uint64(max(memMiB, 128)) << 20
			dec := d.capacity.Reserve("shell-"+id, capIn)
			if !dec.Allowed {
				return nil, errors.New(dec.Reason)
			}
			defer d.capacity.Release("shell-" + id)
			host, err := socket(st.Profile)
			if err != nil {
				return nil, err
			}
			eng := s.c.provider.engine(host)
			if err := eng.probe(a.ctx); err != nil {
				return nil, err
			}
			imageName := ""
			if imgs, err := a.describeImages(); err == nil {
				for _, im := range imgs {
					if im.ImageID == inst.ImageID {
						imageName = im.Name
						break
					}
				}
			}
			userData := ""
			var udRes struct {
				UserData struct {
					Value string `xml:"value"`
				} `xml:"userData"`
			}
			if a.do("DescribeInstanceAttribute", url.Values{"InstanceId": {id}, "Attribute": {"userData"}}, &udRes) == nil && udRes.UserData.Value != "" {
				if dec, err := base64.StdEncoding.DecodeString(udRes.UserData.Value); err == nil {
					userData = string(dec)
				} else {
					userData = udRes.UserData.Value
				}
			}
			cname, usedImg, err := eng.ensureEC2Guest(a.ctx, st, inst, imageName, userData, memMiB, vCpus)
			if err != nil {
				return nil, err
			}
			terminalArgs = []string{"--host", dockerEndpoint(host), "exec", "-it", "-w", "/root", cname, "/bin/sh", "-c", "if [ -x /bin/bash ]; then exec /bin/bash -l; else exec /bin/sh; fi"}
			banner := fmt.Sprintf("Connected to EC2 %s (%s · %s · %s)", id, inst.Name, inst.InstanceType, a.region)
			sub := fmt.Sprintf("OS image: %s · Container: %s — type exit to disconnect.", usedImg, cname)
			shellCmd = fmt.Sprintf(
				"PATH=\"$PATH:/usr/local/bin:/opt/homebrew/bin\"; clear; echo %s; echo %s; echo ''; exec docker exec -it -w /root %s /bin/sh -c 'if [ -x /bin/bash ]; then exec /bin/bash -l; else exec /bin/sh; fi'",
				shQuote(banner), shQuote(sub), cname,
			)
		}
		if runtime.GOOS == "darwin" {
			escaped := strings.ReplaceAll(shellCmd, `\`, `\\`)
			escaped = strings.ReplaceAll(escaped, `"`, `\"`)
			script := fmt.Sprintf(`tell application "Terminal"
activate
do script "%s"
end tell`, escaped)
			if err := exec.Command("/usr/bin/osascript", "-e", script).Start(); err != nil {
				return nil, fmt.Errorf("Could not open Terminal: %w", err)
			}
			return map[string]any{"opened": true, "command": shellCmd}, nil
		}
		if err := startDockerConsole(terminalArgs); err != nil {
			if mode.Mode != "docker" {
				shellCmd = "docker exec -it " + guestContainerName(id) + " /bin/sh"
			}
			return map[string]any{"opened": false, "command": shellCmd, "note": "Could not open a terminal. Shell command copied."}, nil
		}
		return map[string]any{"opened": true}, nil
	case "ec2:cli":
		return ec2CLI(a.base, a.region, q.Arg, q.IDs), nil
	case "ec2:dashboard":
		dash := EC2Dashboard{
			Region:        a.region,
			Mode:          mode,
			Capacity:      EvaluateCapacity(baseCap),
			LastCheckedAt: time.Now().Format(time.RFC3339),
		}
		if insts, err := a.describeInstances(nil); err == nil {
			for _, it := range insts {
				dash.Total++
				switch it.State {
				case "running":
					dash.Running++
				case "stopped":
					dash.Stopped++
				case "pending":
					dash.Pending++
				case "terminated":
					dash.Terminated++
				}
			}
		} else {
			dash.Unavailable = append(dash.Unavailable, "instances")
		}
		if kps, err := a.describeKeyPairs(); err == nil {
			dash.KeyPairs = len(kps)
		} else {
			dash.Unavailable = append(dash.Unavailable, "keyPairs")
		}
		if sgs, err := a.describeSecurityGroups(); err == nil {
			dash.SecurityGrps = len(sgs)
		} else {
			dash.Unavailable = append(dash.Unavailable, "securityGroups")
		}
		if vols, err := a.describeVolumes(); err == nil {
			dash.Volumes = len(vols)
		} else {
			dash.Unavailable = append(dash.Unavailable, "volumes")
		}
		if subs, err := a.describeSubnets(); err == nil {
			dash.Subnets = len(subs)
		} else {
			dash.Unavailable = append(dash.Unavailable, "subnets")
		}
		if vpcs, err := a.describeVpcs(); err == nil {
			dash.Vpcs = len(vpcs)
		} else {
			dash.Unavailable = append(dash.Unavailable, "vpcs")
		}
		return dash, nil
	case "ec2:instances":
		insts, err := a.describeInstances(q.IDs)
		if err != nil {
			return nil, err
		}
		return map[string]any{
			"instances": insts,
			"mode":      mode,
			"capacity":  EvaluateCapacity(baseCap),
		}, nil
	case "ec2:catalog":
		cat := EC2Catalog{
			Region:        a.region,
			Mode:          mode,
			Capacity:      EvaluateCapacity(baseCap),
			HostArch:      dev.Arch,
			CPUs:          dev.CPUs,
			DiskFreeBytes: diskFree,
		}
		if imgs, err := a.describeImages(); err == nil {
			for i := range imgs {
				if mode.Mode != "docker" {
					imgs[i].Executable = false
					imgs[i].ExecutableReason = "Simulated practice mode — no Linux container guest is started."
				} else if strings.Contains(strings.ToLower(imgs[i].Name), "windows") {
					imgs[i].Executable = false
					imgs[i].ExecutableReason = "Windows images are not runnable as Linux containers."
				} else {
					imgs[i].Executable = true
				}
			}
			cat.Images = imgs
		} else {
			cat.Warnings = append(cat.Warnings, "Images unavailable: "+err.Error())
			cat.Images = []EC2Image{}
		}
		if types, err := a.describeInstanceTypes(); err == nil {
			for i := range types {
				req := baseCap
				req.RequestedBytes = uint64(types[i].MemoryMiB) << 20
				dec := EvaluateCapacity(req)
				types[i].Fits = dec.Allowed
				if !dec.Allowed {
					types[i].DisabledWhy = dec.Reason
				}
			}
			cat.InstanceTypes = types
		} else {
			cat.Warnings = append(cat.Warnings, "Instance types unavailable: "+err.Error())
			cat.InstanceTypes = []EC2InstanceType{}
		}
		if z, err := a.describeZones(); err == nil {
			cat.Zones = z
		} else {
			cat.Zones = []EC2Zone{}
		}
		if v, err := a.describeVpcs(); err == nil {
			cat.Vpcs = v
		} else {
			cat.Vpcs = []EC2Vpc{}
		}
		if sub, err := a.describeSubnets(); err == nil {
			cat.Subnets = sub
		} else {
			cat.Subnets = []EC2Subnet{}
		}
		if sg, err := a.describeSecurityGroups(); err == nil {
			cat.SecurityGroups = sg
		} else {
			cat.SecurityGroups = []EC2SecurityGroup{}
		}
		if kp, err := a.describeKeyPairs(); err == nil {
			cat.KeyPairs = kp
		} else {
			cat.KeyPairs = []EC2KeyPair{}
		}
		if vols, err := a.describeVolumes(); err == nil {
			cat.Volumes = vols
		} else {
			cat.Volumes = []EC2Volume{}
		}
		return cat, nil
	case "ec2:launch":
		if q.Launch == nil {
			return nil, errors.New("Launch specification is missing.")
		}
		spec := *q.Launch
		if spec.ClientToken == "" {
			spec.ClientToken = token()
		}
		// Compute requested memory from authoritative instance type catalog.
		var reqBytes uint64
		if types, err := a.describeInstanceTypes(); err == nil {
			for _, t := range types {
				if t.InstanceType == spec.InstanceType {
					reqBytes = uint64(t.MemoryMiB) << 20 * uint64(max(spec.Count, 1))
					break
				}
			}
		}
		if mode.Mode == "docker" && reqBytes == 0 {
			return nil, errors.New("Could not verify memory limit for selected instance type.")
		}
		capIn := baseCap
		capIn.RequestedBytes = reqBytes
		dec := d.capacity.Reserve(spec.ClientToken, capIn)
		if mode.Mode == "docker" && !dec.Allowed {
			return nil, errors.New(dec.Reason)
		}
		defer d.capacity.Release(spec.ClientToken)
		if mode.Mode == "setup_required" {
			return nil, errors.New("EC2 execution mode requires setup before launching: " + mode.Blocker)
		}
		recPath := filepath.Join(c.dir, "ec2-recovery-"+st.ID+".json")
		saveRec := func(status string, ids []string) {
			rec := ec2Recovery{
				ClientToken:  spec.ClientToken,
				Region:       a.region,
				ImageID:      spec.ImageID,
				InstanceType: spec.InstanceType,
				Count:        spec.Count,
				Status:       status,
				InstanceIDs:  ids,
				CreatedAt:    time.Now().UTC().Format(time.RFC3339),
			}
			if b, err := json.Marshal(rec); err == nil {
				_ = os.WriteFile(recPath, b, 0600)
			}
		}
		saveRec("launching", nil)
		ids, err := a.runInstances(spec)
		if err != nil {
			saveRec("failed", nil)
			return nil, err
		}
		saveRec("launched", ids)
		insts, err := a.describeInstances(ids)
		res := EC2LaunchResult{ClientToken: spec.ClientToken, Instances: insts}
		if err != nil {
			res.Warnings = append(res.Warnings, "Launched, waiting to refresh details: "+err.Error())
		}
		return res, nil
	case "ec2:start", "ec2:stop", "ec2:reboot", "ec2:terminate":
		if q.Method == "ec2:start" && mode.Mode == "docker" {
			insts, err := a.describeInstances(q.IDs)
			if err != nil {
				return nil, err
			}
			types, err := a.describeInstanceTypes()
			if err != nil {
				return nil, errors.New("Cannot verify memory limits before starting live instances.")
			}
			memByType := map[string]uint64{}
			for _, t := range types {
				memByType[t.InstanceType] = uint64(t.MemoryMiB) << 20
			}
			var req uint64
			for _, it := range insts {
				req += memByType[it.InstanceType]
			}
			capIn := baseCap
			capIn.RequestedBytes = req
			key := "start-" + strings.Join(q.IDs, ",")
			dec := d.capacity.Reserve(key, capIn)
			if !dec.Allowed {
				return nil, errors.New(dec.Reason)
			}
			defer d.capacity.Release(key)
		}
		action := map[string]string{
			"ec2:start":     "StartInstances",
			"ec2:stop":      "StopInstances",
			"ec2:reboot":    "RebootInstances",
			"ec2:terminate": "TerminateInstances",
		}[q.Method]
		if err := a.lifecycle(action, q.IDs); err != nil {
			return nil, err
		}
		if q.Method == "ec2:stop" || q.Method == "ec2:terminate" {
			if host, err := socket(st.Profile); err == nil {
				eng := s.c.provider.engine(host)
				if eng.probe(a.ctx) == nil {
					for _, id := range q.IDs {
						eng.cleanupEC2Guest(a.ctx, st, id, q.Method == "ec2:terminate")
					}
				}
			}
		}
		return true, nil
	case "ec2:rename":
		if len(q.IDs) != 1 {
			return nil, errors.New("Select one instance to rename.")
		}
		return true, a.createTags(q.IDs[0], []EC2Tag{{Key: "Name", Value: strings.TrimSpace(q.Arg)}})
	case "ec2:tag":
		if len(q.IDs) != 1 {
			return nil, errors.New("Select one instance to update tags.")
		}
		if len(q.Tags) > 0 {
			if err := a.createTags(q.IDs[0], q.Tags); err != nil {
				return nil, err
			}
		}
		return true, nil
	case "ec2:deleteTag":
		if len(q.IDs) != 1 || strings.TrimSpace(q.Arg) == "" {
			return nil, errors.New("Select an instance and tag key.")
		}
		return true, a.deleteTags(q.IDs[0], []string{q.Arg})
	case "ec2:createKeyPair":
		kp, material, err := a.createKeyPair(q.Arg)
		if err != nil {
			return nil, err
		}
		saved := false
		if material != "" && d.pick != nil {
			paths := d.pick("save", kp.KeyName+".pem")
			if len(paths) == 1 && paths[0] != "" {
				if err := os.WriteFile(paths[0], []byte(material), 0600); err != nil {
					return map[string]any{"keyPair": kp, "saved": false, "warning": "Key pair created, but private key file could not be saved."}, nil
				}
				saved = true
			}
		}
		// Never expose private key material to React state, logs, or preferences.
		return map[string]any{"keyPair": kp, "saved": saved}, nil
	case "ec2:protection":
		if len(q.IDs) != 1 {
			return nil, errors.New("Select one instance.")
		}
		v, err := a.describeTerminationProtection(q.IDs[0])
		if err != nil {
			return nil, err
		}
		return *v, nil
	case "ec2:setProtection":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) {
			return nil, errors.New("Select one valid instance.")
		}
		val := "false"
		if q.Arg == "true" {
			val = "true"
		}
		return true, a.do("ModifyInstanceAttribute", url.Values{
			"InstanceId":                  {q.IDs[0]},
			"DisableApiTermination.Value": {val},
		}, nil)
	case "ec2:modifyType":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) || strings.TrimSpace(q.Arg) == "" {
			return nil, errors.New("Select one stopped instance and a valid instance type.")
		}
		return true, a.do("ModifyInstanceAttribute", url.Values{
			"InstanceId":         {q.IDs[0]},
			"InstanceType.Value": {strings.TrimSpace(q.Arg)},
		}, nil)
	case "ec2:getUserData":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) {
			return nil, errors.New("Select one valid instance.")
		}
		var res struct {
			UserData struct {
				Value string `xml:"value"`
			} `xml:"userData"`
		}
		if err := a.do("DescribeInstanceAttribute", url.Values{"InstanceId": {q.IDs[0]}, "Attribute": {"userData"}}, &res); err != nil {
			return nil, err
		}
		if res.UserData.Value == "" {
			return "", nil
		}
		if dec, err := base64.StdEncoding.DecodeString(res.UserData.Value); err == nil {
			return string(dec), nil
		}
		return res.UserData.Value, nil
	case "ec2:modifyUserData":
		if len(q.IDs) != 1 || !validInstanceID.MatchString(q.IDs[0]) {
			return nil, errors.New("Select one stopped instance.")
		}
		return true, a.do("ModifyInstanceAttribute", url.Values{
			"InstanceId":     {q.IDs[0]},
			"UserData.Value": {base64.StdEncoding.EncodeToString([]byte(q.Arg))},
		}, nil)
	case "ec2:extras":
		var lts struct {
			Items []struct {
				ID      string `xml:"launchTemplateId"`
				Name    string `xml:"launchTemplateName"`
				Default int    `xml:"defaultVersionNumber"`
			} `xml:"launchTemplates>item"`
		}
		_ = a.do("DescribeLaunchTemplates", nil, &lts)
		var eips struct {
			Items []struct {
				PublicIP     string `xml:"publicIp"`
				AllocationID string `xml:"allocationId"`
				InstanceID   string `xml:"instanceId"`
			} `xml:"addressesSet>item"`
		}
		_ = a.do("DescribeAddresses", nil, &eips)
		var enis struct {
			Items []struct {
				ID         string `xml:"networkInterfaceId"`
				SubnetID   string `xml:"subnetId"`
				PrivateIP  string `xml:"privateIpAddress"`
				Status     string `xml:"status"`
				InstanceID string `xml:"attachment>instanceId"`
			} `xml:"networkInterfaceSet>item"`
		}
		_ = a.do("DescribeNetworkInterfaces", nil, &enis)
		var snaps struct {
			Items []struct {
				ID       string `xml:"snapshotId"`
				VolumeID string `xml:"volumeId"`
				Size     int    `xml:"volumeSize"`
				State    string `xml:"status"`
			} `xml:"snapshotSet>item"`
		}
		_ = a.do("DescribeSnapshots", url.Values{"Owner.1": {"self"}}, &snaps)
		return map[string]any{
			"launchTemplates":   lts.Items,
			"addresses":         eips.Items,
			"networkInterfaces": enis.Items,
			"snapshots":         snaps.Items,
		}, nil
	case "ec2:createVolume", "ec2:attachVolume", "ec2:detachVolume", "ec2:deleteVolume",
		"ec2:createSnapshot", "ec2:deleteSnapshot",
		"ec2:createVpc", "ec2:deleteVpc",
		"ec2:createSubnet", "ec2:deleteSubnet",
		"ec2:sgDetails", "ec2:createSG", "ec2:deleteSG", "ec2:sgIngress",
		"ec2:deleteKeyPair",
		"ec2:allocateEIP", "ec2:associateEIP", "ec2:disassociateEIP", "ec2:releaseEIP",
		"ec2:createENI", "ec2:deleteENI",
		"ec2:createLT", "ec2:deleteLT":
		return a.resourceAction(q)
	}
	return nil, errors.New("Unsupported EC2 action")
}
