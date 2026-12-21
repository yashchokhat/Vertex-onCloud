# AWS Services Checklist (Floci AWS `2.7.0`)

Source: live `GET http://127.0.0.1:4566/_floci/info` — **139 enabled services**.  
Image: `floci/floci@sha256:a1e100040c3930a17ac3cf475a26688bd9c11b87ddfed37a3064259312338687` · Port: `127.0.0.1:4566` · Status in Vertex: **Active**

Legend:
- `[x]` Implemented & verified
- `[~]` Partially implemented (details noted)
- `[ ]` Not yet implemented (Pending)

---

## Implemented Service Configuration Audits

### Amazon S3 (`s3`)
- [x] General purpose buckets list (count, search filter, sort, pagination, table preferences, single select)
- [x] Create bucket — General purpose & Global namespace (region display, inline naming validation, `us-east-1` handling)
- [x] Create bucket — Copy settings from existing bucket (guards `Unavailable` sections for Public Access, Versioning, and Tags)
- [x] Create bucket — Block Public Access (master + 4 subordinate toggles, acknowledgement required when relaxing)
- [x] Create bucket — Bucket Versioning (enable + readback verification)
- [x] Create bucket — Tags (add/remove, duplicate, empty, `aws:` prefix, max 50 validation)
- [x] Create bucket — Partial failure retry without deleting bucket
- [x] Bucket details tabs: Objects, Properties (editable), Permissions (editable), Metrics (observed + filter configs), Management (lifecycle CRUD), Access Points (`s3control` list/create/delete)
- [x] Objects browser (prefix search, folder breadcrumbs, pagination, multi-select, Show versions, delete markers, Unicode/`+`/space keys)
- [x] Object Actions menu (Copy object, Rename/move object, Edit object tags, Copy S3 URI, Copy AWS CLI command)
- [x] Object open & bounded safe preview (image/text)
- [x] Upload review (native Add files, Add folder, drag-and-drop, duplicate key skip, overwrite confirmation, progress, cancel, retry unfinished)
- [x] Download via native save dialog with bounded streaming & temp-file cleanup
- [x] Safe delete (`delete` vs `permanently delete` phrase, separate Empty bucket & Delete bucket requiring bucket name)
- [x] Copy ARN, Copy S3 URI, Copy local URL, Copy AWS CLI command
- [x] Object Ownership (`BucketOwnerEnforced`, `BucketOwnerPreferred`, `ObjectWriter` editable in Permissions)
- [x] Default encryption (`SSE-S3` / `SSE-KMS` / none editable in Properties — emulated metadata)
- [x] Bucket Policy JSON & CORS JSON editors (Permissions tab, with format/template/delete)
- [x] Static website hosting, Transfer acceleration, and Requester pays editors (Properties tab)
- [x] Lifecycle rules CRUD (Management tab: expiration, noncurrent version expiration, abort incomplete multipart)
- [x] Observed storage metrics & Request metrics filter configs (Metrics tab)
- [ ] Multipart upload & abort unfinished multipart uploads (single `PUT` up to 5 GiB only)
- [ ] S3 Express One Zone (Directory buckets) & Account Regional namespace (gated on Floci support)

### Amazon EC2 (`ec2`)
- [x] EC2 Dashboard (region, clickable resource counts, RAM admission capacity panel, Launch instance)
- [x] Execution mode detection (`Practice · simulated`, `Local compute · Docker`, `Setup required`)
- [x] Hardware RAM admission policy (2 GiB reserve, 50% physical RAM budget, unconsumed-promise math, Docker cap, serialized `CapacityTracker`)
- [x] Instances table (selected/total count, refresh, search & state filters, multi-select preserved by ID, copyable IDs, split summary)
- [x] Instance detail view (Details, Status and alarms, Monitoring, Security, Networking, Storage, Tags)
- [x] Instance lifecycle: Start, Stop, Reboot, Terminate (confirmation modals + termination-protection fail-safe check)
- [x] Inline Name tag rename & tag editing (`CreateTags` / `DeleteTags` backend + Rename UI)
- [x] Launch wizard (single-page 7 sections + sticky Summary + section jump links + dirty-cancel guard)
- [x] AMI↔instance-type architecture matching (defaults to matching arch, disables mismatched types)
- [x] Inline Key Pair creation (native `0600` save dialog; never exposes private material to React state)
- [x] Network settings (VPC-dependent subnet & security group selection, public IP off by default)
- [x] Storage root device configuration (size, volume type, delete-on-termination, emulated metadata note)
- [x] Advanced details (termination protection, plain-text user data base64-encoded once at SDK boundary)
- [x] Launch result screen with returned IDs, client token, and direct links
- [x] Copy AWS CLI command (describe / stop / terminate warning)
- [x] Guarded Connect modal (never treats simulated IPs as host addresses)
- [x] Full Tag Manager UI (add/edit/remove arbitrary tags directly inside Instance detail Tags tab)
- [x] ModifyInstanceAttribute (Termination protection toggle, Instance type change & User data edit when stopped)
- [x] Launch Metadata options (IMDSv2 `HttpTokens` & `HttpEndpoint`)
- [x] Sortable Instances table columns, status dots, and direct local Linux container Terminal connect (`bash -l` on Amazon Linux 2023)
- [x] Standalone EBS Volumes table & CRUD (create, attach, detach, delete, create snapshot)
- [x] Standalone EBS Snapshots table & CRUD (list, create from volume, delete)
- [x] Standalone VPCs, Subnets, Security Groups (+ inbound rule authorize & revoke), and Key Pairs tables & CRUD
- [x] Standalone Elastic IPs (allocate, associate, disassociate, release), Network Interfaces/ENIs (create, delete), and Launch Templates (create with arch-matched instance types, delete)
- [ ] CloudWatch live metrics charts & IAM instance profile editor

### AWS Lambda (`lambda`)
- [x] Dashboard (account limits, function count, code size, layers, event source mappings)
- [x] Functions table (search, runtime, arch, code size, memory/timeout, Copy ARN, Copy CLI, confirmed Delete)
- [x] Create function (author from scratch: name, runtime, arch, handler, role, memory, timeout, ephemeral `/tmp` storage, description, inline code zipped in Go)
- [x] Code tab (dark code editor + `UpdateFunctionCode` deploy)
- [x] Test tab (event presets, JSON payload, RequestResponse/Event/DryRun invoke, status/error/response/decoded logs)
- [x] Configuration tab with AWS-style sub-nav (General + ephemeral `/tmp`, Environment variables CRUD, Function URL with CORS, Reserved Concurrency, Resource-based Permissions policy CRUD, Tags CRUD)
- [x] Aliases tab (list/create/delete) & Versions tab (list/publish)
- [x] Layers & Event source mappings read-only views

### Amazon ECS (`ecs`)
- [x] Clusters list (status dots, active services, running/pending tasks, Copy ARN, Copy CLI, Create/Delete with name confirm)
- [x] Cluster detail view (Services tab with Create/Scale `+1`/Delete; Tasks tab with Run task/Stop task)
- [x] Task definitions (list, Register with family/network mode/container image/CPU/memory/port, Deregister, Copy ARN)

---

## All 139 Floci AWS Services

### Compute (10)
- [x] `ec2` — Amazon EC2 (implemented; see detailed config checklist above)
- [x] `lambda` — AWS Lambda (implemented; see detailed config checklist above)
- [x] `ecs` — Amazon ECS (implemented; see detailed config checklist above)
- [ ] `eks` — Amazon EKS *(next service)*
- [ ] `ecr` — Amazon ECR
- [ ] `batch` — AWS Batch
- [ ] `autoscaling` — Amazon EC2 Auto Scaling
- [ ] `application-autoscaling` — Application Auto Scaling
- [ ] `elasticbeanstalk` — AWS Elastic Beanstalk
- [ ] `lightsail` — Amazon Lightsail

### Storage (6)
- [x] `s3` — Amazon S3 (implemented; see detailed config checklist above)
- [ ] `s3tables` — Amazon S3 Tables
- [ ] `s3vectors` — Amazon S3 Vectors
- [ ] `efs` — Amazon EFS
- [ ] `backup` — AWS Backup
- [ ] `dlm` — Amazon Data Lifecycle Manager (DLM)

### Databases (11)
- [ ] `dynamodb` — Amazon DynamoDB
- [ ] `rds` — Amazon RDS
- [ ] `rds-data` — Amazon RDS Data API
- [ ] `dsql` — Amazon Aurora DSQL
- [ ] `elasticache` — Amazon ElastiCache
- [ ] `memorydb` — Amazon MemoryDB
- [ ] `neptune` — Amazon Neptune
- [ ] `docdb` — Amazon DocumentDB
- [ ] `redshift` — Amazon Redshift
- [ ] `redshift-data` — Amazon Redshift Data API
- [ ] `redshift-serverless` — Amazon Redshift Serverless
- [ ] `timestream-influxdb` — Amazon Timestream for InfluxDB

### Networking & Content Delivery (10)
- [ ] `apigateway` — Amazon API Gateway (REST)
- [ ] `apigatewayv2` — Amazon API Gateway v2 (HTTP/WebSocket)
- [ ] `cloudfront` — Amazon CloudFront
- [ ] `cloudfront-keyvaluestore` — Amazon CloudFront KeyValueStore
- [ ] `elasticloadbalancing` — Elastic Load Balancing (ELB Classic)
- [ ] `elb` — Elastic Load Balancing v2 (ALB/NLB)
- [ ] `globalaccelerator` — AWS Global Accelerator
- [ ] `route53` — Amazon Route 53
- [ ] `route53resolver` — Amazon Route 53 Resolver
- [ ] `servicediscovery` — AWS Cloud Map (Service Discovery)

### Security, Identity & Compliance (19)
- [ ] `iam` — AWS Identity and Access Management (IAM)
- [ ] `identitystore` — AWS IAM Identity Center (Identity Store)
- [ ] `sso` — AWS IAM Identity Center (SSO)
- [ ] `sso-oidc` — AWS SSO OIDC
- [ ] `cognito-idp` — Amazon Cognito User Pools
- [ ] `cognito-identity` — Amazon Cognito Identity Pools
- [ ] `kms` — AWS Key Management Service (KMS)
- [ ] `secretsmanager` — AWS Secrets Manager
- [ ] `acm` — AWS Certificate Manager (ACM)
- [ ] `cloudhsmv2` — AWS CloudHSM
- [ ] `wafv2` — AWS WAF v2
- [ ] `network-firewall` — AWS Network Firewall
- [ ] `guardduty` — Amazon GuardDuty
- [ ] `securityhub` — AWS Security Hub
- [ ] `inspector2` — Amazon Inspector
- [ ] `detective` — Amazon Detective
- [ ] `macie2` — Amazon Macie
- [ ] `access-analyzer` — IAM Access Analyzer
- [ ] `ram` — AWS Resource Access Manager (RAM)
- [ ] `signer` — AWS Signer
- [ ] `verifiedpermissions` — Amazon Verified Permissions

### Application Integration & Messaging (9)
- [ ] `sqs` — Amazon SQS
- [ ] `sns` — Amazon SNS
- [ ] `events` — Amazon EventBridge
- [ ] `eventsv2` — Amazon EventBridge v2
- [ ] `pipes` — Amazon EventBridge Pipes
- [ ] `scheduler` — Amazon EventBridge Scheduler
- [ ] `states` — AWS Step Functions
- [ ] `swf` — Amazon Simple Workflow Service (SWF)
- [ ] `mq` — Amazon MQ
- [ ] `appsync` — AWS AppSync
- [ ] `app-integrations` — Amazon AppIntegrations

### Developer Tools (6)
- [ ] `codeartifact` — AWS CodeArtifact
- [ ] `codebuild` — AWS CodeBuild
- [ ] `codedeploy` — AWS CodeDeploy
- [ ] `codepipeline` — AWS CodePipeline
- [ ] `codeguru-reviewer` — Amazon CodeGuru Reviewer
- [ ] `xray` — AWS X-Ray

### Management, Governance & Observability (21)
- [ ] `cloudformation` — AWS CloudFormation
- [ ] `cloudcontrol` — AWS Cloud Control API
- [ ] `cloudtrail` — AWS CloudTrail
- [ ] `config` — AWS Config
- [ ] `logs` — Amazon CloudWatch Logs
- [ ] `monitoring` — Amazon CloudWatch Metrics & Alarms
- [ ] `rum` — Amazon CloudWatch RUM
- [ ] `oam` — Amazon CloudWatch Observability Access Manager
- [ ] `observabilityadmin` — CloudWatch Observability Admin
- [ ] `aps` — Amazon Managed Service for Prometheus
- [ ] `ssm` — AWS Systems Manager (SSM)
- [ ] `appconfig` — AWS AppConfig
- [ ] `appconfigdata` — AWS AppConfig Data
- [ ] `organizations` — AWS Organizations
- [ ] `account` — AWS Account Management
- [ ] `controltower` — AWS Control Tower
- [ ] `controlcatalog` — AWS Control Catalog
- [ ] `servicecatalog` — AWS Service Catalog
- [ ] `servicequotas` — AWS Service Quotas
- [ ] `resource-groups` — AWS Resource Groups
- [ ] `resource-explorer-2` — AWS Resource Explorer
- [ ] `tagging` — Resource Groups Tagging API
- [ ] `fis` — AWS Fault Injection Service (FIS)

### Analytics & Streaming (13)
- [ ] `athena` — Amazon Athena
- [ ] `glue` — AWS Glue
- [ ] `lakeformation` — AWS Lake Formation
- [ ] `elasticmapreduce` — Amazon EMR
- [ ] `emr-serverless` — Amazon EMR Serverless
- [ ] `emr-containers` — Amazon EMR on EKS
- [ ] `firehose` — Amazon Data Firehose
- [ ] `kinesis` — Amazon Kinesis Data Streams
- [ ] `kinesisanalytics` — Amazon Managed Service for Apache Flink
- [ ] `kinesisvideo` — Amazon Kinesis Video Streams
- [ ] `kafka` — Amazon MSK (Managed Streaming for Apache Kafka)
- [ ] `es` — Amazon OpenSearch Service
- [ ] `mwaa` — Amazon Managed Workflows for Apache Airflow (MWAA)
- [ ] `quicksight` — Amazon QuickSight

### AI, ML & Bedrock (9)
- [ ] `bedrock` — Amazon Bedrock (Control Plane)
- [ ] `bedrock-runtime` — Amazon Bedrock Runtime
- [ ] `bedrock-agentcore` — Amazon Bedrock AgentCore
- [ ] `bedrock-agentcore-control` — Amazon Bedrock AgentCore Control
- [ ] `sagemaker` — Amazon SageMaker
- [ ] `comprehend` — Amazon Comprehend
- [ ] `rekognition` — Amazon Rekognition
- [ ] `textract` — Amazon Textract
- [ ] `transcribe` — Amazon Transcribe
- [ ] `translate` — Amazon Translate

### Migration, IoT, Customer Engagement & Billing (12)
- [ ] `datasync` — AWS DataSync
- [ ] `dms` — AWS Database Migration Service (DMS)
- [ ] `transfer` — AWS Transfer Family
- [ ] `iot` — AWS IoT Core
- [ ] `iotdata` — AWS IoT Data Plane
- [ ] `connect` — Amazon Connect
- [ ] `email` — Amazon SES (Simple Email Service)
- [ ] `budgets` — AWS Budgets
- [ ] `ce` — AWS Cost Explorer
- [ ] `cur` — AWS Cost and Usage Reports
- [ ] `pricing` — AWS Price List Service
- [ ] `bcm-data-exports` — Billing & Cost Management Data Exports
- [ ] `bcm-pricing-calculator` — Billing & Cost Management Pricing Calculator
- [ ] `marketplace` — AWS Marketplace
- [ ] `paymentcryptography` — AWS Payment Cryptography
- [ ] `payment-cryptography-data` — AWS Payment Cryptography Data Plane
