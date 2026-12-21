//go:build !darwin && !linux

package system

func platformDetails() (osVersion, kernel string) {
	return "", ""
}
