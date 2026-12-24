package setup

import "strings"

func dockerEndpoint(host string) string {
	if strings.HasPrefix(host, `\\.\pipe\`) {
		return "npipe://" + strings.ReplaceAll(host, `\`, "/")
	}
	return "unix://" + host
}

// id is validated by the EC2 request handler before generating a command.
func guestLookupCommand(osName, id string) string {
	filter := "--filter label=ec2.instance-id=" + id
	if osName == "windows" {
		return "$cid = docker ps -q " + filter + " | Select-Object -First 1; if ($cid) { docker exec -it $cid /bin/sh } else { Write-Error 'Local instance is not running' }"
	}
	return "cid=$(docker ps -q " + filter + " | head -n1); if [ -n \"$cid\" ]; then docker exec -it \"$cid\" /bin/sh; else echo 'Local instance is not running'; fi"
}
