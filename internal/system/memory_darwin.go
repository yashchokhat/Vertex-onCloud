//go:build darwin && cgo

package system

/*
#include <mach/mach.h>
#include <sys/sysctl.h>
static void readMem(uint64_t *size, uint64_t *available, int *valid) {
 mach_port_t host=mach_host_self();
 size_t n=sizeof(*size);
 if (sysctlbyname("hw.memsize",size,&n,NULL,0)!=0) {
   host_basic_info_data_t info;
   mach_msg_type_number_t count=HOST_BASIC_INFO_COUNT;
   if (host_info(host,HOST_BASIC_INFO,(host_info_t)&info,&count)==KERN_SUCCESS) *size=info.max_mem;
 }
 vm_statistics64_data_t stats;
 mach_msg_type_number_t count=HOST_VM_INFO64_COUNT;
 vm_size_t page;
 if(host_page_size(host,&page)==KERN_SUCCESS &&
    host_statistics64(host,HOST_VM_INFO64,(host_info64_t)&stats,&count)==KERN_SUCCESS){
   // Reclaimable estimate, excluding speculative pages already included in free_count.
   *available=((uint64_t)stats.free_count+stats.inactive_count)*page;
   *valid=1;
 }
 mach_port_deallocate(mach_task_self(),host);
}
*/
import "C"

func memory() (total, available *uint64) {
	var size, avail C.uint64_t
	var valid C.int
	C.readMem(&size, &avail, &valid)
	if size > 0 {
		v := uint64(size)
		total = &v
	}
	if valid != 0 {
		v := uint64(avail)
		available = &v
	}
	return
}
