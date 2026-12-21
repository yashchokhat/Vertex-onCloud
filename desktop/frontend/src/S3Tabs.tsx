import { useEffect, useRef, useState } from "react";
import type { Call } from "./launch";
import { blockNames } from "./BucketForm";
import { regions } from "./Console";
import { size } from "./Upload";

export type S3Website = {
  enabled: boolean;
  indexDocument: string;
  errorDocument: string;
};

export type S3LifecycleRule = {
  id: string;
  status: string;
  prefix: string;
  expirationDays?: number;
  noncurrentDays?: number;
  abortMultipartDays?: number;
};

export type S3MetricsConfig = { id: string; prefix: string };

export type S3MetricsSummary = {
  totalObjects: number;
  totalBytes: number;
  averageBytes: number;
  prefixes: number;
  storageClasses: Record<string, number>;
  largest: { Key: string; Size: number; StorageClass: string }[];
  configs: S3MetricsConfig[];
  truncated: boolean;
};

export type S3AccessPoint = {
  name: string;
  bucket: string;
  networkOrigin: string;
  alias?: string;
  arn?: string;
};

export type S3FullConfig = {
  region: string;
  versioning: string;
  ownership: string;
  encryption: string;
  blockPublic: boolean[];
  tags: { Key: string; Value: string }[];
  policy: string;
  cors: string;
  website: S3Website;
  accelerate: string;
  requestPayment: string;
  lifecycle: S3LifecycleRule[];
  metricsConfigs: S3MetricsConfig[];
  unavailable: string[];
};

const POLICY_TEMPLATE = (bucket: string) =>
  JSON.stringify(
    {
      Version: "2012-10-17",
      Statement: [
        {
          Sid: "LocalReadOnly",
          Effect: "Allow",
          Principal: "*",
          Action: "s3:GetObject",
          Resource: `arn:aws:s3:::${bucket}/*`,
        },
      ],
    },
    null,
    2,
  );

const CORS_TEMPLATE = JSON.stringify(
  [
    {
      ID: "LocalDevCORS",
      AllowedOrigins: ["http://127.0.0.1:3000"],
      AllowedMethods: ["GET", "PUT", "HEAD"],
      AllowedHeaders: ["*"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: 3000,
    },
  ],
  null,
  2,
);

export function S3Tabs({
  tab,
  bucket,
  location,
  api,
  copy,
  note,
}: {
  tab: string;
  bucket: string;
  location?: string;
  api: Call;
  copy: (v: string) => void;
  note: (v: string) => void;
}) {
  const [cfg, setCfg] = useState<S3FullConfig>();
  const [metrics, setMetrics] = useState<S3MetricsSummary>();
  const [aps, setAps] = useState<{
    items: S3AccessPoint[];
    unavailable: string;
  }>();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  // Editable states
  const [versioning, setVersioning] = useState("Disabled");
  const [encryption, setEncryption] = useState("AES256");
  const [tags, setTags] = useState<{ Key: string; Value: string }[]>([]);
  const [accelerate, setAccelerate] = useState("Suspended");
  const [payer, setPayer] = useState("BucketOwner");
  const [website, setWebsite] = useState<S3Website>({
    enabled: false,
    indexDocument: "index.html",
    errorDocument: "error.html",
  });
  const [ownership, setOwnership] = useState("BucketOwnerEnforced");
  const [pubBlock, setPubBlock] = useState<boolean[]>([true, true, true, true]);
  const [pubAck, setPubAck] = useState(false);
  const [policyText, setPolicyText] = useState("");
  const [corsText, setCorsText] = useState("");
  const [rules, setRules] = useState<S3LifecycleRule[]>([]);
  const [newRule, setNewRule] = useState<S3LifecycleRule>({
    id: "",
    status: "Enabled",
    prefix: "",
    expirationDays: 30,
    noncurrentDays: 0,
    abortMultipartDays: 7,
  });
  const [newMetricId, setNewMetricId] = useState("");
  const [newMetricPrefix, setNewMetricPrefix] = useState("");
  const [newApName, setNewApName] = useState("");
  const reqSeq = useRef(0);

  async function load() {
    const seq = ++reqSeq.current;
    setBusy(true);
    setErr("");
    try {
      if (tab === "Metrics") {
        const m = await api<S3MetricsSummary>("metrics");
        if (seq !== reqSeq.current) return;
        setMetrics(m);
      } else if (tab === "Access Points") {
        const res = await api<{
          items: S3AccessPoint[];
          unavailable: string;
        }>("accessPoints");
        if (seq !== reqSeq.current) return;
        setAps(res);
      } else {
        const c = await api<S3FullConfig>("fullConfig");
        if (seq !== reqSeq.current) return;
        setCfg(c);
        setVersioning(c.versioning || "Disabled");
        setEncryption(c.encryption || "none");
        setTags(c.tags || []);
        setAccelerate(c.accelerate || "Suspended");
        setPayer(c.requestPayment || "BucketOwner");
        setWebsite(
          c.website?.enabled
            ? c.website
            : {
                enabled: false,
                indexDocument: "index.html",
                errorDocument: "error.html",
              },
        );
        setOwnership(c.ownership || "BucketOwnerEnforced");
        setPubBlock(c.blockPublic || [true, true, true, true]);
        setPubAck(false);
        setPolicyText(c.policy || "");
        setCorsText(c.cors || "");
        setRules(c.lifecycle || []);
      }
    } catch (e) {
      if (seq === reqSeq.current) setErr(String(e));
    } finally {
      if (seq === reqSeq.current) setBusy(false);
    }
  }

  useEffect(() => {
    setMsg("");
    void load();
  }, [bucket, tab]);

  async function save(
    method: string,
    fields: Record<string, unknown>,
    successMsg: string,
  ) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await api(method, fields);
      setMsg(successMsg);
      note(successMsg);
      await load();
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  const arn = `arn:aws:s3:::${bucket}`;
  const regionLabel = cfg?.region || location || "Unknown";

  const banner = (
    <>
      {busy && <div className="vtxLoadingBar" aria-label="Loading" />}
      {msg && (
        <div className="success" role="status">
          {msg}
          <button
            className="plain"
            aria-label="Dismiss"
            onClick={() => setMsg("")}
          >
            ×
          </button>
        </div>
      )}
      {err && <div role="alert">{err}</div>}
      {cfg?.unavailable?.length &&
      (tab === "Properties" || tab === "Permissions") ? (
        <div className="notice">
          Some fields could not be read from Floci: {cfg.unavailable.join(", ")}
          .
        </div>
      ) : null}
    </>
  );

  if (tab === "Properties") {
    return (
      <div className="s3TabStack">
        {banner}
        <section className="box">
          <div className="row">
            <h2>Bucket overview</h2>
            <button disabled={busy} onClick={() => void load()}>
              Refresh
            </button>
          </div>
          <dl className="compact">
            <div>
              <dt>AWS Region</dt>
              <dd>
                {regions[regionLabel] || ""} {regionLabel}
              </dd>
            </div>
            <div>
              <dt>Amazon Resource Name (ARN)</dt>
              <dd>
                <code>{arn}</code>{" "}
                <button className="link" onClick={() => copy(arn)}>
                  Copy
                </button>
              </dd>
            </div>
          </dl>
        </section>

        <section className="box">
          <h2>Bucket Versioning</h2>
          <p className="muted">
            Keep multiple variants of an object in the same bucket.
          </p>
          <div className="choices">
            <label>
              <input
                type="radio"
                checked={versioning !== "Enabled"}
                onChange={() => setVersioning("Suspended")}
              />{" "}
              Suspend / Disable
            </label>
            <label>
              <input
                type="radio"
                checked={versioning === "Enabled"}
                onChange={() => setVersioning("Enabled")}
              />{" "}
              Enable
            </label>
          </div>
          <div className="tools end">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setVersioning",
                  { Arg: versioning },
                  `Bucket versioning set to ${versioning}.`,
                )
              }
            >
              Save versioning
            </button>
          </div>
        </section>

        <section className="box">
          <h2>Default encryption</h2>
          <p className="muted">
            Applied to new objects stored in this bucket (emulated metadata).
          </p>
          <div className="choices">
            <label>
              <input
                type="radio"
                checked={encryption === "AES256"}
                onChange={() => setEncryption("AES256")}
              />{" "}
              SSE-S3 (AES256)
            </label>
            <label>
              <input
                type="radio"
                checked={encryption === "aws:kms"}
                onChange={() => setEncryption("aws:kms")}
              />{" "}
              SSE-KMS (aws:kms)
            </label>
            <label>
              <input
                type="radio"
                checked={encryption === "none"}
                onChange={() => setEncryption("none")}
              />{" "}
              None / remove rule
            </label>
          </div>
          <div className="tools end">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setEncryption",
                  { Arg: encryption },
                  `Default encryption updated (${encryption}).`,
                )
              }
            >
              Save encryption
            </button>
          </div>
        </section>

        <section className="box">
          <h2>Tags ({tags.length})</h2>
          {tags.map((t, i) => (
            <div className="tools" key={i}>
              <input
                placeholder="Key"
                aria-label="Bucket tag key"
                value={t.Key}
                onChange={(e) =>
                  setTags(
                    tags.map((x, j) =>
                      j === i ? { ...x, Key: e.target.value } : x,
                    ),
                  )
                }
              />
              <input
                placeholder="Value"
                aria-label="Bucket tag value"
                value={t.Value}
                onChange={(e) =>
                  setTags(
                    tags.map((x, j) =>
                      j === i ? { ...x, Value: e.target.value } : x,
                    ),
                  )
                }
              />
              <button onClick={() => setTags(tags.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          <div className="tools">
            <button
              disabled={tags.length >= 50}
              onClick={() => setTags([...tags, { Key: "", Value: "" }])}
            >
              Add tag
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setBucketTags",
                  { Settings: { Tags: tags } },
                  "Bucket tags saved.",
                )
              }
            >
              Save tags
            </button>
          </div>
        </section>

        <div className="widgets">
          <section className="box">
            <h2>Transfer acceleration</h2>
            <div className="choices">
              <label>
                <input
                  type="radio"
                  checked={accelerate !== "Enabled"}
                  onChange={() => setAccelerate("Suspended")}
                />{" "}
                Suspend
              </label>
              <label>
                <input
                  type="radio"
                  checked={accelerate === "Enabled"}
                  onChange={() => setAccelerate("Enabled")}
                />{" "}
                Enable
              </label>
            </div>
            <div className="tools end">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void save(
                    "setAccelerate",
                    { Arg: accelerate },
                    `Transfer acceleration ${accelerate}.`,
                  )
                }
              >
                Save acceleration
              </button>
            </div>
          </section>

          <section className="box">
            <h2>Requester pays</h2>
            <div className="choices">
              <label>
                <input
                  type="radio"
                  checked={payer !== "Requester"}
                  onChange={() => setPayer("BucketOwner")}
                />{" "}
                Disable (BucketOwner)
              </label>
              <label>
                <input
                  type="radio"
                  checked={payer === "Requester"}
                  onChange={() => setPayer("Requester")}
                />{" "}
                Enable (Requester)
              </label>
            </div>
            <div className="tools end">
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void save(
                    "setRequestPayment",
                    { Arg: payer },
                    `Request payment set to ${payer}.`,
                  )
                }
              >
                Save requester pays
              </button>
            </div>
          </section>
        </div>

        <section className="box">
          <h2>Static website hosting</h2>
          <label>
            <input
              type="checkbox"
              checked={website.enabled}
              onChange={(e) =>
                setWebsite({ ...website, enabled: e.target.checked })
              }
            />{" "}
            Enable static website hosting
          </label>
          {website.enabled && (
            <div className="tools">
              <label>
                Index document
                <input
                  value={website.indexDocument}
                  onChange={(e) =>
                    setWebsite({ ...website, indexDocument: e.target.value })
                  }
                />
              </label>
              <label>
                Error document
                <input
                  value={website.errorDocument}
                  onChange={(e) =>
                    setWebsite({ ...website, errorDocument: e.target.value })
                  }
                />
              </label>
            </div>
          )}
          <div className="tools end">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setWebsite",
                  { Arg: JSON.stringify(website) },
                  website.enabled
                    ? "Static website hosting enabled."
                    : "Static website hosting disabled.",
                )
              }
            >
              Save website config
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (tab === "Permissions") {
    const relaxing = !pubBlock.every(Boolean);
    return (
      <div className="s3TabStack">
        {banner}
        <section className="box">
          <div className="row">
            <h2>Block public access (bucket settings)</h2>
            <button disabled={busy} onClick={() => void load()}>
              Refresh
            </button>
          </div>
          <label>
            <input
              type="checkbox"
              checked={pubBlock.every(Boolean)}
              onChange={(e) => {
                setPubBlock(Array(4).fill(e.target.checked));
                setPubAck(false);
              }}
            />{" "}
            <b>Block all public access</b>
          </label>
          <div className="indent">
            {blockNames.map((label, i) => (
              <label key={label}>
                <input
                  type="checkbox"
                  checked={!!pubBlock[i]}
                  onChange={() => {
                    setPubBlock(pubBlock.map((v, j) => (j === i ? !v : v)));
                    setPubAck(false);
                  }}
                />{" "}
                {label}
              </label>
            ))}
          </div>
          {relaxing && (
            <label className="notice">
              <input
                type="checkbox"
                checked={pubAck}
                onChange={(e) => setPubAck(e.target.checked)}
              />{" "}
              I acknowledge that relaxing Block Public Access may allow public
              policies inside this local emulator.
            </label>
          )}
          <div className="tools end">
            <button
              className="primary"
              disabled={busy || (relaxing && !pubAck)}
              onClick={() =>
                void save(
                  "setPublicAccess",
                  {
                    Settings: { Public: pubBlock },
                    Confirm: pubAck ? "acknowledge" : "",
                  },
                  "Block Public Access settings updated.",
                )
              }
            >
              Save public access
            </button>
          </div>
        </section>

        <section className="box">
          <h2>Object Ownership</h2>
          <div className="choices">
            {[
              ["BucketOwnerEnforced", "ACLs disabled (recommended)"],
              ["BucketOwnerPreferred", "ACLs enabled · Bucket owner preferred"],
              ["ObjectWriter", "ACLs enabled · Object writer"],
            ].map(([val, desc]) => (
              <label key={val}>
                <input
                  type="radio"
                  checked={ownership === val}
                  onChange={() => setOwnership(val)}
                />{" "}
                <b>{val}</b>
                <small>{desc}</small>
              </label>
            ))}
          </div>
          <div className="tools end">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setOwnership",
                  { Arg: ownership },
                  `Object ownership set to ${ownership}.`,
                )
              }
            >
              Save ownership
            </button>
          </div>
        </section>

        <section className="box">
          <div className="row">
            <h2>Bucket policy (JSON)</h2>
            <div className="tools">
              <button onClick={() => setPolicyText(POLICY_TEMPLATE(bucket))}>
                Insert sample policy
              </button>
              <button
                onClick={() => {
                  try {
                    setPolicyText(
                      JSON.stringify(JSON.parse(policyText), null, 2),
                    );
                  } catch {
                    setErr("Invalid JSON syntax.");
                  }
                }}
              >
                Format JSON
              </button>
            </div>
          </div>
          <textarea
            rows={9}
            aria-label="Bucket policy JSON"
            value={policyText}
            placeholder="Paste an IAM bucket policy JSON document..."
            onChange={(e) => setPolicyText(e.target.value)}
          />
          <small>
            Note: Floci enforces Block Public Policy — a Principal:&quot;*&quot;
            policy requires relaxing Block Public Access first.
          </small>
          <div className="tools end">
            <button
              disabled={busy || !policyText}
              onClick={() =>
                void save("setPolicy", { Arg: "" }, "Bucket policy deleted.")
              }
            >
              Delete policy
            </button>
            <button
              className="primary"
              disabled={busy || !policyText.trim()}
              onClick={() =>
                void save(
                  "setPolicy",
                  { Arg: policyText },
                  "Bucket policy saved.",
                )
              }
            >
              Save policy
            </button>
          </div>
        </section>

        <section className="box">
          <div className="row">
            <h2>Cross-origin resource sharing (CORS)</h2>
            <button onClick={() => setCorsText(CORS_TEMPLATE)}>
              Insert sample CORS
            </button>
          </div>
          <textarea
            rows={9}
            aria-label="CORS JSON array"
            value={corsText}
            placeholder="[]"
            onChange={(e) => setCorsText(e.target.value)}
          />
          <div className="tools end">
            <button
              disabled={busy || !corsText}
              onClick={() =>
                void save(
                  "setCORS",
                  { Arg: "[]" },
                  "CORS configuration cleared.",
                )
              }
            >
              Delete CORS
            </button>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void save(
                  "setCORS",
                  { Arg: corsText || "[]" },
                  "CORS configuration saved.",
                )
              }
            >
              Save CORS
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (tab === "Metrics") {
    const total = metrics?.totalBytes || 0;
    return (
      <div className="s3TabStack">
        {banner}
        <section className="box">
          <div className="row">
            <h2>Observed storage metrics</h2>
            <button disabled={busy} onClick={() => void load()}>
              Refresh
            </button>
          </div>
          {metrics ? (
            <>
              <div className="s3StatRow">
                <div className="s3Stat">
                  <span>Total objects</span>
                  <strong>{metrics.totalObjects}</strong>
                </div>
                <div className="s3Stat">
                  <span>Total size</span>
                  <strong>{size(metrics.totalBytes)}</strong>
                </div>
                <div className="s3Stat">
                  <span>Average object size</span>
                  <strong>{size(metrics.averageBytes)}</strong>
                </div>
                <div className="s3Stat">
                  <span>Folder prefixes</span>
                  <strong>{metrics.prefixes}</strong>
                </div>
              </div>
              {metrics.truncated && (
                <small>
                  Computed from the first 2,000 objects in this bucket.
                </small>
              )}
              <h3>Storage class breakdown</h3>
              {Object.entries(metrics.storageClasses).length ? (
                Object.entries(metrics.storageClasses).map(([cls, bytes]) => (
                  <div className="s3BarRow" key={cls}>
                    <span>{cls}</span>
                    <div className="s3BarTrack">
                      <div
                        className="s3BarFill"
                        style={{
                          width: `${total ? Math.max(3, (bytes / total) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <small>{size(bytes)}</small>
                  </div>
                ))
              ) : (
                <p className="muted">No objects stored yet.</p>
              )}
              <h3>Largest objects</h3>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Key</th>
                      <th>Storage class</th>
                      <th>Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.largest.length ? (
                      metrics.largest.map((o) => (
                        <tr key={o.Key}>
                          <td>{o.Key}</td>
                          <td>{o.StorageClass || "STANDARD"}</td>
                          <td>{size(o.Size)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={3}>No objects in this bucket.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p role="status">Calculating live storage metrics…</p>
          )}
        </section>

        <section className="box">
          <h2>Request metrics configurations</h2>
          <p className="muted">
            No synthetic traffic graphs are fabricated. Manage real S3 metrics
            filter configurations below.
          </p>
          {metrics?.configs.map((mc) => (
            <div className="row" key={mc.id}>
              <span>
                <b>{mc.id}</b> · Prefix: <code>{mc.prefix || "(all)"}</code>
              </span>
              <button
                disabled={busy}
                onClick={() =>
                  void save(
                    "deleteMetricsConfig",
                    { Arg: mc.id },
                    `Deleted metrics filter "${mc.id}".`,
                  )
                }
              >
                Delete
              </button>
            </div>
          ))}
          <div className="tools">
            <input
              placeholder="Filter ID (e.g. EntireBucket)"
              value={newMetricId}
              onChange={(e) => setNewMetricId(e.target.value)}
            />
            <input
              placeholder="Prefix filter (optional)"
              value={newMetricPrefix}
              onChange={(e) => setNewMetricPrefix(e.target.value)}
            />
            <button
              className="primary"
              disabled={busy || !newMetricId.trim()}
              onClick={() => {
                void save(
                  "putMetricsConfig",
                  {
                    Arg: JSON.stringify({
                      id: newMetricId.trim(),
                      prefix: newMetricPrefix.trim(),
                    }),
                  },
                  `Saved metrics filter "${newMetricId.trim()}".`,
                );
                setNewMetricId("");
                setNewMetricPrefix("");
              }}
            >
              Add metrics filter
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (tab === "Management") {
    return (
      <div className="s3TabStack">
        {banner}
        <section className="box">
          <div className="row">
            <h2>Lifecycle rules ({rules.length})</h2>
            <button disabled={busy} onClick={() => void load()}>
              Refresh
            </button>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Rule ID</th>
                  <th>Status</th>
                  <th>Prefix</th>
                  <th>Expiration (days)</th>
                  <th>Noncurrent (days)</th>
                  <th>Abort multipart (days)</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rules.length ? (
                  rules.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <b>{r.id}</b>
                      </td>
                      <td>{r.status}</td>
                      <td>{r.prefix || "(all objects)"}</td>
                      <td>{r.expirationDays || "–"}</td>
                      <td>{r.noncurrentDays || "–"}</td>
                      <td>{r.abortMultipartDays || "–"}</td>
                      <td>
                        <button
                          disabled={busy}
                          onClick={() =>
                            void save(
                              "setLifecycle",
                              {
                                Arg: JSON.stringify(
                                  rules.filter((x) => x.id !== r.id),
                                ),
                              },
                              `Removed lifecycle rule "${r.id}".`,
                            )
                          }
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>No lifecycle rules configured.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <h3>Create lifecycle rule</h3>
          <div className="tools">
            <input
              placeholder="Rule ID (e.g. expire-logs)"
              value={newRule.id}
              onChange={(e) => setNewRule({ ...newRule, id: e.target.value })}
            />
            <select
              value={newRule.status}
              onChange={(e) =>
                setNewRule({ ...newRule, status: e.target.value })
              }
            >
              <option value="Enabled">Enabled</option>
              <option value="Disabled">Disabled</option>
            </select>
            <input
              placeholder="Prefix (optional, e.g. logs/)"
              value={newRule.prefix}
              onChange={(e) =>
                setNewRule({ ...newRule, prefix: e.target.value })
              }
            />
          </div>
          <div className="tools">
            <label>
              Expire after (days)
              <input
                type="number"
                min={0}
                value={newRule.expirationDays || 0}
                onChange={(e) =>
                  setNewRule({
                    ...newRule,
                    expirationDays: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
            <label>
              Noncurrent expire (days)
              <input
                type="number"
                min={0}
                value={newRule.noncurrentDays || 0}
                onChange={(e) =>
                  setNewRule({
                    ...newRule,
                    noncurrentDays: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
            <label>
              Abort multipart (days)
              <input
                type="number"
                min={0}
                value={newRule.abortMultipartDays || 0}
                onChange={(e) =>
                  setNewRule({
                    ...newRule,
                    abortMultipartDays: Number(e.target.value) || 0,
                  })
                }
              />
            </label>
          </div>
          <div className="tools end">
            <button
              className="primary"
              disabled={busy || !newRule.id.trim()}
              onClick={() => {
                const next = [
                  ...rules.filter((r) => r.id !== newRule.id.trim()),
                  { ...newRule, id: newRule.id.trim() },
                ];
                void save(
                  "setLifecycle",
                  { Arg: JSON.stringify(next) },
                  `Saved lifecycle rule "${newRule.id.trim()}".`,
                );
                setNewRule({
                  id: "",
                  status: "Enabled",
                  prefix: "",
                  expirationDays: 30,
                  noncurrentDays: 0,
                  abortMultipartDays: 7,
                });
              }}
            >
              Add / update rule
            </button>
          </div>
        </section>
      </div>
    );
  }

  // Access Points tab
  return (
    <div className="s3TabStack">
      {banner}
      <section className="box">
        <div className="row">
          <h2>Access Points ({aps?.items.length || 0})</h2>
          <button disabled={busy} onClick={() => void load()}>
            Refresh
          </button>
        </div>
        {aps?.unavailable ? (
          <div className="notice">
            Floci S3 Control endpoint returned: {aps.unavailable}. Access point
            management requires an active `s3control` handler on the local
            loopback port.
          </div>
        ) : (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Network origin</th>
                    <th>Alias</th>
                    <th>ARN</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {aps?.items.length ? (
                    aps.items.map((ap) => (
                      <tr key={ap.name}>
                        <td>
                          <b>{ap.name}</b>
                        </td>
                        <td>{ap.networkOrigin || "Internet"}</td>
                        <td>{ap.alias || "–"}</td>
                        <td>{ap.arn || "–"}</td>
                        <td>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void save(
                                "deleteAccessPoint",
                                { Arg: ap.name },
                                `Deleted access point "${ap.name}".`,
                              )
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        No access points configured for this bucket.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="tools">
              <input
                placeholder="New access point name"
                value={newApName}
                onChange={(e) => setNewApName(e.target.value)}
              />
              <button
                className="primary"
                disabled={busy || !newApName.trim()}
                onClick={() => {
                  void save(
                    "createAccessPoint",
                    { Arg: newApName.trim() },
                    `Created access point "${newApName.trim()}".`,
                  );
                  setNewApName("");
                }}
              >
                Create access point
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
