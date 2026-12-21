<p align="center">
  <img src="assets/readme-banner.svg" alt="Vertex onCloud — Local Cloud Console" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/ci.yml">
    <img src="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <img src="https://img.shields.io/badge/Go-1.27-44eafa?style=flat-square&logo=go&logoColor=060c15" alt="Go" />
  <img src="https://img.shields.io/badge/Node-24-44eafa?style=flat-square&logo=node.js&logoColor=060c15" alt="Node" />
  <img src="https://img.shields.io/badge/Floci-2.7.0-44eafa?style=flat-square&logo=docker&logoColor=060c15" alt="Floci 2.7.0" />
  <img src="https://img.shields.io/badge/Platform-macOS%20%7C%20Linux%20%7C%20Windows-0d1c2e?style=flat-square" alt="Cross-platform" />
  <img src="https://img.shields.io/badge/Cloud%20Cost-%240%20Local-0d1c2e?style=flat-square" alt="$0 Local" />
</p>

**Vertex onCloud** is a local-first desktop cloud console built by **Yash P. Chokhat** at **Vertex Lab**. It pairs a fast, AWS-inspired management interface with [Floci](https://github.com/floci-io/floci/releases/tag/2.7.0) on `127.0.0.1:4566`, orchestrated by a native Go backend and Docker — zero cloud accounts, zero billing risk, and real SigV4 API behavior.

---

## Highlights

- **Direct-to-console experience** — Minimal startup splash, energized AWS provider selector (with Azure, GCP, and OCI staged behind frozen gates), and automatic reconnection without nagging setup popups.
- **5-slide first-run onboarding** — Full-screen monochrome dark-navy & cyan Wojak visuals introducing the platform, creator stack arch, open-hood engine, cross-platform core, and upcoming Agentic AI workflows.
- **Real AWS service consoles backed by Floci `2.7.0`:**
  - **Amazon S3** — Bucket creation, Versioning, Properties, Permissions (Policy/CORS/Block Public Access/Ownership), Metrics & Filters, Lifecycle Management, `s3control` Access Points, object browser with Actions modal, previews, safe deletes, and automatic `301 PermanentRedirect` region resolution.
  - **Amazon EC2** — Dashboard with host RAM capacity admission, Launch wizard (OS Quick Start, AMI↔architecture matching, EBS types, IMDSv2, User Data), sortable Instances table, Detail tabs, direct local Linux container Terminal connect (`bash -l` on Amazon Linux 2023), plus full CRUD tables for **EBS Volumes**, **Snapshots**, **VPCs**, **Subnets**, **Security Groups** (authorize & revoke rules), **Key Pairs**, **Elastic IPs**, **ENIs**, and **Launch Templates**.
  - **AWS Lambda** — Function authoring with in-memory zipping, dark code editor, Test invoke presets, Function URL + CORS, Concurrency, Versions, Aliases, Resource Permissions, Tags, Ephemeral `/tmp` storage, and isolated `--network none` local Docker execution + Terminal connect.
  - **Amazon ECS** — Clusters, Services (create/scale/delete), Tasks (run/stop), and Task definitions.
- **Security & low-resource design:**
  - Bound strictly to `127.0.0.1` with practice credentials (`test`/`test`) and zero real cloud endpoints.
  - Host Docker socket is **never** mounted into emulator containers.
  - Host-managed EC2/Lambda containers run unprivileged with CPU/RAM budgets protecting at least 2 GiB of host memory.
  - Animations pause automatically when the window is hidden (`visibilitychange`) and respect `prefers-reduced-motion: reduce`.

---

## Under the Hood

```mermaid
flowchart LR
    UI["React + Native Shell\n(Cocoa WKWebView / Wails v3)"] -->|IPC Bridge| Go["Go Core (internal/setup)\nSigV4 · Capacity · Ownership"]
    Go -->|Loopback HTTP 127.0.0.1:4566| Floci["Floci AWS 2.7.0\nPersistent Volume · 139 APIs"]
    Go -->|Unprivileged Local Socket| Guest["Isolated Docker Containers\nEC2 Shells · Lambda Local Run"]
```

<p align="center">
  <img src="desktop/frontend/public/onboard-3-hood.jpg" alt="Under the hood: Floci CLI flanked by Docker and Go" width="49%" />
  <img src="desktop/frontend/public/onboard-5-ai.jpg" alt="Upcoming Agentic AI workflows" width="49%" />
</p>

---

## Provider Status

| Provider | Status | Details |
| --- | --- | --- |
| **Amazon Web Services (AWS)** | **Active** | S3, EC2 (+ EBS/VPC/SG/KP/EIP/ENI/LT), Lambda, ECS — see [checklists/aws-services-checklist.md](checklists/aws-services-checklist.md) |
| **Microsoft Azure** | Frozen (Pending) | Tracked in [checklists/azure-services-checklist.md](checklists/azure-services-checklist.md) |
| **Google Cloud (GCP)** | Frozen (Pending) | Tracked in [checklists/gcp-services-checklist.md](checklists/gcp-services-checklist.md) |
| **Oracle Cloud (OCI)** | Frozen (Pending) | Tracked in [checklists/oci-services-checklist.md](checklists/oci-services-checklist.md) |

> Next AWS service on the roadmap: **Amazon EKS** (`eks`).

---

## Quick Start

### macOS (Offline Local Build)

Prerequisites: macOS 13+, Xcode Command Line Tools, Go (see `.go-version`), Node (see `.nvmrc`), `esbuild` in `.tools/bin` or `PATH`, and Docker Desktop or Colima (`vertex` profile).

```sh
# Build and sign bin/Vertex onCloud.app
./scripts/mac-local.sh build

# Launch the app
open "bin/Vertex onCloud.app"
```

### Cross-Platform Wails v3 Build

```sh
# macOS / Linux
./scripts/vertex.sh setup
./scripts/vertex.sh verify
./scripts/vertex.sh build
```

On Windows, run `scripts/vertex.ps1` with the same tasks. See `.github/workflows/native.yml` for SDK prerequisites.

### AWS CLI Against Local Floci

Use **Local connection → Copy AWS CLI command** inside the console, or run:

```sh
(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy
 AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true \
 AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 \
 aws --endpoint-url http://127.0.0.1:4566 --region us-east-1 --no-cli-pager s3api list-buckets)
```

---

## Testing & CI

Automated checks run on every push and pull request via [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (Go vet, Linux/Windows cross-vet, race-enabled Go tests, TypeScript typecheck, Prettier lint, and Node unit tests) and [`.github/workflows/native.yml`](.github/workflows/native.yml).

Run the same suite locally:

```sh
# Go checks
go vet ./...
go vet ./macos
GOOS=linux GOARCH=amd64 go vet ./internal/...
GOOS=windows GOARCH=amd64 go vet ./internal/...
go test -race -v ./...

# Frontend checks
npm run typecheck
npm run lint
npm test
```

Optional isolated Floci persistence smoke test (requires cached pinned image and AWS CLI v2):

```sh
go test -tags flocismoke -run TestPersistence -count=1 -v ./internal/setup
```

---

## Runtime Configuration & Recovery

Configuration lives under `dev.vertex.oncloud/floci` (`~/Library/Application Support` on macOS, `~/.config` on Linux, `%AppData%` on Windows). Managed container `vertex-floci-<ID>` mounts persistent volume `vertex-floci-<ID>-data` at `/app/data`.

| Symptom | Recovery |
| --- | --- |
| Access denied or remote engine | Check `docker context show` and `docker version`. Select a local runtime you control; never make the socket world-writable. |
| Engine stopped or missing | Start Docker Desktop or Colima (`vertex` profile) and retry. |
| Port conflict after creation | Resolve the conflict on the saved loopback port before retrying. |
| S3 or health check failed | Inspect **Local connection → Diagnostics** and container logs; Vertex never mutates external emulators. |

---

## Repository Structure

```text
assets/                  Animated README banner
checklists/              Per-cloud Floci service checklists (AWS, Azure, GCP, OCI)
desktop/frontend/src/    React UI (Onboarding, Provider chooser, Console, S3, EC2, Lambda, ECS)
desktop/frontend/public/ Optimized static logo and onboarding illustrations
internal/setup/          Go backend (Docker detection, SigV4 S3/EC2/Lambda/ECS, capacity guard)
macos/                   Native macOS Cocoa/WKWebView host
scripts/                 Build, icon, and smoke-test scripts
tests/                   Node startup & splash regression tests
.github/workflows/       CI (ci.yml) and native matrix (native.yml)
```

---

## Author

Built by **Yash P. Chokhat** at **Vertex Lab**.

- GitHub: [github.com/yashchokhat/Vertex-onCloud](https://github.com/yashchokhat/Vertex-onCloud)
- LinkedIn: [linkedin.com/in/yāsh](https://www.linkedin.com/in/y%C4%81sh/)
