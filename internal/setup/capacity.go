package setup

import (
	"fmt"
	"sync"
)

const (
	hostReserveBytes uint64 = 2 << 30 // 2 GiB minimum protected host available RAM
	budgetPercent    uint64 = 50      // Vertex practice policy: max 50% of physical RAM
)

type CapacityInput struct {
	HostTotalBytes        uint64 `json:"hostTotalBytes"`
	HostAvailableBytes    uint64 `json:"hostAvailableBytes"`
	RuntimeTotalBytes     uint64 `json:"runtimeTotalBytes"`
	ExistingPromisedBytes uint64 `json:"existingPromisedBytes"`
	ExistingConsumedBytes uint64 `json:"existingConsumedBytes"`
	InFlightReservedBytes uint64 `json:"inFlightReservedBytes"`
	RequestedBytes        uint64 `json:"requestedBytes"`
	LiveMode              bool   `json:"liveMode"`
}

type CapacityDecision struct {
	Allowed                 bool   `json:"allowed"`
	Reason                  string `json:"reason,omitempty"`
	LimitingFactor          string `json:"limitingFactor"`
	Unknown                 bool   `json:"unknown"`
	PracticeBudgetBytes     uint64 `json:"practiceBudgetBytes"`
	RemainingBudgetBytes    uint64 `json:"remainingBudgetBytes"`
	HostHeadroomBytes       uint64 `json:"hostHeadroomBytes"`
	RuntimeHeadroomBytes    uint64 `json:"runtimeHeadroomBytes"`
	EffectiveAvailableBytes uint64 `json:"effectiveAvailableBytes"`
	UnconsumedPromiseBytes  uint64 `json:"unconsumedPromiseBytes"`
	RequestedBytes          uint64 `json:"requestedBytes"`
	HostTotalBytes          uint64 `json:"hostTotalBytes"`
	HostAvailableBytes      uint64 `json:"hostAvailableBytes"`
	RuntimeTotalBytes       uint64 `json:"runtimeTotalBytes"`
	ExistingPromisedBytes   uint64 `json:"existingPromisedBytes"`
	ExistingConsumedBytes   uint64 `json:"existingConsumedBytes"`
	InFlightReservedBytes   uint64 `json:"inFlightReservedBytes"`
}

func subClamp(a, b uint64) uint64 {
	if a <= b {
		return 0
	}
	return a - b
}

// EvaluateCapacity applies Vertex's RAM admission policy:
//   - Protects at least 2 GiB of available host RAM.
//   - Caps total EC2 promised memory at 50% of physical RAM.
//   - Subtracts only unconsumed promises from measured available host RAM so
//     already consumed guest memory is never double-counted.
//   - Enforces Docker/runtime VM headroom when known.
//   - In practice mode, computes guidance without blocking or reserving RAM.
func EvaluateCapacity(in CapacityInput) CapacityDecision {
	out := CapacityDecision{
		HostTotalBytes:        in.HostTotalBytes,
		HostAvailableBytes:    in.HostAvailableBytes,
		RuntimeTotalBytes:     in.RuntimeTotalBytes,
		ExistingPromisedBytes: in.ExistingPromisedBytes,
		ExistingConsumedBytes: in.ExistingConsumedBytes,
		InFlightReservedBytes: in.InFlightReservedBytes,
		RequestedBytes:        in.RequestedBytes,
		LimitingFactor:        "Vertex 50% EC2 budget",
	}
	if in.HostTotalBytes == 0 || in.HostAvailableBytes == 0 {
		out.Unknown = true
		out.LimitingFactor = "Unknown host memory"
		if in.LiveMode {
			out.Allowed = false
			out.Reason = "Host memory measurements are unavailable. Cannot admit live container launch."
		} else {
			out.Allowed = true
			out.Reason = "Practice mode does not reserve physical RAM."
		}
		return out
	}

	out.PracticeBudgetBytes = (in.HostTotalBytes * budgetPercent) / 100
	committed := in.ExistingPromisedBytes + in.InFlightReservedBytes
	out.RemainingBudgetBytes = subClamp(out.PracticeBudgetBytes, committed)
	out.UnconsumedPromiseBytes = subClamp(in.ExistingPromisedBytes, in.ExistingConsumedBytes)

	hostAfterReserve := subClamp(in.HostAvailableBytes, hostReserveBytes)
	out.HostHeadroomBytes = subClamp(hostAfterReserve, out.UnconsumedPromiseBytes+in.InFlightReservedBytes)

	effective := out.RemainingBudgetBytes
	if out.HostHeadroomBytes < effective {
		effective = out.HostHeadroomBytes
		out.LimitingFactor = "Host available RAM (2 GiB reserve protected)"
	}

	if in.RuntimeTotalBytes > 0 {
		out.RuntimeHeadroomBytes = subClamp(in.RuntimeTotalBytes, committed)
		if out.RuntimeHeadroomBytes < effective {
			effective = out.RuntimeHeadroomBytes
			out.LimitingFactor = "Docker runtime memory limit"
		}
	}

	out.EffectiveAvailableBytes = effective

	if !in.LiveMode {
		out.Allowed = true
		if in.RequestedBytes > 0 && in.RequestedBytes > effective {
			out.Reason = fmt.Sprintf(
				"Practice guidance only: %.1f GiB exceeds estimated %.1f GiB headroom (%s). Simulated instances do not consume host RAM.",
				float64(in.RequestedBytes)/(1<<30),
				float64(effective)/(1<<30),
				out.LimitingFactor,
			)
		}
		return out
	}

	if in.HostAvailableBytes <= hostReserveBytes {
		out.Allowed = false
		out.LimitingFactor = "Host available RAM (2 GiB reserve protected)"
		out.Reason = "Available host RAM is at or below the 2 GiB safety reserve. Free memory before launching or starting a live container."
		return out
	}
	if in.RequestedBytes == 0 {
		out.Allowed = false
		out.Reason = "Instance type memory limit is unknown. Live launches require verified CPU and memory limits."
		return out
	}
	if in.RequestedBytes > effective {
		out.Allowed = false
		out.Reason = fmt.Sprintf(
			"Requires %.1f GiB, but only %.1f GiB fits (%s).",
			float64(in.RequestedBytes)/(1<<30),
			float64(effective)/(1<<30),
			out.LimitingFactor,
		)
		return out
	}
	out.Allowed = true
	return out
}

// CapacityTracker serializes live-compute RAM reservations across app windows.
type CapacityTracker struct {
	mu           sync.Mutex
	reservations map[string]uint64
}

func newCapacityTracker() *CapacityTracker {
	return &CapacityTracker{reservations: map[string]uint64{}}
}

func (t *CapacityTracker) Reserve(key string, in CapacityInput) CapacityDecision {
	t.mu.Lock()
	defer t.mu.Unlock()
	in.InFlightReservedBytes = t.totalLocked()
	d := EvaluateCapacity(in)
	if in.LiveMode && d.Allowed && key != "" && in.RequestedBytes > 0 {
		t.reservations[key] = in.RequestedBytes
		d.InFlightReservedBytes = t.totalLocked()
	}
	return d
}

func (t *CapacityTracker) Release(key string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	delete(t.reservations, key)
}

func (t *CapacityTracker) Total() uint64 {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.totalLocked()
}

func (t *CapacityTracker) totalLocked() uint64 {
	var total uint64
	for _, v := range t.reservations {
		total += v
	}
	return total
}
