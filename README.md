# Vertex onCloud · Floci AWS setup

Open **bin/Vertex onCloud.app** on this Mac. After the original 1.2-second splash, review the detected engine, proposed downloads, storage and loopback address. Choose **Auto Setup**, **Start Floci** or **Connect existing** as offered. Installation runs in the background. Complete any OS authorization or Docker Desktop terms yourself. If a restart is needed, reopen Vertex and recheck. No installer runs on launch.

Vertex provides the desktop and setup experience. [Floci AWS](https://github.com/floci-io/floci/releases/tag/2.7.0) provides local AWS emulation. No AWS account, payment card, real credentials, host Java, Compose or host AWS CLI is required. This build stops at connection verification. The previous simulator, workspace database code, CLI, daemon, service consoles and Compose preview have been retired. Existing user data is not migrated or removed.

## What runs locally

- The Go coordinator in `internal/setup` communicates with Docker Engine over a local Unix socket or Windows named pipe. The app reads the selected context without changing it. Remote hosts are rejected. The local [Floci image](https://floci.io/floci/configuration/docker-images/) needs Docker 23 or newer for zstd. Vertex requires **Engine 28+**, Linux ARM64 or AMD64 for [loopback publishing](https://docs.docker.com/engine/network/port-publishing/).
- The [Docker Hub index for 2.7.0](https://hub.docker.com/layers/floci/floci/2.7.0/images/sha256-c5185559dce01b41dc416593aa3deb2405832744ad9b87cefad2800508f47d3a) is pinned to `floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687`. When cached, it can start without a registry request. Setup downloads use external package sources and Docker Hub. Local checks run against the selected 127.0.0.1 port only.
- Managed container `vertex-floci-<ID>` publishes 127.0.0.1:4566 by default. If occupied at first creation, another free port up to 4589 is proposed. Named volume `vertex-floci-<ID>-data` is mounted at /app/data with FLOCI_STORAGE_MODE=persistent and FLOCI_STORAGE_PERSISTENT_PATH=/app/data. Both resources carry the same dev.vertex.oncloud.installation label. No Docker socket is mounted into Floci. Closing Vertex leaves Floci and its data in place.
- The [control endpoints](https://floci.io/floci/configuration/endpoints/) verify AWS identity, health, available metadata and managed initialization. A signed S3 ListBuckets request using dummy credentials in ap-south-1 must also succeed, even if no buckets exist. Ready connections are rechecked every 15 seconds. External Floci instances on 4566 stay externally managed and their storage guarantees are unknown.

## Recovery

Configuration lives in `dev.vertex.oncloud/floci` under the user config directory (macOS ~/Library/Application Support, Linux XDG_CONFIG_HOME or ~/.config, Windows %AppData%). Keep connection.json with its installation ID, selected runtime profile, external flag and port. The empty setup.lock file uses an OS lock released on exit. A cached Docker Desktop installer may also be present. Credentials and service data do not belong here.

| Symptom | Recovery |
| --- | --- |
| Access denied or remote engine | Check docker context show and docker version from the same account. Select a local runtime you control. Prefer rootless Docker on Linux if socket access is restricted. Do not make the socket world-writable. |
| Engine stopped or missing | Use the displayed plan. [Docker Desktop on Mac](https://docs.docker.com/desktop/setup/install/mac-install/) may request administrator authorization. With existing Homebrew, a dedicated [Colima](https://github.com/abiosoft/colima) profile named vertex is available. On [Windows](https://docs.docker.com/desktop/setup/install/windows-install/) enable virtualization, update WSL 2, use Linux containers and restart as prompted. |
| Linux packages conflict | Inspect installed packages before following Docker's [Ubuntu](https://docs.docker.com/engine/install/ubuntu/) or [Fedora](https://docs.docker.com/engine/install/fedora/) guide. The automated path requires polkit and native package tools. On Ubuntu install curl and GnuPG first. No group membership is changed. |
| Port blocked after creation | Leave other applications intact. Resolve the conflict on the saved port before retrying. A stopped managed instance reuses its binding. |
| Download interrupted | Check internet access and free space, then retry. Reopen after cancellation to refresh actual state. An active OS installer may finish before cancellation takes effect. |
| Health or S3 failed | Check Docker logs, local S3 service settings and the selected port. Start an external emulator yourself. Vertex does not change external permissions or call reset. |
| Ownership mismatch | Compare the ID and labels before any manual repairs. Keep the volume. Restore the original connection.json from your own backup if necessary. |

Use **Copy AWS CLI command** on the connection screen for the current endpoint. This POSIX example uses only temporary local settings.

```sh
(unset AWS_PROFILE AWS_SESSION_TOKEN AWS_DEFAULT_PROFILE HTTP_PROXY HTTPS_PROXY http_proxy https_proxy
 AWS_CONFIG_FILE=/dev/null AWS_SHARED_CREDENTIALS_FILE=/dev/null AWS_EC2_METADATA_DISABLED=true AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test NO_PROXY=127.0.0.1 aws --endpoint-url http://127.0.0.1:4566 --region ap-south-1 --no-cli-pager s3api list-buckets)
```

## Development

Use the Go and Node versions in .go-version and .nvmrc. The Wails v3 desktop module embeds Vite production assets, uses React, Cloudscape and AWS SDK for Go v2, and generates TypeScript bindings during setup. Use Xcode Command Line Tools on macOS, WebView2 on Windows or GTK4 and WebKitGTK 6 development headers on Linux.

```sh
./scripts/vertex.sh setup
./scripts/vertex.sh verify
./scripts/vertex.sh build
```

Windows uses scripts/vertex.ps1 with the same tasks. The three-platform workflow is in .github/workflows/native.yml. The Wails build requires dependency downloads on a clean machine. Generated bindings and the desktop dependency lockfiles have not been verified in this offline checkout.

The existing offline macOS host uses Cocoa/WebKit with the same React panel, local esbuild and Go coordinator. It signs the fixed ListBuckets request directly when the SDK is unavailable. With the root dependencies and esbuild already available, run the following from the project root.

```sh
go test ./...
go vet ./...
go test -race ./...
npm run typecheck
npm run lint
npm test
./scripts/mac-local.sh build
open "bin/Vertex onCloud.app"
```

For an isolated integration test with the image cached and AWS CLI v2 installed, use `go test -tags flocismoke -run TestPersistence -count=1 -v ./internal/setup` on macOS or build the separate test app with `./scripts/mac-smoke.sh`. The test creates its own installation, loopback port, volume, bucket and object, stops and starts its container, checks the same ID and bytes and removes only its own resources. Keep the test app open until cleanup finishes.

## Local verification record

The original root Go tests and TypeScript check passed before the reset. This checkout had no Git metadata. A private archive of 113 files was extracted and verified byte-for-byte before source removal. To inspect it, extract into a **new empty folder** using `tar -xzf .recovery/before-floci.tar.gz -C /path/to/empty-folder`. Its SHA-256 is `d9b994db218218748eab69f3280ba96ff46dc49fba2079510b86da1a7d63bd98`. Dependencies, credentials and live databases are outside the archive.

On Apple Silicon the packaged offline host discovered Docker 29.2.0, pulled the pinned ARM64 image, reached Ready on port 4566 and reconnected after a desktop relaunch. Two isolated AWS CLI persistence tests passed, including cleanup. Splash source and image hashes matched the original. Root tests, race checks, vet, frontend checks and cross-compilation of the setup package for Windows and Linux passed.

Permission failures, incompatible versions, malformed responses, redirects, disabled S3, port selection, cancellation, lock contention, disk limits and failed pulls have simulated coverage. Clean runtime installations, OS approval flows, an actual network-disabled relaunch, the full Wails/SDK build and non-Mac native windows remain unverified. No global Docker settings or shell profiles are edited by Vertex.
