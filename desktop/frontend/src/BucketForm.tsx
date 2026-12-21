import { useRef, useState } from "react";
import { bucketError } from "./rules";
import { regions } from "./Console";
import type { Call } from "./launch";
export type Settings = {
  Versioning: boolean;
  Ownership: boolean;
  Encryption: boolean;
  Public: boolean[];
  Tags: { Key: string; Value: string }[];
};
export type Props = {
  Versioning: string;
  Ownership: string;
  Encryption: string;
  Tags: Settings["Tags"] | null;
  BlockPublicAcls: boolean;
  IgnorePublicAcls: boolean;
  BlockPublicPolicy: boolean;
  RestrictPublicBuckets: boolean;
  Unavailable: string[] | null;
};
export const blockNames = [
  "Block public access granted through new access control lists (ACLs)",
  "Ignore public access granted through any ACLs",
  "Block new public bucket or access point policies",
  "Restrict public and cross-account access through public policies",
];
export function BucketForm({
  api,
  region,
  buckets,
  exit,
}: {
  api: Call;
  region: string;
  buckets: string[];
  exit: (bucket?: string) => void;
}) {
  const [name, setName] = useState(""),
    [s, set] = useState<Settings>({
      Versioning: false,
      Ownership: true,
      Encryption: true,
      Public: [true, true, true, true],
      Tags: [],
    }),
    [ack, approve] = useState(false),
    [problem, fail] = useState(""),
    [busy, wait] = useState(false),
    [retry, resume] = useState(""),
    [source, select] = useState("");
  const lock = useRef(false);
  const warning = bucketError(name),
    dup =
      s.Tags.length > 50 ||
      s.Tags.some(
        (tag, i) =>
          !tag.Key.trim() ||
          tag.Key.startsWith("aws:") ||
          s.Tags.findIndex((t) => t.Key === tag.Key) !== i,
      );
  const tagError =
    s.Tags.length > 50
      ? "Enter up to 50 tags."
      : s.Tags.some((t) => t.Key.startsWith("aws:"))
        ? "Tag keys cannot start with aws:."
        : "Enter unique nonempty tag keys.";
  async function create() {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const result = await api<{ Retry: string; Errors?: string[] }>("create", {
        Bucket: name,
        Token: retry,
        Settings: s,
        Confirm: ack ? "acknowledge" : "",
      });
      if (result.Retry) {
        resume(result.Retry);
        fail(
          "Bucket created. Incomplete settings: " + result.Errors?.join(", "),
        );
        return;
      }
      exit(name);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  async function copySettings() {
    wait(true);
    try {
      const info = await api<Props>("properties", { Bucket: source });
      if (info.Unavailable?.length) {
        fail(
          "Unavailable settings were skipped. Review " +
            info.Unavailable.join(", "),
        );
      }
      set({
        ...s,
        ...(!info.Unavailable?.includes("publicAccessBlock")
          ? {
              Public: [
                info.BlockPublicAcls,
                info.IgnorePublicAcls,
                info.BlockPublicPolicy,
                info.RestrictPublicBuckets,
              ],
            }
          : {}),
        ...(!info.Unavailable?.includes("versioning")
          ? { Versioning: info.Versioning === "Enabled" }
          : {}),
        ...(!info.Unavailable?.includes("tagging")
          ? { Tags: info.Tags || [] }
          : {}),
      });
      approve(false);
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <form
      className="create"
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <h1>Create bucket</h1>
      <p>Buckets are containers for data stored in S3.</p>
      <fieldset disabled={busy || !!retry}>
        <section className="box">
          <h2>General configuration</h2>
          <h3>AWS Region</h3>
          {regions[region]} {region}
          <h3>
            Bucket type <small>Info</small>
          </h3>
          <div className="choices">
            <label>
              <input type="radio" checked readOnly /> General purpose{" "}
              <small>
                Use multiple storage classes for most access patterns.
              </small>
            </label>
            <label>
              <input type="radio" disabled /> Directory{" "}
              <small>S3 Express One Zone is unavailable in this editor.</small>
            </label>
          </div>
          <h3>
            Bucket namespace <small>Info</small>
          </h3>
          <label>
            <input type="radio" checked readOnly /> Global namespace
          </label>
          <small>Unique within this local Floci installation.</small>
          <label>
            <input type="radio" disabled /> Account Regional namespace
          </label>
          <small>Not verified on this stack.</small>
          <h3>
            Bucket name <small>Info</small>
          </h3>
          <input
            aria-label="Bucket name"
            required
            value={name}
            placeholder="my-local-bucket"
            onChange={(e) => setName(e.target.value)}
            aria-invalid={!!name && !!warning}
          />
          <small className={name && warning ? "bad" : ""}>
            {warning || "The bucket name cannot be changed after creation."}
          </small>
          <h3>
            Copy settings from existing bucket <em>– optional</em>
          </h3>
          <select value={source} onChange={(e) => select(e.target.value)}>
            <option value="">Choose bucket</option>
            {buckets.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>{" "}
          <button type="button" disabled={!source} onClick={copySettings}>
            Copy settings
          </button>
          <small>
            Copies Block Public Access, versioning and tags when available.
          </small>
        </section>
        <section className="box">
          <h2>Object Ownership</h2>
          <div className="choices">
            <label>
              <input type="radio" checked readOnly /> ACLs disabled
              (recommended)<small>Bucket owner enforced</small>
            </label>
            <label>
              <input type="radio" disabled /> ACLs enabled
              <small>ACL editing is unavailable.</small>
            </label>
          </div>
          <p>
            Vertex requests and reads back this setting. Local enforcement can
            differ from AWS.
          </p>
        </section>
        <section className="box">
          <h2>Block Public Access settings for this bucket</h2>
          <label>
            <input
              type="checkbox"
              checked={s.Public.every(Boolean)}
              onChange={(e) => {
                set({ ...s, Public: Array(4).fill(e.target.checked) });
                approve(false);
              }}
            />{" "}
            <b>Block all public access</b>
          </label>
          <div className="indent">
            {blockNames.map((text, i) => (
              <label key={text}>
                <input
                  type="checkbox"
                  checked={s.Public[i]}
                  onChange={() => {
                    set({
                      ...s,
                      Public: s.Public.map((v, j) => (i === j ? !v : v)),
                    });
                    approve(false);
                  }}
                />{" "}
                {text}
              </label>
            ))}
          </div>
          <small>
            Settings apply inside Floci. The Docker port stays on loopback.
          </small>
          {!s.Public.every(Boolean) && (
            <label className="notice">
              <input
                type="checkbox"
                required
                checked={ack}
                onChange={(e) => approve(e.target.checked)}
              />{" "}
              I acknowledge that objects may become public within the local
              emulator.
            </label>
          )}
        </section>
        <section className="box">
          <h2>Bucket Versioning</h2>
          {[false, true].map((v) => (
            <label key={String(v)}>
              <input
                type="radio"
                checked={s.Versioning === v}
                onChange={() => set({ ...s, Versioning: v })}
              />{" "}
              {v ? "Enable" : "Disable"}
            </label>
          ))}
        </section>
        <section className="box">
          <h2>
            Tags <em>– optional</em>
          </h2>
          {s.Tags.map((t, i) => (
            <div className="tools" key={i}>
              {(["Key", "Value"] as const).map((k) => (
                <input
                  key={k}
                  placeholder={k}
                  aria-label={k}
                  value={t[k]}
                  onChange={(e) =>
                    set({
                      ...s,
                      Tags: s.Tags.map((x, j) =>
                        i === j ? { ...x, [k]: e.target.value } : x,
                      ),
                    })
                  }
                />
              ))}
              <button
                type="button"
                onClick={() =>
                  set({ ...s, Tags: s.Tags.filter((_, j) => j !== i) })
                }
              >
                Remove
              </button>
            </div>
          ))}
          {dup && <p className="bad">{tagError}</p>}
          <button
            type="button"
            disabled={s.Tags.length >= 50}
            onClick={() =>
              set({ ...s, Tags: [...s.Tags, { Key: "", Value: "" }] })
            }
          >
            Add tag
          </button>
        </section>
        <section className="box">
          <h2>Default encryption</h2>
          <label>
            <input type="radio" readOnly checked /> Server-side encryption with
            Amazon S3 managed keys (SSE-S3)
          </label>
          <label>
            <input type="radio" disabled /> AWS KMS keys (SSE-KMS)
          </label>
          <small>
            Emulated configuration only. Disk encryption is not verified.
          </small>
        </section>
        <details className="box">
          <summary>Advanced settings</summary>
          <p>
            Object Lock is unavailable. This editor does not set retention
            controls.
          </p>
        </details>
      </fieldset>
      {problem && <p role="alert">{problem}</p>}
      <div className="tools end">
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => exit(retry ? name : undefined)}
        >
          {retry ? "Keep bucket" : "Cancel"}
        </button>
        <button className="primary" disabled={busy || !!warning || dup}>
          {retry ? "Retry incomplete settings" : "Create bucket"}
        </button>
      </div>
    </form>
  );
}
