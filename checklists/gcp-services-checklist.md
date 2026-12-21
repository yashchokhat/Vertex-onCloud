# Google Cloud (GCP) Services Checklist (Floci GCP `0.16.0`)

Source: live `GET http://127.0.0.1:4588/_floci/info` — **28 enabled services**.  
Image: `floci/floci-gcp@sha256:0c739d6decbd18119713e3945c313a1b5bb409ff8aa872a5c11162912e63a921` · Port: `127.0.0.1:4588` · Status in Vertex: **Pending** (per Prompt 02; existing container, volume, and Go verification code retained)

Legend:
- `[x]` Implemented & verified
- `[ ]` Not yet implemented (Pending)

---

## Platform & Console Readiness
- [x] Typed provider registry entry (`floci/floci-gcp@0.16.0`, port `4588`, prefix `FLOCI_GCP_`)
- [x] `/_floci/health`, `/_floci/info`, `/_floci/init` verification logic + unit tests (isolated from S3)
- [x] Persistent volume mounted at `/app/data` with `dev.vertex.oncloud.provider=gcp`
- [ ] Re-enable provider card (currently blocked as **Pending** in Go + React)
- [ ] Google Cloud Console visual parity (light app bar, project picker, hamburger drawer, Quick access cards)

---

## All 28 Floci GCP Services

### Compute & Serverless (4)
- [ ] `compute` — Compute Engine
- [ ] `gke` — Google Kubernetes Engine (GKE)
- [ ] `cloudrun` — Cloud Run
- [ ] `cloudfunctions` — Cloud Functions

### Storage (1)
- [ ] `gcs` — Cloud Storage

### Databases & Analytics (5)
- [ ] `bigquery` — BigQuery
- [ ] `bigtable` — Cloud Bigtable
- [ ] `cloudsql` — Cloud SQL
- [ ] `firestore` — Cloud Firestore
- [ ] `datastore` — Cloud Datastore

### Networking (1)
- [ ] `clouddns` — Cloud DNS

### Messaging, Scheduling & Events (5)
- [ ] `pubsub` — Pub/Sub
- [ ] `kafka` — Managed Service for Apache Kafka
- [ ] `cloudtasks` — Cloud Tasks
- [ ] `scheduler` — Cloud Scheduler
- [ ] `eventarc` — Eventarc

### Identity & Security (6)
- [ ] `iam` — Identity and Access Management (IAM)
- [ ] `iamcredentials` — IAM Service Account Credentials
- [ ] `sts` — Security Token Service (STS)
- [ ] `firebaseauth` — Firebase Authentication
- [ ] `kms` — Cloud Key Management Service (KMS)
- [ ] `secretmanager` — Secret Manager

### Observability (2)
- [ ] `logging` — Cloud Logging
- [ ] `monitoring` — Cloud Monitoring

### Resource Management & Billing (4)
- [ ] `resourcemanager` — Cloud Resource Manager
- [ ] `serviceusage` — Service Usage
- [ ] `cloudbilling` — Cloud Billing
- [ ] `billingbudgets` — Cloud Billing Budgets
