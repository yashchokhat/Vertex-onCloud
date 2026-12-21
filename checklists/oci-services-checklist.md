# Oracle Cloud Infrastructure (OCI) Services Checklist (`floci-oci`)

Source: [floci.io/floci-oci](https://floci.io/floci-oci) & [github.com/floci-io/floci-oci](https://github.com/floci-io/floci-oci) — default port **`4599`**, image **`floci/floci-oci`**.  
Status in Vertex: **Pending** (provider card present, backend not yet wired, image not yet pinned or pulled locally).

> **Note:** Unlike AWS, Azure, and GCP, `floci-oci` is not currently running on this machine, so the exact live `/_floci/info` JSON manifest should be captured and reconciled once `floci/floci-oci` is pinned to a tested digest.

Legend:
- `[x]` Implemented & verified
- `[ ]` Not yet implemented (Pending)

---

## Platform & Console Readiness
- [x] Provider card rendered in chooser as **Oracle Cloud Infrastructure (OCI)** with **Pending** badge
- [x] Registry entry (`oci`, `available: false`) enforced in Go + React
- [ ] Pin `floci/floci-oci` release tag & verified ARM64/AMD64 digest
- [ ] Configure container identity, ownership labels, named volume at `/app/data`, loopback port `127.0.0.1:4599`
- [ ] Verify `/_floci/health`, `/_floci/info`, `/_floci/init` contract against live `floci-oci`
- [ ] OCI Console visual shell (Oracle Console header, compartment selector, region picker, service drawer)

---

## Documented Floci OCI Services

### Core Infrastructure & Compute
- [ ] `compute` — Compute Instances (`/20160918/...`)
- [ ] `oke` — Container Engine for Kubernetes (OKE) (`/20180222/...`, optional k3s sidecar)
- [ ] `functions` — OCI Functions (`/20260325/...`, `/20181201/...`, optional Fn sidecar)

### Storage
- [ ] `objectstorage` — Object Storage (`/n/{ns}/b/{bucket}/o/{object}`: buckets, objects, copy, rename, multipart uploads, PARs)

### Networking
- [ ] `vcn` — Virtual Cloud Network (VCN, subnets, gateways, route tables, security lists)
- [ ] `dns` — DNS (`/20180115/...`: zones, records, RRSets, private views, VCN resolvers)
- [ ] `apigateway` — API Gateway (`/20190501/...`: gateways, deployments, routes)

### Databases
- [ ] `nosql` — NoSQL Database (`/20190828/...`: DDL tables, indexes, rows, TTL, SQL queries)
- [ ] `postgresql` — Database with PostgreSQL (`/20220915/...`: DB systems, backups, PITR, replicas)
- [ ] `adb` — Autonomous Database (REST/JSON & container-backed free tier)

### Messaging & Streaming
- [ ] `queue` — OCI Queue (`/20210201/...`: queues, messages, visibility timeouts, DLQs, stats)
- [ ] `streaming` — OCI Streaming (`/20180418/...`: stream pools, Kafka/Redpanda endpoint, streams, cursors, consumer groups)
- [ ] `ons` — Notifications (ONS topics & subscriptions)

### Identity, Security & Governance
- [ ] `iam` — Identity and Access Management (`/20160918/...`: compartments, users, groups, policies, ADs, FDs, regions, tenancy)
- [ ] `vault` / `kms` / `secrets` — Vault, KMS & Secrets (`/20180608/...`, `/20190301/...`: AES-GCM/RSA/ECDSA, secret bundles)
- [ ] `governancerules` — Governance Rules (`/20220504/...`: org rules, criteria, tenancy attachments)

### Observability
- [ ] `logging` — Logging (`/20200531/...`, `/20200831/...`, `/20190909/...`: log groups, logs, saved searches, `PutLogs`, `SearchLogs`)
