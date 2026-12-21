# Microsoft Azure Services Checklist (Floci AZ `0.20.0`)

Source: live `GET http://127.0.0.1:4577/_floci/info` — **43 services** (37 `enabled`, 6 `disabled`).  
Image: `floci/floci-az@sha256:8e1a114d6c322691e48880dfb8f52b42b62808d86366b962621f948b0aa637f3` · Port: `127.0.0.1:4577` · Status in Vertex: **Pending** (per Prompt 02; existing container, volume, and Go verification code retained)

Legend:
- `[x]` Implemented & verified
- `[ ]` Not yet implemented (Pending)
- *(disabled on current Floci AZ config)* — advertised as `disabled` by `/_floci/info`

---

## Platform & Console Readiness
- [x] Typed provider registry entry (`floci/floci-az@0.20.0`, port `4577`, prefix `FLOCI_AZ_`)
- [x] `/_floci/health`, `/_floci/info`, `/_floci/init`, and `/ready` verification logic + unit tests
- [x] Persistent volume mounted at `/app/data` with `dev.vertex.oncloud.provider=az`
- [ ] Re-enable provider card (currently blocked as **Pending** in Go + React)
- [ ] Azure Portal visual parity (top blue header, left portal drawer, blade navigation, subscription/resource-group context)

---

## All 43 Floci AZ Services

### Compute & Containers (6)
- [ ] `vm` — Virtual Machines
- [ ] `aks` — Azure Kubernetes Service (AKS)
- [ ] `aci` — Azure Container Instances (ACI)
- [ ] `acr` — Azure Container Registry (ACR)
- [ ] `containerapps` — Azure Container Apps
- [ ] `appservice` — Azure App Service
- [ ] `functions` — Azure Functions

### Storage (3)
- [ ] `blob` — Azure Blob Storage
- [ ] `queue` — Azure Queue Storage
- [ ] `table` — Azure Table Storage

### Databases & Caching (12)
- [ ] `sql` — Azure SQL Database
- [ ] `postgres` — Azure Database for PostgreSQL
- [ ] `mysql` — Azure Database for MySQL
- [ ] `mariadb` — Azure Database for MariaDB
- [ ] `redis` — Azure Cache for Redis
- [ ] `cosmos` — Azure Cosmos DB
- [ ] `cosmos-nosql` — Cosmos DB for NoSQL *(disabled on current Floci AZ config)*
- [ ] `cosmos-mongo` — Cosmos DB for MongoDB *(disabled on current Floci AZ config)*
- [ ] `cosmos-postgresql` — Cosmos DB for PostgreSQL *(disabled on current Floci AZ config)*
- [ ] `cosmos-table` — Cosmos DB for Table *(disabled on current Floci AZ config)*
- [ ] `cosmos-gremlin` — Cosmos DB for Apache Gremlin *(disabled on current Floci AZ config)*
- [ ] `cosmos-cassandra` — Cosmos DB for Apache Cassandra *(disabled on current Floci AZ config)*

### Identity, Security & Governance (7)
- [ ] `entra` — Microsoft Entra ID (Azure AD)
- [ ] `graph` — Microsoft Graph
- [ ] `rbac` — Azure Role-Based Access Control (RBAC)
- [ ] `managedidentity` — Managed Identities
- [ ] `keyvault` — Azure Key Vault
- [ ] `policy` — Azure Policy
- [ ] `policyinsights` — Azure Policy Insights

### Management & ARM (4)
- [ ] `arm` — Azure Resource Manager (ARM)
- [ ] `deployments` — ARM Deployments
- [ ] `managementgroups` — Management Groups
- [ ] `resourcegraph` — Azure Resource Graph
- [ ] `appconfig` — Azure App Configuration

### Integration, Messaging & APIs (7)
- [ ] `servicebus` — Azure Service Bus
- [ ] `eventgrid` — Azure Event Grid
- [ ] `eventhub` — Azure Event Hubs
- [ ] `apim` — Azure API Management
- [ ] `signalr` — Azure SignalR Service
- [ ] `email` — Azure Communication Services Email
- [ ] `iothub` — Azure IoT Hub

### Monitoring & Search (2)
- [ ] `monitor` — Azure Monitor
- [ ] `search` — Azure AI Search
