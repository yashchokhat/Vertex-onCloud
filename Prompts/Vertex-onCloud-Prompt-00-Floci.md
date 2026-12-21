# Vertex onCloud | Prompt 00 — Reset the app and build Floci Auto Setup

Work in the existing Vertex onCloud repository as the lead Go and desktop engineer. **Implement Prompt 00 now.** Replace the old cloud simulator with a native desktop GUI for Floci AWS. Keep the existing animated loading screen exactly as it looks today. Build the first-run setup, background installer and working connection screen. Integrate through Floci’s documented local APIs and leave upstream Floci unchanged. Run the checks, build the native app and launch it where supported.

This starts a new series. It supersedes earlier Vertex prompts that required a custom engine, excluded Floci or prohibited user-initiated installation. **Floci owns the emulated cloud resources. Vertex owns the desktop experience and local setup.** Users need no AWS account, payment card or real AWS credentials.

## 1. Deliver this first-run experience

1. I open Vertex onCloud on my Mac mini M4, Fedora laptop or Windows PC. The original V/cloud animation appears immediately, even with Docker missing and the network offline.
2. While it plays, Vertex checks my computer, Docker and Floci. As soon as the splash finishes, I see the results or the checks still running. A slow engine never holds the splash open.
3. If setup is needed, I see what is installed, what is missing, what will change and a single primary button labeled **Auto Setup**. I click once. The app installs missing supported components, starts the local runtime, downloads Floci if needed and verifies the connection. I can minimize the window and watch real progress when I return.
4. If my operating system needs a decision, Vertex tells me exactly what to do and resumes after approval. If I decline, I can retry later.
5. I see **Your local cloud is ready** with the actual endpoint, Floci version and a successful S3 check. On the next launch, Vertex reconnects to the same environment without downloading or duplicating anything.

## 2. Reset the old implementation safely

- Inspect repository instructions, Git status, the actual startup path, splash assets, build scripts and platform packaging. Capture a baseline splash screenshot or visual fixture. Record existing failures separately. If this is only a folder of prompts, locate the real app before editing.
- Make the reset recoverable. Record the current Git commit, preserve staged, unstaged and untracked source changes in the affected paths in a private local backup outside the build tree, and verify recovery before deleting those paths. Keep secrets and runtime data out of Git. Preserve unrelated user edits. If the repository has no Git history, use a verified local source snapshot. Never run a blanket clean, hard reset or repository-wide delete.
- Remove the old dashboard, routes, mock data, custom cloud services, `vertexd`, legacy Vertex CLI, workspace engine, simulator storage code and schema migrations, bindings, obsolete tests and dependencies that only serve the old implementation. Remove their build and startup references. Update stale documentation. Do this once in the repository. Never ship source cleanup or a data reset as an app startup task.
- Retain the original splash, animation timings, cyan logo, background, reduced-motion behavior, first-frame HTML/CSS, icons and minimal native shell and build infrastructure. Retain the app identity, license and packaging. Rebuild all post-splash screens for this milestone.
- Leave user files, existing databases on disk, credentials, Docker resources and other installations untouched. Do not uninstall background services or reset Floci data. If an old service occupies a port, report the conflict. Never push or publish.

## 3. Keep the application small

Use the repository's compatible pinned **Go + Wails v3 + React + strict TypeScript + Vite + Cloudscape** stack. Embed production assets. Do not reinitialize the project or introduce a replacement cloud daemon.

| Component | Responsibility |
| --- | --- |
| React and Cloudscape | Render the setup screen, progress, recovery actions and connection details. |
| Go setup coordinator | Run checks, calculate missing steps, enforce one active job, emit progress and resume safely. |
| OS adapters | Discover and install a local runtime using supported platform tools. |
| Docker Engine client | Inspect, pull, create, start and inspect the managed Floci container using structured calls. |
| Floci client | Check readiness, read capabilities and verify a local AWS API call. |

Expose narrow typed Wails methods such as `CheckSystem`, `GetSetupPlan`, `StartSetup(planID)`, `GetSetupStatus`, `CancelSetup` and `TestConnection`. Generate bindings. Keep filesystem access, executable selection and network targets in Go. Never expose arbitrary shell commands, installer URLs or Docker arguments to the webview.

## 4. Run a read-only check on every launch

Paint the splash before scheduling probes. Preserve its existing 1,200 ms minimum if present. Use bounded, cancellable background checks and show pending items in the setup view. Do not install software, start stopped processes or contact a registry during discovery.

| Check | Required behavior |
| --- | --- |
| Device | Detect OS, architecture, available memory, CPU count, writable config path and free disk. Check relevant virtualization or WSL prerequisites only when needed. Display unavailable readings honestly. |
| Docker | Distinguish missing software, stopped engine, denied access, remote context, incompatible engine and Windows container mode. Verify the actual server, Linux container support and architecture. A CLI executable alone proves nothing about server health. |
| Floci | Look for the saved endpoint, labeled managed container, local image, persistent volume and an existing listener on loopback port 4566. Distinguish absent, stopped, starting, healthy, incompatible and occupied. |
| Optional tools | AWS CLI is optional for this GUI. Check Compose v2 only for a path that uses Compose. The direct Engine API path must work without a host AWS CLI, Compose, Java, Node.js or a development server. |

Use the selected local Unix socket or Windows named pipe. Reject remote Docker hosts and do not switch the user's global Docker context. Check the selected Floci release's Docker minimum. For managed port publishing use Docker Engine 28+ or a verified equivalent isolation fix. Explain an older version and offer an upgrade path before changing an existing installation.

**Choose the shortest valid path.**

- A previously selected healthy local Floci goes straight to the connection screen after verification.
- For a compatible existing Floci outside Vertex, offer **Connect existing**. Show the endpoint and mark it externally managed. This path can work without Docker installed locally. Never take ownership, stop it, replace it or assume it persists data.
- If a managed container is stopped, offer **Start Floci**. Reuse existing compatible components. When several prerequisites are missing, **Auto Setup** handles the whole sequence.
- When another application owns port 4566, leave it running. Offer a free loopback port, use the actual Docker binding and remember it. Never identify Floci by an open port alone.

## 5. Implement real background installation

Before the button is pressed, show the proposed packages, source, install location, storage impact when known, and any expected OS prompts. Start only the displayed plan after **Auto Setup**. Recheck before each action and skip completed steps. If a new privileged step or runtime replacement becomes necessary, show the changed plan first.

| Platform | Installation path |
| --- | --- |
| macOS, Apple Silicon and Intel | Reuse Docker Desktop or an existing local Colima Docker engine. When missing, support a verified official Docker Desktop installer matching the CPU. Offer Colima with an existing Homebrew installation as an alternative. Use a dedicated Colima profile without changing the active context. Install only the selected runtime. |
| Windows | Detect Linux container support and WSL 2 readiness. Use the official architecture-matched, signed Docker Desktop installer in a supported mode. Surface Windows feature activation, UAC, first-launch terms and required restarts. Resume by rechecking after the user returns. |
| Linux | Support Fedora and Ubuntu first. Detect the distribution and version, use the appropriate official signed Docker package repository and native authorization flow, then start and verify the engine. Respect working rootless engines. For conflicting packages or unsupported distributions, show the specific manual steps and **Check again**. |

- Implement working adapters on supported paths. A button that only opens documentation is insufficient. Use trusted package managers or official downloads with verified signatures or trusted checksums. Never pipe remote scripts to a shell, store admin passwords, bypass OS prompts, accept agreements for the user, silently remove packages, change group membership or relax socket permissions.
- For setup downloads, distinguish external package and registry traffic from local cloud traffic. Work offline when required files are cached. Otherwise show the missing download and offer a retry. Keep the GUI unprivileged. Restrict elevation to the required installer operation. Do not install Docker on the development machine simply to test the installer. Use isolated clean test environments for system-changing tests.
- Run the job in Go, outside the UI thread. Show the current operation, elapsed time, real byte progress when available and sanitized expandable logs. Use indeterminate progress for unknown totals. Provide **Cancel**, **Retry** and **Copy diagnostics**. Cancellation during an uninterruptible installer stops subsequent steps at the next safe point.
- Prevent overlapping runs across double-clicks and app instances. Store only minimal per-user nonsecret state atomically. On relaunch reconcile with actual system state. Never replay an installer blindly. Closing the window during setup must offer a clear choice to keep it running minimized or stop safely.

## 6. Start and verify Floci AWS

1. Select a published, tested stable `floci/floci` release. Start evaluation with `2.7.0`. Verify the actual tag, supported CPU and image digest against the upstream release before pinning them in project configuration. Use the matching Linux ARM64 or AMD64 image. Never invent a digest or ship a floating `latest` tag. Reuse the matching cached image offline.
2. Create a uniquely labeled Vertex-managed container and named data volume for this installation. Verify ownership before reuse. Mount the volume at `/app/data`, set `FLOCI_STORAGE_MODE=persistent` and `FLOCI_STORAGE_PERSISTENT_PATH=/app/data`. Keep the volume on stop, repair and app exit.
3. Publish only `127.0.0.1:<selected-port>:4566`, preferring host port `4566`. Inspect the effective binding. Do not enable privileged mode, host networking, Docker socket mounting or broad host filesystem access. Leave Docker-dependent child workloads such as EC2 out of this milestone.
4. Poll `GET /_floci/health` for HTTP 200, `status == "UP"` and `cloud == "aws"`. Inspect `GET /_floci/info` for version and capabilities where supported. Wait for `GET /_floci/init` to report `completed.ready == true` on the pinned release. Use bounded backoff, a deadline and actionable failure states.
5. Use AWS SDK for Go v2 to call **S3 ListBuckets** with an explicit local endpoint, path-style addressing, fixed dummy credentials and default practice region `ap-south-1`. An empty successful result passes. Restrict transport to the selected loopback host and port, disable proxy inheritance and reject redirects or endpoint changes. Do not load real credentials, profiles or instance metadata. Never fall back to AWS.
6. Show **Ready** only after those checks succeed. For an external Floci, verify identity and S3 without imposing the managed image pin. Report unavailable optional metadata as unknown. Distinguish a healthy Floci process with a denied or disabled S3 operation from an unavailable runtime. Never overwrite an external instance's permissions to make a check pass.

## 7. Design the two screens

**Set up your local cloud** — Use the existing dark navy background, white text, cyan accents and Vertex logo. In one compact panel show the device summary and rows for Docker Engine, Floci AWS, local storage and connection. Give each row a text status, short explanation and one relevant action. Place **Auto Setup** above the fold. Hide technical logs until requested. Support keyboard navigation, readable contrast, focus management, screen-reader status announcements and reduced motion.

**Your local cloud is ready** — Show a green **Local** indicator, runtime ownership, Floci version, actual endpoint with **Copy**, practice region, storage mode and last successful check. Include **Test connection** and **Copy AWS CLI command**. Generate a shell-appropriate example using temporary dummy credentials and the actual endpoint. Keep the command scoped to a subprocess or subshell. Do not touch global AWS configuration. Verify the example against the same S3 result where the CLI is available. If Floci disconnects, replace stale success with a reconnect action.

## 8. Prove it works and stop

- [ ] Compare the original and rebuilt splash at first paint. Verify offline launch, missing Docker, slow discovery, broken bindings and reduced motion. No blank frame or endless spinner.
- [ ] Test fresh setup, an installed but stopped engine, a denied permission, a failed download, insufficient disk, interrupted setup, cancellation, duplicate clicks, occupied ports and an existing external Floci. Demonstrate recovery without destructive cleanup.
- [ ] Run a live managed Floci test when Docker is available. Create a uniquely named test bucket and object in an isolated test environment, restart the container, read back the same bytes and clean up only the test resources. Reopen Vertex offline and verify the same volume and endpoint with no duplicate pull or container.
- [ ] Test that a missing endpoint, remote context, redirect, wrong emulator, AWS profile on the host or malformed response cannot send a cloud request outside the selected local endpoint. Verify no shell profile or global Docker setting changed.
- [ ] Run Go formatting, vet, tests and race checks where supported, frontend type checks and tests, then build and launch the packaged native app with Vite stopped. Add a macOS, Linux and Windows CI matrix. Separate real runs from simulated tests and untested platforms.
- [ ] Update the README with installation, manual recovery, data location, version pin, local CLI example and Floci attribution. Report removed components, preserved files, recovery location, build path, commands run, observed results and remaining blockers.

**Stop after Prompt 00.** Do not build IAM, VPC, security group, EC2 or S3 management pages yet. The deliverable is the preserved splash followed by working Auto Setup and a verified local Floci connection.

## Official implementation references

- [Floci installation](https://floci.io/floci/getting-started/installation/), [release images](https://floci.io/floci/configuration/docker-images/) and [release 2.7.0](https://github.com/floci-io/floci/releases/tag/2.7.0)
- [Floci control endpoints](https://floci.io/floci/configuration/endpoints/), [persistent storage](https://floci.io/floci/configuration/storage/) and [console integration](https://floci.io/floci/ui/console-contract/)
- [Docker Desktop for Mac](https://docs.docker.com/desktop/setup/install/mac-install/), [Colima](https://github.com/abiosoft/colima) and [Docker Desktop for Windows](https://docs.docker.com/desktop/setup/install/windows-install/)
- [Docker Engine for Fedora](https://docs.docker.com/engine/install/fedora/), [Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [port publishing](https://docs.docker.com/engine/network/port-publishing/) and [daemon security](https://docs.docker.com/engine/security/)
