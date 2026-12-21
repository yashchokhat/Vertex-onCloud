package main

import (
	"github.com/Microsoft/go-winio"
	"vertex.local/oncloud/internal/setup"
)

func init() { setup.Pipe = winio.DialPipeContext }
