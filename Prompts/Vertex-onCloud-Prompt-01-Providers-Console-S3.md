# Vertex onCloud | Prompt 01 — Choose a provider, open its console, build Amazon S3

Work directly in the existing Vertex onCloud repository as the lead desktop engineer and UI designer. **Implement this milestone now.** Continue from the Floci edition of Prompt 00. Inspect the repository, implement the screens and integrations, run tests, build the packaged app and launch it where supported. Do not repeat the reset from Prompt 00.

**Every time I open Vertex onCloud, show the original splash, then exactly three provider choices.** I choose AWS, Microsoft Azure or Google Cloud. Open that provider’s local console as soon as its own Floci stack is ready. Build one service end to end in this milestone, **Amazon S3**.

## 1. Make the opening flow unambiguous

| When | What I see and what happens |
| --- | --- |
| I launch the app for the first time | The original animated V/cloud splash, then **Choose a cloud provider**. |
| I reopen after using S3, including after a crash or restart | The same three choices. Nothing is preselected. The last provider, restored route or saved connection cannot skip this screen. |
| I select a healthy provider | Open its console home in the same native window. No second selection, login, success screen or extra Continue button. |
| I select a provider with a stopped Vertex-managed stack | Start just that previously configured stack, show brief connection progress if needed, verify it and open its console automatically. Respect an explicit manual-stop preference. |
| I select a provider that needs installation | Show Prompt 00’s checks and **Auto Setup** for that provider only. After successful setup, open its console automatically. |
| I select a provider whose setup fails | Keep the selected name and failed step visible. Offer **Retry**, **View details** and **Back to providers**. The other two choices remain usable. |
| I choose **Switch provider** in a console | Return to the same three choices. Keep all persistent data. Warn about unfinished transfers or unsaved forms before leaving. |

Restoring a minimized window keeps the active task in place. A freshly opened main window after closing the previous one starts at the chooser, even if the native process stayed alive. Replace the previous launch-to-ready shortcut with this chooser-first route. Retain its diagnostics under **Local connection**.

## 2. Design the provider chooser

Keep the splash’s first frame, timing, animation, original cyan V/cloud mark and reduced-motion behavior. Keep Go, Wails v3, React, strict TypeScript, Vite and Cloudscape. Preserve native window controls, offline assets and the existing build process.

- Use the original deep navy backdrop. Center a compact Vertex onCloud lockup above the heading **Choose a cloud provider** and the single line **Practice locally on this computer.** Keep the screen free of console navigation, marketing copy, setup logs and hardware charts.
- Put exactly three equal, fully clickable cards in one centered row, ordered **AWS**, **Microsoft Azure**, **Google Cloud**. Use an approximately 920 px content width, 20 px gaps and cards around 200 px high at 1440 × 900. Use consistent icon footprints, aligned baselines, restrained borders and a visible focus ring. At narrow widths reflow without clipping.
- Use recognizable provider marks from appropriate local assets. Keep Vertex as the application identity. Each card shows the provider name, one short line of context, a small local status and a forward arrow. Use **Ready**, **Stopped**, **Setup required** or **Checking** only when supported by evidence. Use a neutral **Check on open** otherwise.
- All three options are real buttons. Support Tab, Enter, Space and visible pressed feedback. A hover or focus change must never start Docker. Do not add a fourth card, an emulator chooser, a default-provider checkbox or a bypass shortcut.
- Start read-only lightweight checks after the first paint. The cards stay usable while checks finish. A slow or absent Docker engine cannot block the chooser. Never download, create or start all three stacks at launch.

## 3. Route each choice to its own local Floci stack

Extend the Prompt 00 setup coordinator. Preserve the existing AWS installation, endpoint, ownership labels and volume through an idempotent configuration migration. Keep its installer, native approval flow, resumable setup and external connection option. Never create a second AWS installation during migration.

| Card | Floci image repository | Internal port | Expected cloud ID | Console context |
| --- | --- | --- | --- | --- |
| AWS | `floci/floci` | 4566 | `aws` | Account and practice region |
| Microsoft Azure | `floci/floci-az` | 4577 | `az` | Subscription, tenant and location |
| Google Cloud | `floci/floci-gcp` | 4588 | `gcp` | Project ID |

- Define one typed provider registry in Go. Select by a validated provider ID. Return typed state to React. Keep image names, commands, credentials, paths and endpoint construction in Go. Reuse a verified local Docker engine. Pin each image independently to a tested release and verified digest for the actual CPU platform.
- Give each managed stack its own container identity, ownership labels, named data volume, saved endpoint, setup lock and connection status. Mount separate volumes at `/app/data`. Verify the provider-specific storage variables against each pin. Use `FLOCI_STORAGE_*`, `FLOCI_AZ_STORAGE_*` and `FLOCI_GCP_STORAGE_*` respectively, with persistent mode and the correct path. Test persistence after graceful restart.
- Publish on IPv4 loopback only. Prefer the listed port on the host, handle conflicts without stopping unrelated processes and inspect the effective mapping. Keep the actual host port in connection details and generated CLI commands. Retain Prompt 00’s restrictions on privileged mode, Docker socket mounts, external containers and remote Docker contexts.
- Probe the selected endpoint using `GET /_floci/health`, `GET /_floci/info` and `GET /_floci/init`. Check the cloud identity, status and `completed.ready` according to the pinned contract. For Azure, verify the documented `/ready` signal where appropriate. Validate any version-specific aliases explicitly. Fail closed on wrong-cloud responses or contradictory identity. Ignore unknown additive fields.
- Use the manifest for services and default context. Keep a visible degraded state if optional manifest fields are absent. Never blindly follow URLs supplied by a manifest. For AWS retain the local S3 `ListBuckets` test from Prompt 00. Azure and Google Cloud use their own readiness and discovery checks. Neither depends on the AWS container, credentials nor an S3 request.
- An existing external stack requires explicit connection on first use. After that, selecting it reconnects without taking ownership. Never reset, stop, upgrade or replace an external instance.
- Bind every request, event, cache and operation to the provider, connection ID and current session generation. Discard late responses after a switch. Prevent duplicate launches on double-click. Switching providers leaves data intact and never stops unrelated workloads. Store favorites, recent services, last context and dashboard layout separately per provider and connection. These preferences never control the launch route. Give all three consoles the same working Switch provider command, reachable from the header without returning home.

## 4. Reproduce the console experience screen by screen

Use official console screenshots and the references at the end as visual specifications. Match the order, relative size and alignment of navigation, breadcrumbs, panels, tabs, fields, table columns, action groups, feedback and confirmation steps. Where a repository screenshot shows a newer version, use that as the target. Implement real controls with accessible semantics. Never flatten a screenshot into the UI.

**Keep a small, persistent Vertex mark and Local indicator in every console.** The user must always be able to identify the practice environment and inspect the exact endpoint. Reserve neon accents for the splash and chooser. Each provider console uses its own familiar visual language. Wire every visible navigation control to a meaningful local action. Use real setup and transfer events for notifications and local help for guidance. Do not present cloud sign-in, billing, fabricated usage, fake incidents or a real cloud account.

### AWS — Console Home and shared navigation

Use Cloudscape’s visual refresh, typography, spacing, focus treatment, icons and component states. Default to a light content canvas with a dark navigation bar. Support dark mode through Cloudscape tokens. Use orange for the primary AWS action, blue links and secondary actions, neutral surfaces and thin dividers. Avoid promotional banners, oversized metric cards, glass effects and decorative charts.

| Area | Build this interaction and placement |
| --- | --- |
| Top navigation | Compact full-width dark bar. From left to right place the Vertex home mark, nine-dot **Services** menu, wide search, notifications, help, settings, region selector and local account menu. Put **Switch provider** and **Local connection** in the account menu. |
| Services menu | Open below the grid button. Left column contains Recently visited, Favorites, All services and categories. The right panel contains service icons, names, descriptions and star toggles. A favorite appears in the shortcuts bar immediately. Empty histories stay empty until a user visits a service. |
| Global search | Focus with Alt+S on Windows and Linux or Option+S on macOS outside editable controls. Search names, abbreviations and tasks such as “bucket” and “upload”. Support arrow keys, Enter, Escape, empty results and focus restoration. Choosing S3 opens its bucket list. |
| Console Home | Put the heading at upper left with Actions and **Add widgets** at right. Use a responsive grid with Recently visited and Favorites prominent. Include a compact local status widget and a working link to all services. Support adding, moving, resizing, removing and resetting widgets, including keyboard controls. |
| Service shell | Keep the global bar. Place breadcrumbs above the work area, a collapsible service menu on the left, content in the center and a contextual help drawer on the right. Close overlays with Escape and restore focus. |
| Region and account | Default new AWS sessions to Asia Pacific (Mumbai), `ap-south-1`, unless a saved practice region exists. Display the actual local account when available. Region changes must affect requests. Preserve the region shown for each individual bucket. |

Calibrate at 1440 × 900 first. Start around 48–56 px for the top bar, 240–280 px for the service rail and 20–24 px for content gutters. These are implementation starting points. Use matching reference captures to refine them. At 1120 × 720, collapse secondary controls before truncating primary actions. Tables can scroll within their containers. Keep form labels, validation messages and submit actions reachable at 200% zoom.

### Microsoft Azure — Portal Home

Use an Azure-style blue header, portal menu, central global search, compact utilities and a local directory/subscription menu. Build **Home**, **Azure services**, **Recent** and **All services** with the portal's horizontal shortcuts and working pane. Show real subscription and location values when supplied. Support menu search, favorites, service details, local connection inspection and switching providers. Keep Azure terminology throughout.

### Google Cloud — Console Home

Use a light Google Cloud-style application bar with the navigation menu, project selector, broad search and right-aligned utilities. Build a project summary, copyable project ID, **Quick access**, recent activity and **All products**. Allow pinning in the navigation drawer. Show only projects actually discovered. If only one is known, present it without inventing a project list. Put connection details and switching in the local account menu.

### Service discovery across the three consoles

Separate two facts in the data model. Floci can advertise a service, and Vertex can have a UI for it. Read the actual manifest, map service identifiers to display names and group them using the selected provider’s terminology. Preserve unknown entries in a searchable catalog. Never interpret an enabled emulator service as proof that its Vertex editor exists.

Only Amazon S3 has a resource management UI in this milestone. Selecting another service opens a compact information panel showing its local availability, endpoint and **Management UI planned**. Explain disabled or unknown capability states. Do not route users to blank pages, fabricate resources or reuse the AWS layout for Azure or Google Cloud.

## 5. Build service 01 — Amazon S3

Complete this path before adding another service. Start from **Console Home → Services → Storage → S3 → General purpose buckets**. Support direct entry from search, favorites and recent services. Preserve browser-like back behavior inside the desktop window.

### Screen A — General purpose buckets

- Use the Amazon S3 side navigation, a Buckets group and a selected **General purpose buckets** item. Place the breadcrumb above the page heading. Put the bucket count beside the heading, then a compact toolbar with refresh, Copy ARN, Empty, Delete and the orange **Create bucket** action. Match selection requirements and explain unavailable actions.
- Include name filtering, sortable headings, pagination, table preferences and single selection. Show linked bucket name, region and creation date. Resolve missing region values on demand. An unknown field stays unknown. Account-wide bucket results must survive a region change.
- Distinguish loading, zero buckets, no filter matches, access denied and connection loss. Include the correct next action in each state. Preserve filters and scroll position on return from details.

### Screen B — Create bucket

Use a single full page of vertically stacked Cloudscape containers, with **Cancel** and **Create bucket** aligned at the lower right. Match the [AWS creation screen reference](https://d2908q01vomqb2.cloudfront.net/da4b9237bacccdf19c0760cab7aec4a8359010b0/2026/02/12/2026-s3-bucket-account-regional-namespace.png) for the header, region, radio cards, labels and input widths. Use the field order below.

| Section | Required behavior |
| --- | --- |
| General configuration | Show the current AWS Region. Place General purpose and Directory options side by side. Implement General purpose. Show namespace choices when applicable, bucket name, inline validation and the optional settings-copy control. Support the global namespace locally. Gate other options on tested support. |
| Object Ownership | Show the ACL choices and recommended default. If the ownership API is unavailable, explain the limitation next to the setting. Never imply enforcement that was not verified. |
| Block Public Access | Provide the master option and four subordinate options, enabled initially for new buckets. Explain local scope and require acknowledgement before relaxing settings. Never change Docker port exposure. |
| Bucket Versioning | Default to disabled for new buckets. Implement enablement and confirm the result from Floci. |
| Tags | Add and remove key/value rows. Detect duplicate keys before submission. Persist the values. |
| Default encryption | Display supported configuration and distinguish emulated settings from verified data-at-rest protection. Explain any unavailable KMS-dependent options. |
| Advanced settings | Use a collapsed section. Show advanced features such as Object Lock only with accurate availability and consequences. |

Apply AWS general-purpose bucket naming rules in the UI and Go. Floci determines local uniqueness. Handle the special `us-east-1` create request correctly. Prevent double submissions. If the bucket is created but a subsequent setting fails, show which setting failed and retry only the incomplete work. Never delete an existing bucket as rollback. Return to the list with a success message linking to the new bucket.

### Screen C — Bucket and object details

- Show the bucket name and tabs in the familiar order of **Objects**, **Properties**, **Permissions**, **Metrics**, **Management** and **Access Points**. Open Objects first. Read back actual settings in Properties and Permissions. Mark unfinished tabs with an explanation and never invent monitoring data.
- The Objects toolbar includes refresh, Copy S3 URI, Copy URL, Download, Open, Delete, Actions, Create folder and **Upload**. Match the enabled state to the selection. Only offer local URLs. Hide or disable actions that cannot operate on the selected resource and indicate why. Do not suggest a private object is anonymously accessible.
- Implement prefix search, breadcrumb navigation through folders, pagination, multiple selection and **Show versions**. Render Name, Type, Last modified, Size and Storage class. Use S3 prefixes and delimiters. A folder marker is an S3 object. Keep full keys intact, including spaces, Unicode and literal plus signs.
- Opening an object shows its key, size, content type, modification time, ETag and version when available. Use a bounded, safe image or text preview. Never execute uploaded content in the desktop webview.

### Screen D — Upload, review and download

- Open a full Upload page with a files-and-folders section, native **Add files**, **Add folder**, drag and drop, per-file removal, destination URI, optional settings, **Cancel** and **Upload**. Show relative keys and conflicts before overwriting. Do not upload until the user confirms.
- Show progress by file and overall, successful and failed totals, cancellation and retry of failed items only. On **Close**, return to the original prefix and refresh. Download through a native save dialog and confirm overwrites.
- Stream data through Go with bounded memory. Use user-selected file handles or scoped tokens. Never treat an S3 key as a trusted filesystem path or put entire files in React state. Remove incomplete temporary downloads and abort unfinished multipart uploads on cancellation.

### Screen E — Delete safely

Show exactly which objects or versions are selected and whether the action creates a delete marker or permanently removes data. Require `delete` for an ordinary object deletion and `permanently delete` when permanently removing selected versions. Show per-item failures. Keep **Empty bucket** and **Delete bucket** separate. Each requires its own confirmation with the bucket name. Handle pagination, versions and delete markers. Never automatically empty a bucket to make deletion succeed.

## 6. Keep the GUI and CLI consistent

Use the AWS SDK for Go v2 through the verified AWS connection, path-style S3 routing, static practice credentials and a loopback-only transport. Prevent metadata discovery, real cloud credential loading, proxy forwarding and redirects to different endpoints. No provider console may fall back to a public cloud API. Keep Prompt 00's external installer traffic separate.

Add **Copy AWS CLI command** in the local connection panel and S3 context help. Generate shell-appropriate examples for listing buckets and objects using the active endpoint and region, with credentials scoped to that example. The GUI must run without an installed CLI. A refresh must reveal changes made by a separate local project or CLI against the same Floci instance.

## 7. Verify layout, behavior and data before finishing

1. **Every launch.** Test a fresh launch, reopen after each provider, previous S3 deep link, restart after setup failure, and closing and reopening the main window with the native process still alive. Each starts with the splash followed by exactly three choices. No other stack starts until selected.
2. **Three real routes.** Start each provider independently, check its image, identity, port, persistent volume and matching home. Test a wrong provider on the saved port, offline cached start, missing Docker and an externally managed endpoint. Switch quickly with requests in flight. Confirm no wrong console or stale data flashes.
3. **Visual review.** Capture the chooser, each console home, AWS Services menu, S3 list, creation form, bucket, upload status and delete confirmation at 1440 × 900 and 1120 × 720. Compare with the matching official reference at the same scale. Inspect header height, column alignment, section order, controls above the fold, spacing, focus, hover, selected rows, empty and error states. Correct visible differences, capture again and identify any remaining differences. Do not claim pixel accuracy without a matched reference.
4. **Real S3 exercise.** Create a uniquely named test bucket in a disposable local environment. Upload a PNG under `images/`, compare downloaded bytes, verify the object via a separate CLI or SDK client and reopen after a stack restart. Exercise versioning, a duplicate name, failed transfer and a nonempty bucket deletion. Clean up only test resources. Never issue a global reset.
5. **Quality checks.** Test keyboard-only navigation, focus restoration, contrast, reduced motion, scaling and connection loss during a transfer. Run Go and frontend checks, automated interaction tests and a packaged launch with Vite stopped. Keep native macOS, Linux and Windows builds working. Separate live tests, test doubles and unavailable host checks in the report.

Deliver working code, updated setup and recovery notes, visual comparison results, actual build paths and commands run. Report which flows were verified on each platform and any Floci limitations. **Stop after the three provider consoles and Amazon S3.** Leave IAM, VPC, Security Groups, EC2, Azure service editors and Google Cloud service editors for separate prompts.

## Reference material for implementation

- Compare the [AWS visual refresh](https://aws.amazon.com/blogs/aws/announcing-a-visual-update-to-the-aws-management-console-preview/), [Services menu](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/service-menu.html), [search shortcuts](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/unified-search-regular.html) and [Console Home widgets](https://docs.aws.amazon.com/awsconsolehelpdocs/latest/gsg/work-with-widgets.html) with [Cloudscape demos](https://cloudscape.design/demos/).
- Follow the [AWS S3 walkthrough](https://docs.aws.amazon.com/AmazonS3/latest/userguide/GetStartedWithS3.html), [bucket configuration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/create-bucket-overview.html), [naming rules](https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucketnamingrules.html), [folder behavior](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-folders.html) and [object versions](https://docs.aws.amazon.com/AmazonS3/latest/userguide/DeletingObjectVersions.html).
- Match the [Microsoft Azure portal](https://learn.microsoft.com/en-us/azure/azure-portal/azure-portal-overview) and [Google Cloud homepage](https://cloud.google.com/blog/topics/developers-practitioners/introducing-new-homepage-google-cloud) for their respective consoles.
- Verify [Floci AWS endpoints](https://floci.io/floci/configuration/endpoints/), [Floci S3 operations](https://floci.io/floci/services/s3/) and the [Floci manifest](https://floci.io/floci-az/ui/console-contract/).
- Verify [Floci-AZ setup](https://floci.io/floci-az/getting-started/quick-start/), [Azure readiness](https://floci.io/floci-az/configuration/endpoints/), [Azure persistence](https://floci.io/floci-az/configuration/storage/), [Google Cloud setup and storage](https://floci.io/floci-gcp/configuration/docker-compose/) and [Google Cloud readiness](https://floci.io/floci-gcp/configuration/control-plane/).
