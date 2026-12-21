# Vertex onCloud | Prompt 02 — Amazon EC2

Act as the lead Go, Wails and Cloudscape engineer in the existing Vertex onCloud repository. **Implement the next service, Amazon EC2, end to end.** Continue from the Floci edition of Prompt 01. Read the repository instructions, inspect the current implementation and Git status, run the existing startup and S3 smoke tests, then build, test and launch the native application. Preserve unrelated work. Do not repeat the original reset.

## 1. Provider availability

Keep the original splash and show the provider chooser on every new app launch. This four-card layout supersedes Prompt 01's three-card layout. Keep the cards in this order.

| Provider | Availability | When selected |
| --- | --- | --- |
| Amazon Web Services (AWS) | **Active** | Open the usual AWS Console Home once the existing Floci AWS stack is ready. Use Prompt 00 Auto Setup only when necessary. |
| Microsoft Azure | **Pending** | Show its name, icon and Pending badge. No connection or installation. |
| Google Cloud (GCP) | **Pending** | Same pending behavior. |
| Oracle Cloud Infrastructure (OCI) | **Pending** | Add the fourth card with a Pending badge. Do not implement an OCI backend yet. |

- Preserve the chooser's original visual language. Four equal cards fit in one row on wide windows. Use a balanced two-by-two grid at smaller desktop sizes and a single column if necessary. Give AWS the active focus and hover treatment. Keep Pending badges readable with accessible explanations.
- Only AWS opens. It needs no preview flag or developer route. Keep normal search, navigation and all existing S3 actions. AWS availability is independent of whether Docker happens to be running. No automatic entry into AWS on launch.
- Centralize provider availability in the registry and enforce it in both React and Go. Block pending providers in setup, health checks, downloads, container startup, saved sessions, deep links and background retries. Do not delete previous Azure or GCP configurations, volumes or code. Do not stop any independently running containers.
- Keep **Switch provider** working. For this milestone, the only new service editor is **Amazon EC2**. All other unfinished services remain pending.

## 2. The experience to deliver

I enter the local AWS console, search for EC2 and open **EC2 Dashboard → Instances → Launch instances**. I name an instance `vertex-web`, select a supported Linux image and a size my computer can handle, choose an existing subnet and security group, review storage, then launch once. I see the instance ID returned by Floci and can follow it to the Instances table.

I can inspect its settings, rename it, see the same ID from the official AWS CLI pointed at my local endpoint, stop it, start it, reboot it and terminate it. On a verified Docker-backed setup I can run a small Linux workload and confirm that it actually executes. I can return to S3 and download my original file unchanged.

This milestone owns EC2 instance workflows only. Reuse the existing provider shell, local connection, Cloudscape theme, settings, region selector, search, favorites, recent services and S3 client infrastructure. Do not introduce a second cloud engine or a second copy of the resource database.

## 3. Build the EC2 screens in this order

Follow the AWS console's information hierarchy and interaction order. Use Cloudscape AppLayout, SideNavigation, BreadcrumbGroup, Header, Table, PropertyFilter, CollectionPreferences, SplitPanel, Tabs, FormField, StatusIndicator, Flashbar and accessible confirmation dialogs where appropriate. Reuse the AWS console typography, density, light and dark modes, blue links and orange primary action. Preserve the compact **Vertex · Local** identity.

### A. EC2 Dashboard

- Add **EC2** under **Compute**, plus the search aliases “virtual server”, “instance” and “launch instance”. Keep S3 reachable. Support favorites and recently visited entries.
- Keep the global navigation fixed. On the left, use the EC2 service rail with Dashboard, Instances, Images, Elastic Block Store and Network & Security groups in familiar positions. Highlight the active route.
- In the main area show the current region, a compact Resources panel, clickable instance counts and **Launch instance**. Retrieve counts from the appropriate Describe APIs. Show unavailable data as unavailable. Never render invented prices, free-tier badges, health events or graphs.
- Clicking **Instances (running)** opens the table with the running filter applied. For resources outside this milestone, show only contextual details or an explicit Pending label.

### B. Instances

- Position the selected/total count beside **Instances**. Align refresh, **Connect**, **Instance state**, **Actions** and the orange **Launch instances** button on the right. Put property filtering, active filter tokens, pagination and column preferences directly above the table.
- Show checkbox selection, Name, Instance ID, Instance state, Instance type, Status check, Availability Zone, private and public addresses, security groups, key name and launch time. Use compact rows, sticky headings, resizable columns and horizontal scrolling within the table. Make IDs copyable.
- Support single and multiple selection, sorting, filtering by state, ID, type and tags, inline name editing through the Name tag, refresh and clear filters. Maintain selection by ID across refreshes. Distinguish no instances, no matches, loading, offline, permission denied and stale results.
- Selecting a row opens a resizable lower details panel. Clicking its ID opens a full detail page. Provide **Details**, **Status and alarms**, **Monitoring**, **Security**, **Networking**, **Storage** and **Tags**. Render observed data only. Label local measurements separately. Never treat an instance's running state as a passed status check.
- Enable each lifecycle action only for eligible selections. Explain a disabled control. Preserve search, scroll position and selection when returning from details.

### C. Launch an instance

Use the AWS single-page launch wizard. Stack the configuration sections in the main column with a sticky **Summary** at right. Keep the quantity, selected image, type, network, storage, local capacity and orange **Launch instance** button visible while scrolling. At narrow widths place the summary in a reachable collapsible panel and keep the final action visible. Do not substitute a multi-step onboarding carousel.

| Section | What the user can do |
| --- | --- |
| 1. Name and tags | Enter a name, expand additional tags, add or remove rows and correct duplicate keys inline. Store the name exactly once as the Name tag. |
| 2. Application and OS Images | Show Quick Start image tiles, an image selector, AMI ID, architecture and a searchable image browser. Discover images from Floci. Offer only validated image mappings for execution. Show the reason a guest is unavailable. |
| 3. Instance type | Provide a searchable selector, vCPU and GiB columns, architecture, a **Compare instance types** table and a local capacity explanation. Disable incompatible or oversized options before launch. |
| 4. Key pair (login) | Select a local key pair, create one inline where supported, or explicitly proceed without one. Explain the connection implications. Save returned private material once via the native save dialog with restrictive access. Never expose it to React state, logs or application preferences. |
| 5. Network settings | Show a compact summary and an Edit action. Select existing VPC, matching subnet, zone and security groups. Refresh dependents when the VPC changes. Prefer the discovered defaults. Keep public addressing off for the practice flow. Do not create broad ingress rules automatically. |
| 6. Configure storage | Show the root mapping, supported size and type, and delete-on-termination behavior. Distinguish emulated volume metadata from verified mounted storage. Never imply that typing a volume size reserves or limits physical disk. |
| 7. Advanced details | Start collapsed. Support plain-text user data for verified executable guests and encode once at the SDK boundary. Provide accurate capability notes for metadata options, IAM profiles and termination protection. Disable unsupported settings with a reason. |

Default to one instance. Validate the entire quantity together. Provide links from each Summary item to its form section. Keep the form intact after a recoverable failure. Focus the first invalid field and explain how to fix it. A click on Cancel with unsaved changes asks before discarding.

### D. Launch result and instance lifecycle

- Submit one validated request. Show a launching state until Floci acknowledges it, then show the actual IDs, **View all instances** and a link to each instance. Refresh from Floci until the state settles. Bound polling and provide a retry when the outcome is uncertain.
- Implement **Start**, **Stop**, **Reboot** and **Terminate**. Review selected names and IDs before disruptive actions. For termination list affected mappings, retained data and deletion consequences. Respect termination protection and fail safely if its state is uncertain.
- Keep terminated records visible if Floci still returns them. Do not fake intermediate transitions or delete a table row optimistically. Reboot can leave the reported lifecycle state running. Verify the outcome separately where possible.
- Show connection instructions only when there is a working, verified target. Never use a displayed simulated public IP as a host connection address. Do not offer an SSH action for a practice record with no guest.

## 4. Use the actual Floci execution modes

Prompt 00 intentionally kept the host Docker socket out of Floci. Detect the actual runtime before allowing a launch. Check guest execution separately from S3 health and the EC2 service listing.

| Mode shown in EC2 | What Vertex must guarantee |
| --- | --- |
| **Practice · simulated** | Use Floci's documented EC2 mock mode for persistent instance records and supported lifecycle APIs. Explain that CPU, RAM, SSH and user data do not execute. Never generate a fake terminal or successful workload check. |
| **Local compute · Docker** | Floci starts actual Linux containers. Verify the guest runtime, image mapping, architecture, resource limits and local connectivity before offering execution. Label this a local container, distinct from an AWS virtual machine. |
| **Setup required** | Keep Describe operations available when possible. Show the specific missing capability and **Set up EC2**. Do not silently resubmit a failed compute launch as a simulation. |

1. Build a capability check against the actual pinned image. Inspect the managed configuration and test the relevant API behavior in an isolated environment. Support the documented `FLOCI_SERVICES_EC2_MOCK=true` path for practice. For an external stack with unknown execution mode, ask the operator to verify capabilities before presenting it as executable.
2. For Docker-backed execution, implement a working opt-in integration with a dedicated local lab Docker environment. Floci needs Docker API access to create guests. Keep the general-purpose host daemon socket out of the packaged Floci container. Use an isolated lab VM with its own daemon, or an equivalent verified isolation boundary. A read-only socket mount does not restrict Docker API operations. Never enable privileged guest images, mount the host filesystem into a guest or expose an unauthenticated Docker TCP endpoint.
3. Do not reconfigure the running S3 stack automatically. Before any managed restart or container recreation, present the plan, preserve the endpoint and persistent volume, check for active transfers and workloads, and verify S3 before and after. Never change runtime mode underneath existing instances. Never mount one data volume writable in two running emulators. Keep a recoverable prior configuration. If using an independent lab endpoint, label it visibly and point all EC2 GUI and CLI calls to that endpoint. Preserve the S3 connection.
4. Keep guest access loopback-only. Verify the pinned release's published-port address and actual bindings. Where supported, set `FLOCI_DOCKER_PUBLISHED_PORT_BIND_ADDRESS=127.0.0.1` and `FLOCI_SERVICES_EC2_PUBLISH_SECURITY_GROUP_PORTS=false`. Disable automatic security-group port publishing by default. Do not claim security group packet filtering if only rule metadata is stored. If no safe connection exists, keep **Connect** disabled and explain the requirement.
5. For a live test, use a compatible unprivileged Linux image and a short, inspectable user-data script that writes a unique string to a guest file. Read it back through a verified guest session or isolated test harness. Never execute user data on the host. If this machine cannot demonstrate real compute, finish the integration and practice workflow. Identify the unverified live path and report the specific blocker.

## 5. Respect the user's hardware

Apply this policy to Docker-backed **Launch** and **Start**, including batches. Keep the UI responsive while Go checks capacity. Use the instance type catalog returned by Floci. Verify that `FLOCI_SERVICES_EC2_INSTANCE_RESOURCE_LIMITS` is enabled on managed live compute configurations. Practice mode may show what would fit as learning guidance, but it must not reserve physical instance RAM.

- Read available host RAM, total physical RAM, runtime VM or cgroup headroom, available CPUs, architecture and free disk. Use actual measurements. A Docker VM may have a much smaller budget than the host. Missing measurements are unknown.
- Protect at least **2 GiB** of host available memory at admission. Use a default total EC2 budget of 50% of physical RAM. This is a Vertex practice policy. Show the limiting factor and recalculate immediately before submission.
- Track the promised limits of existing guests, the portion they have not yet consumed and in-flight reservations. Deduct only unconsumed promises from measured available memory. Do not subtract already consumed guest memory twice. Apply the most restrictive of the remaining practice budget, host headroom and runtime headroom. Clamp at zero.
- On a **16 GiB machine with 4 GiB already used**, no existing guests and adequate Docker capacity, allow up to **8 GiB total** for EC2. Two 4 GiB guests fit. If Docker has only 5 GiB usable, an 8 GiB choice must be disabled. If available host RAM is 2 GiB or less, block new live launches.
- Serialize capacity decisions across app windows. Reserve before sending the request and reconcile failures, partial batches, external CLI changes and restarts. Release compute reservations only after stop, termination or confirmed failure. Recheck stopped instances on Start.
- Permit only known types with verified memory and CPU limits. Check the guest's effective Docker configuration after launch. Treat a missing limit as a failed safety check. Explain that direct external CLI launches can bypass the Vertex admission policy unless the runtime enforces an aggregate cap. Never claim a permanent memory guarantee from a point-in-time check.

## 6. Integrate the GUI and AWS CLI

Use AWS SDK for Go v2 with narrow Wails bindings. Pin the endpoint to the verified local EC2 connection and region. Keep static practice credentials, loopback-only endpoint validation, bounded timeouts, redacted logs and no ambient profiles, metadata lookup, proxy forwarding, cross-host redirects or fallback to AWS.

| Task | EC2 APIs to use where supported by the pinned Floci build |
| --- | --- |
| Instance list and health | `DescribeInstances`, `DescribeInstanceStatus` |
| Launch selectors | `DescribeImages`, `DescribeInstanceTypes`, `DescribeInstanceTypeOfferings`, `DescribeAvailabilityZones` |
| Network and key selection | `DescribeVpcs`, `DescribeSubnets`, `DescribeSecurityGroups`, `DescribeKeyPairs`, `CreateKeyPair` |
| Storage, name and tags | `DescribeVolumes`, `CreateTags`, `DeleteTags` |
| Lifecycle | `RunInstances`, `StartInstances`, `StopInstances`, `RebootInstances`, `TerminateInstances` |

- Discover region-specific resource IDs at runtime. Never hard-code an AMI, VPC, subnet, group or instance ID. Bind the selected region and connection to every operation. Cancel stale reads on navigation. Scope caches by provider, endpoint, region and account.
- Generate a client token once per launch intent. On timeout reconcile using the original request and token. Verify token behavior with the actual Floci version. Never blindly repeat a launch if the response was lost. Persist only the minimum nonsecret recovery metadata.
- Include **Copy AWS CLI command** for describing the selected instance, listing instances and supported state changes. Show a warning before copying a destructive command. Generate the actual `--endpoint-url`, `--region`, instance ID and shell-appropriate temporary practice credentials. Never execute the copied command automatically. The desktop must work without AWS CLI installed.
- The list must reflect external CLI changes on refresh. Back off polling outside the active screen. Store only UI preferences and operation recovery state in Vertex. Floci remains authoritative for the instances.

## 7. Verify the complete milestone

- [ ] Check that all four cards appear, only AWS opens, and Azure, GCP and OCI each say Pending. Verify this in a fresh install, a previously configured install and a restored session. Verify that an unavailable provider cannot trigger Docker actions from a saved route or search result.
- [ ] Compare the Dashboard, Instances table and split panel, launch form, success screen and termination dialog with official AWS examples at 1440 × 900 and 1120 × 720. Correct spacing, alignment, focus order, keyboard access, overflow and theme issues. Record remaining visual differences.
- [ ] Demonstrate a real Floci API round trip. Launch `vertex-web`, inspect the same ID from the GUI and a second local CLI or SDK client, rename, stop, start, reboot and terminate. Report practice and live compute results separately.
- [ ] Test missing Docker access, wrong architecture, unsupported AMI, missing network defaults, low RAM, tight Docker VM limits, double-click, dropped launch response, app restart, concurrent requests and partial failure.
- [ ] Verify the 16 GiB memory example and an oversized rejection. For real compute, record the effective guest limits and workload output. For practice mode, verify that zero guest containers were created.
- [ ] In an isolated test stack, compare an S3 object's bytes before and after the EC2 workflow. Confirm no existing user resources, providers or volumes were removed. Clean up only tagged test resources.
- [ ] Run formatting, Go vet and tests, race checks where supported, frontend type checks and interaction tests. Build and launch the packaged app. Keep macOS Apple Silicon, Linux and Windows builds working. Report exactly which platforms and runtime modes were tested.

Return the changed files, build path, test results, launch evidence, verified limitations and any blockers. **Stop after EC2.** Leave standalone IAM, VPC, Security Groups, storage administration and every other cloud service for separate prompts. Do not push, publish or use a real cloud account.

## Implementation references

- [AWS EC2 launch wizard](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-launch-instance-wizard.html) and [configuration fields](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-launch-parameters.html)
- [Instance lifecycle](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-instance-lifecycle.html), [status checks](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/monitoring-system-instance-status-check.html) and [request idempotency](https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-idempotency.html)
- [Floci EC2 behavior and limitations](https://floci.io/floci/services/ec2/), [configuration flags](https://floci.io/floci/configuration/environment-variables/) and [Docker integration](https://floci.io/floci/configuration/docker/)
- [Docker daemon security](https://docs.docker.com/engine/security/), [port publishing](https://docs.docker.com/engine/network/port-publishing/) and [resource limits](https://docs.docker.com/engine/containers/resource_constraints/)
