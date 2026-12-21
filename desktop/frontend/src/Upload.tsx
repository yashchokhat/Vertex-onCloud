import { useState, useEffect, useRef } from "react";
import type { Call } from "./launch";
type FileRow = {
  Key: string;
  Token: string;
  Size: number;
  Conflict: boolean;
  status?: string;
  error?: string;
};
export const size = (n: number) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
export function Upload({
  api,
  bucket,
  prefix,
  exit,
  note,
}: {
  api: Call;
  bucket: string;
  prefix: string;
  exit: () => void;
  note: (s: string) => void;
}) {
  const [rows, set] = useState<FileRow[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [overwrite, allow] = useState(false),
    [started, begin] = useState(false),
    [bytes, progress] = useState(0),
    [adding, scan] = useState(false);
  const stopped = useRef(false),
    lock = useRef(false);
  const success = rows.filter((r) => r.status === "Uploaded"),
    failed = rows.filter((r) => r.error),
    todo = rows.filter((r) => r.status !== "Uploaded"),
    total = rows.reduce((n, r) => n + r.Size, 0),
    done = success.reduce((n, r) => n + r.Size, 0);
  async function add(Arg: string) {
    if (lock.current || started) return;
    lock.current = true;
    scan(true);
    fail("");
    try {
      const files = await api<FileRow[]>("pick", { Arg, Prefix: prefix });
      let skipped = false;
      set((old) => {
        const seen = new Set(old.map((o) => o.Key));
        const next: FileRow[] = [];
        for (const f of files) {
          if (seen.has(f.Key)) {
            skipped = true;
            continue;
          }
          seen.add(f.Key);
          next.push(f);
        }
        return [...old, ...next];
      });
      allow(false);
      if (skipped)
        fail(
          "Skipped duplicate destination keys. Remove the original to replace it.",
        );
    } catch (e) {
      fail(String(e));
    } finally {
      scan(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    const drop = () => void add("drop");
    window.addEventListener("vertex-drop", drop);
    return () => window.removeEventListener("vertex-drop", drop);
  });
  const refs = useRef(rows);
  refs.current = rows;
  useEffect(
    () => () => {
      stopped.current = true;
      for (const r of refs.current)
        void api("discard", { Token: r.Token }).catch(() => {});
    },
    [],
  );
  async function run() {
    if (lock.current) return;
    lock.current = true;
    begin(true);
    wait(true);
    stopped.current = false;
    let count = 0;
    for (const row of todo) {
      if (stopped.current) break;
      const patch = (status: string, error = "") =>
        set((xs) =>
          xs.map((r) =>
            r.Token === row.Token
              ? {
                  ...r,
                  status,
                  error,
                  Conflict: r.Conflict || error.includes("Object exists"),
                }
              : r,
          ),
        );
      patch("Uploading");
      progress(0);
      const timer = setInterval(
        () =>
          void api<number>("progress")
            .then(progress)
            .catch(() => {}),
        250,
      );
      try {
        await api("upload", {
          Token: row.Token,
          Key: row.Key,
          Overwrite: overwrite && row.Conflict,
        });
        patch("Uploaded");
        count++;
      } catch (e) {
        patch("Failed", String(e));
      } finally {
        clearInterval(timer);
        progress(0);
      }
    }
    wait(false);
    lock.current = false;
    note(count + " files uploaded to s3://" + bucket + "/" + prefix);
  }
  return (
    <>
      <h1>{started ? "Upload status" : "Upload"}</h1>
      <section className="box">
        <div className="row">
          <h2>Files and folders ({rows.length})</h2>
          {!started && (
            <div className="tools">
              <button disabled={adding} onClick={() => add("files")}>
                Add files
              </button>
              <button disabled={adding} onClick={() => add("folder")}>
                Add folder
              </button>
            </div>
          )}
        </div>
        {!started && (
          <p className="drop">
            {adding
              ? "Checking destination keys…"
              : "Drop files or folders here, or choose them above."}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Destination key</th>
                <th>Size</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.Token}>
                  <td>{r.Key}</td>
                  <td>{size(r.Size)}</td>
                  <td>
                    {r.error ||
                      r.status ||
                      (r.Conflict ? "Already exists" : "Ready")}
                    {r.status === "Uploading" && (
                      <progress value={bytes} max={r.Size || 1} />
                    )}
                  </td>
                  <td>
                    {!busy && r.status !== "Uploaded" && (
                      <button
                        onClick={() => {
                          void api("discard", { Token: r.Token });
                          set(rows.filter((x) => x !== r));
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {started && (
          <p role="status">
            <progress max={total || 1} value={done + bytes} />{" "}
            {size(done + bytes)} / {size(total)} · {success.length} successful ·{" "}
            {failed.length} failed · {todo.length - failed.length} remaining
          </p>
        )}
        {todo.some((r) => r.Conflict) && (
          <label>
            <input
              type="checkbox"
              checked={overwrite}
              onChange={(e) => allow(e.target.checked)}
            />{" "}
            Replace listed objects that already exist
          </label>
        )}
      </section>
      <section className="box">
        <h2>Destination</h2>
        <code>
          s3://{bucket}/{prefix}
        </code>
      </section>
      <details className="box">
        <summary>Upload settings</summary>
        <p>
          Content type follows the file extension. Storage class and encryption
          use bucket defaults. Single uploads up to 5 GiB.
        </p>
      </details>
      <div className="tools end">
        {busy ? (
          <button
            onClick={() => {
              stopped.current = true;
              void api("cancelTransfer");
            }}
          >
            Cancel
          </button>
        ) : (
          <>
            <button disabled={adding} onClick={exit}>
              {started ? "Close" : "Cancel"}
            </button>
            {(!started || todo.length > 0) && (
              <button
                disabled={
                  adding ||
                  !todo.length ||
                  (!overwrite && todo.some((r) => r.Conflict))
                }
                onClick={run}
                className="primary"
              >
                {started ? "Retry unfinished" : "Upload"}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}
