//go:build darwin && cgo

package main

/*
#cgo CFLAGS: -fblocks
#cgo LDFLAGS: -framework Cocoa -framework WebKit
#include <stdlib.h>
void runApp(void);
char* choosePaths(char*,char*);
void dispatchResult(char*);
*/
import "C"
import (
	"encoding/json"
	"runtime"
	"unsafe"
	"vertex.local/oncloud/internal/setup"
)

var console = setup.NewDesktop(setup.LocalList, choose, nil)

func choose(kind, name string) []string {
	k, n := C.CString(kind), C.CString(name)
	defer C.free(unsafe.Pointer(k))
	defer C.free(unsafe.Pointer(n))
	paths := C.choosePaths(k, n)
	defer C.free(unsafe.Pointer(paths))
	var result []string
	json.Unmarshal([]byte(C.GoString(paths)), &result)
	return result
}

//export vertexBusy
func vertexBusy() C.int {
	if console.Busy() {
		return 1
	}
	return 0
}

var diagnostic func()

func notify(message string) {
	b, _ := json.Marshal(message)
	js := C.CString("document.querySelector('pre').textContent+=" + string(b) + "+'\\n'")
	defer C.free(unsafe.Pointer(js))
	C.dispatchResult(js)
}

//export vertexCommand
func vertexCommand(value *C.char) {
	var q struct {
		ID int
		setup.Request
	}
	if json.Unmarshal([]byte(C.GoString(value)), &q) != nil {
		return
	}
	if q.Method == "smoke" && diagnostic != nil {
		diagnostic()
		return
	}
	if q.ID == 0 && q.Method == "cancel" {
		console.Cancel()
		return
	}
	go func() {
		result := console.Dispatch(q.Request)
		data, _ := json.Marshal([]any{q.ID, result})
		js := C.CString("window.dispatchEvent(new CustomEvent('vertex',{detail:" + string(data) + "}))")
		defer C.free(unsafe.Pointer(js))
		C.dispatchResult(js)
	}()
}
func init() { runtime.LockOSThread() }
func main() { C.runApp() }
