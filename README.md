<p align="center">
  <img src="assets/readme-banner.svg" alt="Vertex onCloud — Local Cloud Console" width="100%" />
</p>

<p align="center">
  <img src="desktop/frontend/public/vertex-loading.gif" alt="Vertex onCloud animated logo" width="112" height="112" />
</p>

<h1 align="center">Vertex onCloud</h1>

<p align="center">
  A local-first desktop cloud console built by <strong>Yash P. Chokhat</strong> at <strong>Vertex Lab</strong>.<br />
  Practice real AWS workflows on <code>127.0.0.1</code> powered by <strong>Floci CLI</strong>, <strong>Golang</strong>, and <strong>Docker</strong> — zero cloud accounts, zero billing risk.
</p>

<p align="center">
  <a href="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/ci.yml">
    <img src="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/ci.yml/badge.svg" alt="CI" />
  </a>
  <a href="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/native.yml">
    <img src="https://github.com/yashchokhat/Vertex-onCloud/actions/workflows/native.yml/badge.svg" alt="Native Build Matrix" />
  </a>
  <img src="https://img.shields.io/badge/Go-1.27-44eafa?style=flat-square&logo=go&logoColor=060c15" alt="Go 1.27" />
  <img src="https://img.shields.io/badge/Node-24-44eafa?style=flat-square&logo=node.js&logoColor=060c15" alt="Node 24" />
  <img src="https://img.shields.io/badge/Floci-2.7.0-44eafa?style=flat-square&logo=docker&logoColor=060c15" alt="Floci 2.7.0" />
  <img src="https://img.shields.io/badge/Services-139%20AWS%20APIs-0d1c2e?style=flat-square" alt="139 AWS APIs" />
  <img src="https://img.shields.io/badge/Cost-%240%20Local-0d1c2e?style=flat-square" alt="$0 Local" />
</p>

---

## Table of Contents

- [Why Vertex onCloud](#why-vertex-oncloud)
- [Under the Hood](#under-the-hood)
- [Implemented AWS Services](#implemented-aws-services)
- [Cloud Provider Roadmap](#cloud-provider-roadmap)
- [Security & Resource Guarantees](#security--resource-guarantees)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Using AWS CLI with Local Floci](#using-aws-cli-with-local-floci)
- [Testing & CI](#testing--ci)
- [Runtime Configuration & Troubleshooting](#runtime-configuration--troubleshooting)
- [Repository Structure](#repository-structure)
- [Upcoming: Agentic AI](#upcoming-agentic-ai)
- [Author](#author)

---

## Why Vertex onCloud

Learning and prototyping cloud infrastructure should not require credit cards, IAM accidents, or surprise bills. **Vertex onCloud** brings a focused, AWS-inspired desktop management console straight to your computer:

- **Genuine API calls** — Every button signs real AWS SigV4 requests against [Floci AWS `2.7.0`](https://github.com/floci-io/floci/releases/tag/2.7.0) on loopback `127.0.0.1:4566` with persistent storage.
- **Native desktop ergonomics** — Disables browser right-click menus and image ghost-dragging while preserving text selection inside code editors, `<code>`, `<pre>`, and form inputs.
- **Direct-to-console flow** — Animated neon splash, 5-slide first-run onboarding (shown once; replayable anytime), silent OS-aware environment verification (skipped completely when everything is ready), and instant launch into AWS.
- **Low resource footprint** — Animations pause automatically when the window is hidden (`visibilitychange`), status polling backs off cleanly, and `prefers-reduced-motion: reduce` is respected throughout.

---

## Under the Hood

<p align="center">
  <img src="desktop/frontend/public/onboard-3-hood.jpg" alt="Vertex Engine architecture: Floci CLI under the hood, flanked by Docker and Golang" width="88%" />
</p>

```mermaid
flowchart LR
    UI["Native Desktop Shell\n(Cocoa WKWebView / Wails v3)\nReact + TypeScript"] -->|Typed IPC Bridge| Go["Go Core (internal/setup)\nSigV4 · Capacity Guard · Env Check"]
    Go -->|Loopback 127.0.0.1:4566| Floci["Floci AWS 2.7.0\nPersistent Volume · 139 APIs"]
    Go -->|Unprivileged Local Socket| Guest["Isolated Docker Containers\nEC2 Shells · Lambda Local Run"]
```

- **Floci CLI** emulates **139 AWS service APIs** locally with persistent disk storage at `/app/data`.
- **Golang** orchestrates Docker Engine detection, SigV4 request signing, host RAM admission control, safe cleanup, and native Terminal hand-offs.
- **Docker** runs the pinned Floci container plus isolated, unprivileged Linux containers for EC2 shells and Lambda local invocations.

---

## Implemented AWS Services

### Amazon S3 (`s3`)
- General-purpose bucket list (search, sort, pagination, single-select) and creation with **Copy settings** and inline validation.
- Editable tabs for **Objects**, **Properties** (encryption metadata, static website hosting, transfer acceleration, requester pays), **Permissions** (Block Public Access, Object Ownership, Bucket Policy JSON, CORS JSON), **Metrics** (observed storage + request filter CRUD), **Management** (lifecycle rules CRUD), and **Access Points** (`s3control`).
- Object browser with folder breadcrumbs, versions/delete markers, **Actions** modal (copy, rename/move, object tags, URI/CLI copy), safe delete phrases, bounded safe preview, drag-and-drop upload from Finder, and automatic `301 PermanentRedirect` region resolution.

### Amazon EC2 (`ec2`)
- **EC2 Dashboard** with live clickable resource counts and host RAM admission headroom meter.
- **Launch Wizard** (7 sections + sticky summary): OS Quick Start cards, AMI ↔ instance-type architecture matching, EBS storage types (`gp3`/`gp2`/`io1`/`io2`/`st1`/`sc1`/`standard`), inline Key Pair creation (`0600` native save dialog), IMDSv2 options, Termination protection, and User Data.
- **Instances & Detail Console**: sortable table with status dots, Start/Stop/Reboot/Terminate lifecycle controls, Tag Manager, stopped-only instance type & User Data editors, and **Connect in Terminal** launching an isolated Amazon Linux 2023 shell (`bash -l` with `dnf`).
- **Supporting Resource Tables (full CRUD)**:
  - **EBS Volumes** (create, attach, detach, delete, create snapshot)
  - **EBS Snapshots** (list, create from volume, delete)
  - **VPCs & Subnets** (create, delete)
  - **Security Groups** (create, delete, authorize & revoke inbound rules including `tcp`/`udp`/`icmp`/`-1`)
  - **Key Pairs** (create, delete)
  - **Elastic IPs** (allocate, associate, disassociate, release)
  - **Network Interfaces (ENIs)** (create, delete)
  - **Launch Templates** (create with arch-matched instance types, delete)

### AWS Lambda (`lambda`)
- Function dashboard, list, create/delete, and in-memory zip deployment.
- **Code** dark editor with live `UpdateFunctionCode` deploy.
- **Test** tab with event presets, `RequestResponse`/`Event`/`DryRun` invoke, decoded logs, plus **Run locally** (`--network none` Docker container) and **Open in Terminal**.
- **Configuration** sub-nav: General & ephemeral `/tmp` storage, Environment variables CRUD, Function URL + CORS, Reserved Concurrency, Resource-based Permissions policy CRUD, Tags, **Versions**, and **Aliases**.

### Amazon ECS (`ecs`)
- Clusters list (create/delete with confirmation, Copy ARN/CLI).
- Cluster detail view with **Services** (create/scale/delete) and **Tasks** (run/stop).
- **Task definitions** (register container image, CPU/memory, port, network mode; deregister).

Full per-service tracking: [checklists/aws-services-checklist.md](checklists/aws-services-checklist.md) *(next planned service: **Amazon EKS**)*.

---

## Cloud Provider Roadmap

<p align="center">
  <img src="desktop/frontend/public/onboard-4-platform.jpg" alt="Multi-platform support: Linux, macOS, and Windows" width="82%" />
</p>

| Provider | Status | Checklist |
| --- | --- | --- |
| **Amazon Web Services (AWS)** | **Active** | [aws-services-checklist.md](checklists/aws-services-checklist.md) (139 Floci APIs) |
| **Microsoft Azure** | Frozen · Pending | [azure-services-checklist.md](checklists/azure-services-checklist.md) |
| **Google Cloud (GCP)** | Frozen · Pending | [gcp-services-checklist.md](checklists/gcp-services-checklist.md) |
| **Oracle Cloud (OCI)** | Frozen · Pending | [oci-services-checklist.md](checklists/oci-services-checklist.md) |

---

## Security & Resource Guarantees

| Control | How Vertex Enforces It |
| --- | --- |
| **Loopback-only binding** | All emulator traffic is restricted to `127.0.0.1` (default port `4566`); remote Docker hosts are rejected. |
| **Zero Docker socket in Floci** | The host Docker socket is **never** mounted into the Floci container. |
| **Host RAM protection** | EC2/Lambda local launches reserve at least **2 GiB** of host available memory and cap budgets via `CapacityTracker`. |
| **Practice credentials only** | Dummy `test`/`test` credentials with `AWS_EC2_METADATA_DISABLED=true` and `AWS_CONFIG_FILE=/dev/null`. |
| **Safe external links** | Only user-clicked `https://` links open in the default OS browser; WKWebView rejects arbitrary navigation. |
| **Native app isolation** | Right-click web menus and element drag-out are disabled; Finder → S3 file drop uploads remain enabled. |

---

## Prerequisites

After onboarding completes, Vertex automatically probes your system. **If everything required is ready, no extra setup page is shown.** If anything is missing, Vertex displays OS-specific direct download buttons and copyable commands:

| OS | Docker Runtime (Required) | AWS CLI v2 (Optional) |
| --- | --- | --- |
| **macOS** (Apple Silicon / Intel) | [Docker Desktop `.dmg`](https://docs.docker.com/desktop/setup/install/mac-install/) or `brew install colima docker && colima start vertex` | `brew install awscli` / [`.pkg`](https://awscli.amazonaws.com/AWSCLIV2.pkg) |
| **Windows** (x64 / ARM64) | [Docker Desktop `.exe`](https://docs.docker.com/desktop/setup/install/windows-install/) or `winget install -e --id Docker.DockerDesktop` | `winget install -e --id Amazon.AWSCLI` / [`.msi`](https://awscli.amazonaws.com/AWSCLIV2.msi) |
| **Linux** (amd64 / arm64) | [Docker Engine guide](https://docs.docker.com/engine/install/) (`Engine 28+` recommended) | [AWS CLI Linux zip](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) |

---

## Quick Start

### macOS Local Build (Offline-Ready)

Requires macOS 13+, Xcode Command Line Tools, Go (`.go-version`), Node (`.nvmrc`), `esbuild` in `.tools/bin` or `PATH`, and a running local Docker runtime.

```sh
# Build and ad-hoc sign bin/Vertex onCloud.app
./scripts/mac-local.sh build

# Launch
open "bin/Vertex onCloud.app"
```

### Cross-Platform Wails v3 Build

```sh
# macOS / Linux
./scripts/vertex.sh setup
./scripts/vertex.sh verify
./scripts/vertex.sh build
```

On Windows, run `scripts/vertex.ps1` with the same tasks. Use Docker Desktop in Linux container mode with the Docker CLI on PATH. EC2 and Lambda open the Docker CLI in a separate console.

On Linux, install the Docker CLI and a terminal such as GNOME Terminal, Konsole or xterm for interactive shells. The app supports local Unix sockets including rootless Docker. See [`.github/workflows/native.yml`](.github/workflows/native.yml) for GTK4/WebKitGTK and WebView2 SDK requirements.

---

## Using AWS CLI with Local Floci

Click **Local → Local connection → Copy AWS CLI command** inside the app, or run:

```sh
(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy
 AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true \
 AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 \
 aws --endpoint-url http://127.0.0.1:4566 --region us-east-1 --no-cli-pager s3api list-buckets)
```

---

## Testing & CI

Continuous integration runs on every push and pull request:
- [`.github/workflows/ci.yml`](.github/workflows/ci.yml) — `go vet ./...`, Linux/Windows cross-vet on `./internal/...`, `go vet ./macos`, `go test -race -v ./...`, `npm ci`, `npm run typecheck`, `npm run lint` (Prettier), and `npm test`.
- [`.github/workflows/native.yml`](.github/workflows/native.yml) — Full native Wails build matrix across macOS, Ubuntu, and Windows.

Run locally:

```sh
# Go verification
go vet ./...
go vet ./macos
GOOS=linux GOARCH=amd64 go vet ./internal/...
GOOS=windows GOARCH=amd64 go vet ./internal/...
go test -race -v ./...

# Frontend verification
npm run typecheck
npm run lint
npm test
```

Optional isolated Floci persistence smoke test (requires cached pinned image and AWS CLI v2):

```sh
go test -tags flocismoke -run TestPersistence -count=1 -v ./internal/setup
```

---

## Runtime Configuration & Troubleshooting

Configuration is stored under `dev.vertex.oncloud/floci` (`~/Library/Application Support` on macOS, `~/.config` on Linux, `%AppData%` on Windows). Managed container `vertex-floci-<ID>` mounts persistent volume `vertex-floci-<ID>-data` at `/app/data`.

| Symptom | Fix |
| --- | --- |
| **Docker stopped or access denied** | Check `docker context show` and start Docker Desktop or Colima (`vertex` profile). Never make the Docker socket world-writable. |
| **Port `4566` already in use** | Vertex proposes a free loopback port up to `4589` on first creation; for an existing stack, free its saved port before retrying. |
| **S3 or health check fails** | Open **Local → Local connection → Diagnostics** and inspect container logs; Vertex never modifies external emulators. |
| **Re-run environment check** | Click **Check environment** below the provider cards anytime. |

---

## Repository Structure

```text
assets/                  Animated README banner SVG
checklists/              Floci service checklists (AWS, Azure, GCP, OCI)
desktop/frontend/src/    React UI (Onboarding, EnvCheck, Console, S3, EC2, Lambda, ECS)
desktop/frontend/public/ App logo, neon loading GIF, and onboarding illustrations
internal/setup/          Go backend (Docker, env check, SigV4 S3/EC2/Lambda/ECS, capacity guard)
macos/                   Native macOS Cocoa/WKWebView host
scripts/                 Build, icon generation, and smoke-test scripts
tests/                   Node startup & splash regression tests
.github/workflows/       CI (ci.yml) and native matrix (native.yml)
```

---

## Upcoming: Agentic AI

<p align="center">
  <img src="desktop/frontend/public/onboard-5-ai.jpg" alt="Upcoming Agentic AI: relax while local-safe AI agents inspect and orchestrate workloads" width="82%" />
</p>

Planned next: **approval-gated local cloud agents** that inspect VPCs, security group rules, IAM policies, S3 permissions, and container/Lambda logs right inside Vertex onCloud — keeping every destructive action behind explicit human confirmation.

---

## Author

Built by **Yash P. Chokhat** at **Vertex Lab**.

- **GitHub:** [github.com/yashchokhat/Vertex-onCloud](https://github.com/yashchokhat/Vertex-onCloud)
- **LinkedIn:** [linkedin.com/in/yāsh](https://www.linkedin.com/in/y%C4%81sh/)
