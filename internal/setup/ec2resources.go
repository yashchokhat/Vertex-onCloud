package setup

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
)

type EC2SGRule struct {
	Protocol string `json:"protocol"`
	FromPort int    `json:"fromPort"`
	ToPort   int    `json:"toPort"`
	CIDR     string `json:"cidr"`
}

type EC2SGDetail struct {
	GroupID     string      `json:"groupId"`
	GroupName   string      `json:"groupName"`
	Description string      `json:"description"`
	VpcID       string      `json:"vpcId"`
	Ingress     []EC2SGRule `json:"ingress"`
}

func (a ec2API) describeSGDetails() ([]EC2SGDetail, error) {
	var res struct {
		Items []struct {
			GroupID     string `xml:"groupId"`
			GroupName   string `xml:"groupName"`
			Description string `xml:"groupDescription"`
			VpcID       string `xml:"vpcId"`
			Ingress     []struct {
				Protocol string `xml:"ipProtocol"`
				FromPort int    `xml:"fromPort"`
				ToPort   int    `xml:"toPort"`
				Ranges   []struct {
					CIDR string `xml:"cidrIp"`
				} `xml:"ipRanges>item"`
			} `xml:"ipPermissions>item"`
		} `xml:"securityGroupInfo>item"`
	}
	if err := a.do("DescribeSecurityGroups", nil, &res); err != nil {
		return nil, err
	}
	out := make([]EC2SGDetail, 0, len(res.Items))
	for _, it := range res.Items {
		rules := []EC2SGRule{}
		for _, r := range it.Ingress {
			if len(r.Ranges) == 0 {
				rules = append(rules, EC2SGRule{Protocol: r.Protocol, FromPort: r.FromPort, ToPort: r.ToPort})
			}
			for _, rg := range r.Ranges {
				rules = append(rules, EC2SGRule{Protocol: r.Protocol, FromPort: r.FromPort, ToPort: r.ToPort, CIDR: rg.CIDR})
			}
		}
		out = append(out, EC2SGDetail{
			GroupID:     it.GroupID,
			GroupName:   it.GroupName,
			Description: it.Description,
			VpcID:       it.VpcID,
			Ingress:     rules,
		})
	}
	return out, nil
}

func (a ec2API) resourceAction(q Request) (any, error) {
	switch q.Method {
	case "ec2:createVolume":
		var req struct {
			AZ         string `json:"az"`
			Size       int    `json:"size"`
			VolumeType string `json:"volumeType"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil {
			return nil, errors.New("Invalid volume request.")
		}
		if strings.TrimSpace(req.AZ) == "" {
			var zres struct {
				Items []EC2Zone `xml:"availabilityZoneInfo>item"`
			}
			if err := a.do("DescribeAvailabilityZones", nil, &zres); err == nil && len(zres.Items) > 0 && zres.Items[0].ZoneName != "" {
				req.AZ = zres.Items[0].ZoneName
			}
		}
		if req.AZ == "" || req.Size < 1 {
			return nil, errors.New("Availability Zone and size (>= 1 GiB) are required.")
		}
		if req.VolumeType == "" {
			req.VolumeType = "gp3"
		}
		var out struct {
			VolumeID string `xml:"volumeId"`
		}
		err := a.do("CreateVolume", url.Values{
			"AvailabilityZone": {req.AZ},
			"Size":             {strconv.Itoa(req.Size)},
			"VolumeType":       {req.VolumeType},
		}, &out)
		return out.VolumeID, err
	case "ec2:attachVolume":
		var req struct {
			VolumeID   string `json:"volumeId"`
			InstanceID string `json:"instanceId"`
			Device     string `json:"device"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.VolumeID == "" || req.InstanceID == "" {
			return nil, errors.New("Select a volume and instance.")
		}
		if strings.TrimSpace(req.Device) == "" {
			req.Device = "/dev/sdf"
		}
		return true, a.do("AttachVolume", url.Values{
			"VolumeId":   {req.VolumeID},
			"InstanceId": {req.InstanceID},
			"Device":     {req.Device},
		}, nil)
	case "ec2:detachVolume":
		return true, a.do("DetachVolume", url.Values{"VolumeId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:deleteVolume":
		return true, a.do("DeleteVolume", url.Values{"VolumeId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:createSnapshot":
		var req struct {
			VolumeID    string `json:"volumeId"`
			Description string `json:"description"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.VolumeID == "" {
			return nil, errors.New("Select a volume.")
		}
		var out struct {
			SnapshotID string `xml:"snapshotId"`
		}
		p := url.Values{"VolumeId": {req.VolumeID}}
		if req.Description != "" {
			p.Set("Description", req.Description)
		}
		return out.SnapshotID, a.do("CreateSnapshot", p, &out)
	case "ec2:deleteSnapshot":
		return true, a.do("DeleteSnapshot", url.Values{"SnapshotId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:createVpc":
		cidr := strings.TrimSpace(q.Arg)
		if cidr == "" {
			cidr = "10.0.0.0/16"
		}
		var out struct {
			VpcID string `xml:"vpc>vpcId"`
		}
		return out.VpcID, a.do("CreateVpc", url.Values{"CidrBlock": {cidr}}, &out)
	case "ec2:deleteVpc":
		return true, a.do("DeleteVpc", url.Values{"VpcId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:createSubnet":
		var req struct {
			VpcID string `json:"vpcId"`
			CIDR  string `json:"cidr"`
			AZ    string `json:"az"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.VpcID == "" || req.CIDR == "" {
			return nil, errors.New("VPC ID and CIDR block are required.")
		}
		p := url.Values{"VpcId": {req.VpcID}, "CidrBlock": {req.CIDR}}
		if req.AZ != "" {
			p.Set("AvailabilityZone", req.AZ)
		}
		var out struct {
			SubnetID string `xml:"subnet>subnetId"`
		}
		return out.SubnetID, a.do("CreateSubnet", p, &out)
	case "ec2:deleteSubnet":
		return true, a.do("DeleteSubnet", url.Values{"SubnetId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:sgDetails":
		return a.describeSGDetails()
	case "ec2:createSG":
		var req struct {
			Name        string `json:"name"`
			Description string `json:"description"`
			VpcID       string `json:"vpcId"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || strings.TrimSpace(req.Name) == "" {
			return nil, errors.New("Security group name is required.")
		}
		if strings.TrimSpace(req.Description) == "" {
			req.Description = "Created in Vertex onCloud"
		}
		p := url.Values{"GroupName": {strings.TrimSpace(req.Name)}, "GroupDescription": {req.Description}}
		if req.VpcID != "" {
			p.Set("VpcId", req.VpcID)
		}
		var out struct {
			GroupID string `xml:"groupId"`
		}
		return out.GroupID, a.do("CreateSecurityGroup", p, &out)
	case "ec2:deleteSG":
		return true, a.do("DeleteSecurityGroup", url.Values{"GroupId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:sgIngress":
		var req struct {
			GroupID  string `json:"groupId"`
			Protocol string `json:"protocol"`
			FromPort int    `json:"fromPort"`
			ToPort   int    `json:"toPort"`
			CIDR     string `json:"cidr"`
			Revoke   bool   `json:"revoke"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.GroupID == "" || req.CIDR == "" {
			return nil, errors.New("Group ID and CIDR are required.")
		}
		action := "AuthorizeSecurityGroupIngress"
		if req.Revoke {
			action = "RevokeSecurityGroupIngress"
		}
		proto := req.Protocol
		if proto == "" {
			proto = "tcp"
		}
		p := url.Values{
			"GroupId":                           {req.GroupID},
			"IpPermissions.1.IpProtocol":        {proto},
			"IpPermissions.1.IpRanges.1.CidrIp": {req.CIDR},
		}
		if proto != "-1" {
			p.Set("IpPermissions.1.FromPort", strconv.Itoa(req.FromPort))
			p.Set("IpPermissions.1.ToPort", strconv.Itoa(req.ToPort))
		}
		return true, a.do(action, p, nil)
	case "ec2:deleteKeyPair":
		return true, a.do("DeleteKeyPair", url.Values{"KeyName": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:allocateEIP":
		var out struct {
			AllocationID string `xml:"allocationId"`
			PublicIP     string `xml:"publicIp"`
		}
		if err := a.do("AllocateAddress", url.Values{"Domain": {"vpc"}}, &out); err != nil {
			return nil, err
		}
		return out, nil
	case "ec2:associateEIP":
		var req struct {
			AllocationID string `json:"allocationId"`
			InstanceID   string `json:"instanceId"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || req.AllocationID == "" || req.InstanceID == "" {
			return nil, errors.New("Select an Elastic IP and instance.")
		}
		return true, a.do("AssociateAddress", url.Values{"AllocationId": {req.AllocationID}, "InstanceId": {req.InstanceID}}, nil)
	case "ec2:disassociateEIP":
		return true, a.do("DisassociateAddress", url.Values{"PublicIp": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:releaseEIP":
		return true, a.do("ReleaseAddress", url.Values{"AllocationId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:createENI":
		subnetID := strings.TrimSpace(q.Arg)
		if subnetID == "" {
			return nil, errors.New("Select a subnet.")
		}
		var out struct {
			ID string `xml:"networkInterface>networkInterfaceId"`
		}
		return out.ID, a.do("CreateNetworkInterface", url.Values{"SubnetId": {subnetID}}, &out)
	case "ec2:deleteENI":
		return true, a.do("DeleteNetworkInterface", url.Values{"NetworkInterfaceId": {strings.TrimSpace(q.Arg)}}, nil)
	case "ec2:createLT":
		var req struct {
			Name         string `json:"name"`
			ImageID      string `json:"imageId"`
			InstanceType string `json:"instanceType"`
		}
		if err := json.Unmarshal([]byte(q.Arg), &req); err != nil || strings.TrimSpace(req.Name) == "" {
			return nil, errors.New("Launch template name, AMI, and instance type are required.")
		}
		var out struct {
			ID string `xml:"launchTemplate>launchTemplateId"`
		}
		err := a.do("CreateLaunchTemplate", url.Values{
			"LaunchTemplateName":             {strings.TrimSpace(req.Name)},
			"LaunchTemplateData.ImageId":     {req.ImageID},
			"LaunchTemplateData.InstanceType": {req.InstanceType},
		}, &out)
		return out.ID, err
	case "ec2:deleteLT":
		return true, a.do("DeleteLaunchTemplate", url.Values{"LaunchTemplateId": {strings.TrimSpace(q.Arg)}}, nil)
	}
	return nil, fmt.Errorf("Unsupported EC2 resource action: %s", q.Method)
}
