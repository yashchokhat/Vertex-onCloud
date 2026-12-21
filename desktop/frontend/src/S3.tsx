import { useState, useEffect, useRef, type RefObject } from "react";
import type { Call } from "./launch";
import { BucketForm } from "./BucketForm";
import { S3Tabs } from "./S3Tabs";
import { Upload, size } from "./Upload";
import { Icon, Modal, regions } from "./Console";
import { ServiceIcon } from "./ServiceIcons";
import { relativePrefixes, objectPhrase } from "./rules";
type Bucket = { Name: string; BucketRegion: string; CreationDate: string };
type Item = {
  Key: string;
  Version: string;
  Size: number;
  LastModified: string;
  ETag: string;
  StorageClass: string;
  Folder: boolean;
  Marker: boolean;
  ContentType: string;
};
type Detail = { Object: Item; Text?: string; Image?: string };
const date = (v: string) =>
  v && !isNaN(Date.parse(v)) ? new Date(v).toLocaleString() : "Unknown";
const tabs = [
  "Objects",
  "Properties",
  "Permissions",
  "Metrics",
  "Management",
  "Access Points",
];
const identity = (o: Item) => JSON.stringify([o.Key, o.Version]);
export function S3({
  call,
  region,
  dirty,
  copy,
  note,
  home,
  help,
}: {
  call: Call;
  region: string;
  dirty: RefObject<boolean>;
  copy: (v: string) => void;
  note: (s: string) => void;
  home: () => void;
  help: () => void;
}) {
  const [rail, toggle] = useState(true),
    [buckets, setBuckets] = useState<Bucket[]>([]),
    [selected, select] = useState(""),
    [bucket, choose] = useState(""),
    [filter, search] = useState(""),
    [sort, order] = useState<keyof Bucket>("Name"),
    [desc, reverse] = useState(false),
    [page, go] = useState(0),
    [limit, per] = useState(20),
    [col, showCol] = useState(true);
  const [prefix, path] = useState(""),
    [keys, query] = useState(""),
    [versions, showVersions] = useState(false),
    [history, stack] = useState<string[]>([""]),
    [next, more] = useState(""),
    [items, list] = useState<Item[]>([]),
    [sel, mark] = useState<Item[]>([]),
    [tab, show] = useState("Objects"),
    [detail, open] = useState<Detail>(),
    [form, edit] = useState(""),
    [modal, dialog] = useState(""),
    [text, type] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [loading, load] = useState(true),
    [tick, refresh] = useState(0),
    [notice, tell] = useState(""),
    [link, target] = useState(""),
    [folder, name] = useState(""),
    [destKey, setDestKey] = useState(""),
    [destBucket, setDestBucket] = useState(""),
    [objTags, setObjTags] = useState<{ Key: string; Value: string }[]>([]),
    [down, progress] = useState<number>();
  const scroll = useRef(0),
    lock = useRef(false),
    one = sel.length === 1 ? sel[0] : undefined,
    usable = one && !one.Folder && !one.Marker,
    chosen = bucket || selected;
  const api: Call = (method, fields) =>
    call(method, { Region: region, Bucket: bucket, ...fields });
  const reload = () => {
    refresh((n) => n + 1);
    mark([]);
    select("");
  };
  function reset() {
    stack([""]);
    mark([]);
    query("");
    open(undefined);
    fail("");
    tell("");
    target("");
  }
  function enter(b: string, p = "") {
    if (!bucket && b) scroll.current = window.scrollY;
    choose(b);
    path(p);
    reset();
    show("Objects");
    edit("");
    dirty.current = false;
    window.scrollTo(0, 0);
  }
  function change(v: string) {
    dirty.current = true;
    edit(v);
    fail("");
    tell("");
    target("");
    window.scrollTo(0, 0);
  }
  function success(v: string) {
    tell(v);
    note(v);
  }
  function ask(m: string) {
    dialog(m);
    type("");
    name("");
    setDestKey(one?.Key || "");
    setDestBucket(bucket);
    fail("");
  }
  function leave(fn: () => void) {
    if (form) {
      ask("Discard changes");
      return;
    }
    fn();
  }
  useEffect(
    () => () => {
      dirty.current = false;
    },
    [],
  );
  useEffect(() => {
    if (form || detail) return;
    let active = true;
    load(true);
    fail("");
    mark([]);
    if (bucket) {
      list([]);
      more("");
    }
    async function read() {
      try {
        if (!bucket) {
          const rows = await api<Bucket[]>("buckets");
          if (active) {
            setBuckets(rows);
            select("");
            requestAnimationFrame(() => window.scrollTo(0, scroll.current));
          }
        } else if (tab === "Objects") {
          const p = await api<{ Items: Item[]; Next: string }>("objects", {
            Prefix: prefix + keys,
            Versions: versions,
            Cursor: history.at(-1),
          });
          if (active) {
            list(p.Items);
            more(p.Next);
          }
        }
      } catch (e) {
        if (active) fail(String(e));
      } finally {
        if (active) load(false);
      }
    }
    void read();
    return () => {
      active = false;
    };
  }, [bucket, prefix, keys, versions, history, tick, tab, form, detail]);
  function back() {
    if (modal || busy) return;
    if (form) {
      ask("Discard changes");
      return;
    }
    if (detail) {
      open(undefined);
      return;
    }
    if (prefix) {
      enter(
        bucket,
        prefix
          .slice(0, -1)
          .split("/")
          .slice(0, -1)
          .map((v) => v + "/")
          .join(""),
      );
      return;
    }
    if (bucket) enter("");
    else home();
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.altKey && e.key === "ArrowLeft") || (e.metaKey && e.key === "[")) {
        e.preventDefault();
        back();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  function view(o: Item) {
    void run(async () => {
      const data = await api<Detail>("open", {
        Key: o.Key,
        Version: o.Version,
      });
      open(data);
      mark([o]);
      window.scrollTo(0, 0);
    });
  }
  function download(o: Item) {
    void run(async () => {
      progress(0);
      dirty.current = true;
      const timer = setInterval(
        () =>
          void api<number>("progress")
            .then(progress)
            .catch(() => {}),
        300,
      );
      try {
        const result = await api<string | false>("download", {
          Key: o.Key,
          Version: o.Version,
        });
        if (result) success(result);
      } finally {
        clearInterval(timer);
        progress(undefined);
        dirty.current = false;
      }
    });
  }
  const phrase =
    modal === "Delete objects"
      ? objectPhrase(sel.some((o) => !!o.Version))
      : chosen;
  async function confirm() {
    if (modal === "Discard changes") {
      edit("");
      dirty.current = false;
      dialog("");
      return;
    }
    await run(async () => {
      const action =
        modal === "Delete objects"
          ? "delete"
          : modal === "Empty bucket"
            ? "empty"
            : modal === "Create folder"
              ? "folder"
              : "deleteBucket";
      const result = await api<true | string[]>(action, {
        Bucket: chosen,
        Objects: sel,
        Key: prefix + folder + "/",
        Confirm: text,
      });
      if (Array.isArray(result) && result.length) {
        fail(result.join("\n"));
        return;
      }
      success(modal + " completed");
      dialog("");
      if (action === "empty" || action === "delete") {
        stack([""]);
        open(undefined);
      }
      reload();
    });
  }
  const sorted = buckets
    .filter((b) => b.Name.includes(filter))
    .sort((a, b) => a[sort].localeCompare(b[sort]) * (desc ? -1 : 1));
  const pages = Math.max(1, Math.ceil(sorted.length / limit)),
    current = Math.min(page, pages - 1);
  const refreshBtn = (
    <button aria-label="Refresh" disabled={busy || loading} onClick={reload}>
      <Icon name="refresh" />
    </button>
  );
  const cli = (
    <button
      className="link"
      onClick={() => run(async () => copy(await api<string>("cli")))}
    >
      Copy AWS CLI command
    </button>
  );
  const object = detail?.Object;
  const location = buckets.find((b) => b.Name === bucket)?.BucketRegion;
  const alert = error && (
    <div role="alert">
      {error} {!modal && !busy && <button onClick={reload}>Retry</button>}
    </div>
  );
  const createBtn = (
    <button className="primary" onClick={() => change("create")}>
      Create bucket
    </button>
  );
  return (
    <>
      <div className="crumb">
        <button
          aria-label="Toggle service navigation"
          className="plain"
          onClick={() => toggle(!rail)}
        >
          <Icon name="menu" />
        </button>
        <button aria-label="Back" className="plain" onClick={back}>
          ←
        </button>
        <button className="link" onClick={home}>
          Console Home
        </button>{" "}
        ›{" "}
        <button className="link" onClick={() => leave(() => enter(""))}>
          Amazon S3
        </button>{" "}
        ›{" "}
        <button className="link" onClick={() => leave(() => enter(""))}>
          Buckets
        </button>
        {bucket && (
          <>
            {" "}
            ›{" "}
            <button className="link" onClick={() => leave(() => enter(bucket))}>
              {bucket}
            </button>
          </>
        )}
        {relativePrefixes(prefix).map((f) => (
          <span key={f.key}>
            {" "}
            ›{" "}
            <button
              className="link"
              onClick={() => leave(() => enter(bucket, f.key))}
            >
              {f.name}
            </button>
          </span>
        ))}
        {form && " › " + (form === "create" ? "Create bucket" : "Upload")}
        {object && " › " + object.Key.slice(prefix.length)}
        <button className="plain" aria-label="S3 help" onClick={help}>
          <Icon name="help" />
        </button>
      </div>
      <div className="serviceLayout">
        {rail && (
          <aside className="rail">
            <div className="row">
              <span className="serviceHeaderRow">
                <ServiceIcon id="s3" size={26} />
                <h2 style={{ margin: 0 }}>Amazon S3</h2>
              </span>
              <button
                className="plain"
                aria-label="Collapse navigation"
                onClick={() => toggle(false)}
              >
                ‹
              </button>
            </div>
            <details open>
              <summary>Buckets</summary>
              <button className="link" onClick={() => leave(() => enter(""))}>
                General purpose buckets
              </button>
            </details>
            <hr />
            <details>
              <summary>Local S3 help</summary>
              <p>
                Bucket names are local to this endpoint. Copy URLs use the
                loopback address. Private objects require signed access.
              </p>
              {cli}
            </details>
          </aside>
        )}
        <main className="s3">
          {(loading || busy) && (
            <div className="vtxLoadingBar" aria-label="Loading" />
          )}
          {notice && (
            <div className="success" role="status">
              {notice}{" "}
              {link && (
                <button className="link" onClick={() => enter(link)}>
                  {link}
                </button>
              )}
              <button
                aria-label="Dismiss"
                className="plain"
                onClick={() => tell("")}
              >
                ×
              </button>
            </div>
          )}
          {down !== undefined && (
            <p role="status">
              Downloading · {size(down)}{" "}
              <button onClick={() => api("cancelTransfer")}>Cancel</button>
            </p>
          )}
          {!modal && alert}
          {form === "create" ? (
            <BucketForm
              api={api}
              region={region}
              buckets={buckets.map((x) => x.Name)}
              exit={(b) => {
                enter("");
                if (b) {
                  success("Created bucket");
                  target(b);
                }
                reload();
              }}
            />
          ) : form === "upload" ? (
            <Upload
              bucket={bucket}
              prefix={prefix}
              api={api}
              note={note}
              exit={() => {
                edit("");
                dirty.current = false;
                reset();
                reload();
              }}
            />
          ) : !bucket ? (
            <>
              <h1>
                General purpose buckets <span>({buckets.length})</span>
              </h1>
              <section className="box">
                <div className="tools end">
                  {refreshBtn}
                  <button
                    disabled={!selected}
                    title={
                      selected ? undefined : "Select a bucket to copy its ARN."
                    }
                    onClick={() => copy("arn:aws:s3:::" + selected)}
                  >
                    Copy ARN
                  </button>
                  <button
                    disabled={!selected}
                    title={selected ? undefined : "Select a bucket to empty."}
                    onClick={() => ask("Empty bucket")}
                  >
                    Empty
                  </button>
                  <button
                    disabled={!selected}
                    title={selected ? undefined : "Select a bucket to delete."}
                    onClick={() => ask("Delete bucket")}
                  >
                    Delete
                  </button>
                  {createBtn}
                </div>
                <div className="row">
                  <input
                    type="search"
                    placeholder="Find buckets by name"
                    aria-label="Find buckets by name"
                    value={filter}
                    onChange={(e) => {
                      search(e.target.value);
                      go(0);
                    }}
                  />
                  <div className="tools">
                    <button
                      className="plain"
                      aria-label="Previous"
                      disabled={!current}
                      onClick={() => go(current - 1)}
                    >
                      ‹
                    </button>
                    {current + 1} / {pages}
                    <button
                      className="plain"
                      aria-label="Next"
                      disabled={current + 1 >= pages}
                      onClick={() => go(current + 1)}
                    >
                      ›
                    </button>
                    <button
                      aria-label="Table preferences"
                      className="plain"
                      onClick={() => ask("Table preferences")}
                    >
                      <Icon name="settings" />
                    </button>
                  </div>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th />
                        {(
                          ["Name", "BucketRegion", "CreationDate"] as const
                        ).map((k, i) =>
                          i === 2 && !col ? null : (
                            <th key={k}>
                              <button
                                className="plain"
                                onClick={() => {
                                  reverse(k === sort && !desc);
                                  order(k);
                                }}
                              >
                                {["Name", "AWS Region", "Creation date"][i]}{" "}
                                {k === sort ? (desc ? "▼" : "▲") : "▾"}
                              </button>
                            </th>
                          ),
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {!loading &&
                        sorted
                          .slice(current * limit, (current + 1) * limit)
                          .map((b) => (
                            <tr
                              key={b.Name}
                              className={selected === b.Name ? "selected" : ""}
                              onClick={() => select(b.Name)}
                            >
                              <td>
                                <input
                                  type="radio"
                                  aria-label={"Select " + b.Name}
                                  checked={selected === b.Name}
                                  onChange={() => select(b.Name)}
                                />
                              </td>
                              <td>
                                <button
                                  className="link"
                                  onClick={() => enter(b.Name)}
                                >
                                  {b.Name}
                                </button>
                              </td>
                              <td>
                                {regions[b.BucketRegion]}{" "}
                                {b.BucketRegion || "Unknown"}
                              </td>
                              <td hidden={!col}>{date(b.CreationDate)}</td>
                            </tr>
                          ))}
                    </tbody>
                  </table>
                </div>
                {loading ? (
                  <p role="status">Loading buckets…</p>
                ) : !sorted.length && !error ? (
                  <div className="empty">
                    <h3>{filter ? "No matching buckets" : "No buckets"}</h3>
                    {filter ? (
                      <button onClick={() => search("")}>Clear filter</button>
                    ) : (
                      <p>
                        Create a bucket to store objects in this local account.
                      </p>
                    )}
                  </div>
                ) : (
                  <small>
                    Select a bucket to copy its ARN, empty it or delete it.
                  </small>
                )}
              </section>
            </>
          ) : object ? (
            <>
              <div className="row">
                <h1>{object.Key}</h1>
                <button className="primary" onClick={() => download(object)}>
                  Download
                </button>
              </div>
              <section className="box">
                <h2>Object overview</h2>
                <dl>
                  {Object.entries({
                    Key: object.Key,
                    Size: size(object.Size),
                    "Content type": object.ContentType,
                    "Last modified": date(object.LastModified),
                    ETag: object.ETag,
                    "Version ID": object.Version,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v || "Unknown"}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className="box">
                <h2>Preview</h2>
                {detail?.Image ? (
                  <img
                    className="preview"
                    alt={object.Key}
                    src={detail.Image}
                  />
                ) : detail?.Text !== undefined ? (
                  <pre>{detail.Text}</pre>
                ) : (
                  <p>Preview unavailable for this type or size.</p>
                )}
              </section>
              <button onClick={() => open(undefined)}>Back to objects</button>
            </>
          ) : (
            <>
              <h1>{bucket}</h1>
              <div className="tabs">
                {tabs.map((t) => (
                  <button
                    key={t}
                    aria-pressed={t === tab}
                    onClick={() => show(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {tab === "Objects" ? (
                <section className="box">
                  <div className="row">
                    <h2>
                      Objects ({items.length}
                      {next ? "+" : ""})
                    </h2>
                    <div className="tools">
                      {refreshBtn}
                      <button
                        disabled={!one}
                        title={
                          one ? undefined : "Select one object to copy its URI."
                        }
                        onClick={() => copy("s3://" + bucket + "/" + one!.Key)}
                      >
                        Copy S3 URI
                      </button>
                      <button
                        disabled={!usable}
                        title={
                          usable
                            ? undefined
                            : "Select one non-folder object to copy its local URL."
                        }
                        onClick={() =>
                          run(async () =>
                            copy(
                              await api<string>("url", {
                                Key: one!.Key,
                                Version: one!.Version,
                              }),
                            ),
                          )
                        }
                      >
                        Copy URL
                      </button>
                      <button
                        disabled={!usable || busy}
                        title={
                          usable
                            ? undefined
                            : "Select one non-folder object to download."
                        }
                        onClick={() => download(one!)}
                      >
                        Download
                      </button>
                      <button
                        disabled={!usable || busy}
                        title={
                          usable
                            ? undefined
                            : "Select one non-folder object to open."
                        }
                        onClick={() => view(one!)}
                      >
                        Open
                      </button>
                      <button
                        disabled={!sel.length || sel.some((o) => o.Folder)}
                        title={
                          !sel.length
                            ? "Select one or more objects to delete."
                            : sel.some((o) => o.Folder)
                              ? "Folder prefixes cannot be deleted as groups."
                              : undefined
                        }
                        onClick={() => ask("Delete objects")}
                      >
                        Delete
                      </button>
                      <button onClick={() => ask("Actions")}>Actions ▾</button>
                      <button onClick={() => ask("Create folder")}>
                        Create folder
                      </button>
                      <button
                        className="primary"
                        onClick={() => change("upload")}
                      >
                        Upload
                      </button>
                    </div>
                  </div>
                  <div className="row">
                    <input
                      type="search"
                      placeholder="Find objects by prefix"
                      aria-label="Find objects by prefix"
                      value={keys}
                      onChange={(e) => {
                        query(e.target.value);
                        stack([""]);
                      }}
                    />
                    <label>
                      <input
                        type="checkbox"
                        checked={versions}
                        onChange={() => {
                          showVersions(!versions);
                          stack([""]);
                        }}
                      />{" "}
                      Show versions
                    </label>
                    <div className="tools">
                      <button
                        disabled={history.length < 2}
                        onClick={() => stack(history.slice(0, -1))}
                      >
                        ‹
                      </button>
                      {history.length}
                      <button
                        disabled={!next}
                        onClick={() => stack([...history, next])}
                      >
                        ›
                      </button>
                    </div>
                  </div>
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>
                            <input
                              aria-label="Select page"
                              type="checkbox"
                              checked={
                                sel.length > 0 &&
                                sel.length ===
                                  items.filter((x) => !x.Folder).length
                              }
                              onChange={(e) =>
                                mark(
                                  e.target.checked
                                    ? items.filter((o) => !o.Folder)
                                    : [],
                                )
                              }
                            />
                          </th>
                          <th>Name</th>
                          {versions && <th>Version ID</th>}
                          <th>Type</th>
                          <th>Last modified</th>
                          <th>Size</th>
                          <th>Storage class</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((o) => (
                          <tr
                            className={sel.includes(o) ? "selected" : ""}
                            key={identity(o)}
                          >
                            <td>
                              <input
                                type="checkbox"
                                disabled={o.Folder}
                                aria-label={"Select " + o.Key}
                                checked={sel.includes(o)}
                                onChange={() =>
                                  mark(
                                    sel.includes(o)
                                      ? sel.filter((x) => x !== o)
                                      : [...sel, o],
                                  )
                                }
                              />
                            </td>
                            <td>
                              {o.Marker ? (
                                o.Key
                              ) : (
                                <button
                                  className="link"
                                  onClick={() =>
                                    o.Folder ? enter(bucket, o.Key) : view(o)
                                  }
                                >
                                  {o.Folder && <Icon name="folder" />}
                                  {o.Key.slice(prefix.length) || o.Key}
                                </button>
                              )}
                            </td>
                            {versions && <td>{o.Version || "–"}</td>}
                            <td>
                              {o.Marker
                                ? "Delete marker"
                                : o.Folder
                                  ? "Folder"
                                  : o.Key.includes(".")
                                    ? o.Key.split(".").pop()
                                    : "Object"}
                            </td>
                            <td>{date(o.LastModified)}</td>
                            <td>{o.Folder || o.Marker ? "–" : size(o.Size)}</td>
                            <td>{o.StorageClass || "–"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {loading ? (
                    <p>Loading objects…</p>
                  ) : !items.length && !error ? (
                    <div className="empty">
                      {keys
                        ? "No matching objects"
                        : "No objects in this prefix"}
                    </div>
                  ) : null}
                  <small>
                    Select one file to open or download. Folder prefixes cannot
                    be deleted as groups. Private URLs require authorization.
                  </small>
                </section>
              ) : (
                <S3Tabs
                  tab={tab}
                  bucket={bucket}
                  location={location}
                  api={api}
                  copy={copy}
                  note={note}
                />
              )}
            </>
          )}
        </main>
      </div>
      {modal && (
        <Modal title={modal} close={() => !busy && dialog("")}>
          {alert}
          {modal === "Table preferences" ? (
            <>
              <label>
                Page size{" "}
                <select
                  value={limit}
                  onChange={(e) => {
                    per(Number(e.target.value));
                    go(0);
                  }}
                >
                  {[10, 20, 50, 100].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={col}
                  onChange={() => showCol(!col)}
                />{" "}
                Creation date
              </label>
              <button onClick={() => dialog("")}>Done</button>
            </>
          ) : modal === "Actions" ? (
            <div className="s3TabStack">
              <div className="s3ActionGrid">
                <button disabled={!usable} onClick={() => ask("Copy object")}>
                  Copy object
                </button>
                <button
                  disabled={!usable}
                  onClick={() => ask("Rename / move object")}
                >
                  Rename / move
                </button>
                <button
                  disabled={!usable}
                  onClick={() => {
                    void run(async () => {
                      const ts = await api<{ Key: string; Value: string }[]>(
                        "getObjectTags",
                        { Key: one!.Key },
                      );
                      setObjTags(ts || []);
                      dialog("Edit object tags");
                    });
                  }}
                >
                  Edit object tags
                </button>
                <button
                  disabled={!one}
                  onClick={() => {
                    copy("s3://" + bucket + "/" + one!.Key);
                    dialog("");
                  }}
                >
                  Copy S3 URI
                </button>
              </div>
              <hr />
              {cli}
              <p className="muted">
                Object URLs are local and do not grant anonymous access.
              </p>
            </div>
          ) : modal === "Copy object" && one ? (
            <div className="s3TabStack">
              <p>
                Source:{" "}
                <code>
                  s3://{bucket}/{one.Key}
                </code>
              </p>
              <label>
                Destination bucket
                <select
                  value={destBucket}
                  onChange={(e) => setDestBucket(e.target.value)}
                >
                  {buckets.map((b) => (
                    <option key={b.Name} value={b.Name}>
                      {b.Name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Destination key
                <input
                  value={destKey}
                  onChange={(e) => setDestKey(e.target.value)}
                />
              </label>
              <div className="tools end">
                <button disabled={busy} onClick={() => dialog("")}>
                  Cancel
                </button>
                <button
                  className="primary"
                  disabled={busy || !destKey.trim()}
                  onClick={() =>
                    void run(async () => {
                      await api("copyObject", {
                        Key: one.Key,
                        Version: one.Version,
                        Token: destBucket,
                        Arg: destKey.trim(),
                      });
                      success(`Copied to s3://${destBucket}/${destKey.trim()}`);
                      dialog("");
                      reload();
                    })
                  }
                >
                  Copy
                </button>
              </div>
            </div>
          ) : modal === "Rename / move object" && one ? (
            <div className="s3TabStack">
              <p>
                Current key: <code>{one.Key}</code>
              </p>
              <label>
                New key (copies and deletes original)
                <input
                  value={destKey}
                  onChange={(e) => setDestKey(e.target.value)}
                />
              </label>
              <div className="tools end">
                <button disabled={busy} onClick={() => dialog("")}>
                  Cancel
                </button>
                <button
                  className="primary"
                  disabled={
                    busy || !destKey.trim() || destKey.trim() === one.Key
                  }
                  onClick={() =>
                    void run(async () => {
                      await api("renameObject", {
                        Key: one.Key,
                        Arg: destKey.trim(),
                      });
                      success(`Renamed to ${destKey.trim()}`);
                      dialog("");
                      reload();
                    })
                  }
                >
                  Rename / move
                </button>
              </div>
            </div>
          ) : modal === "Edit object tags" && one ? (
            <div className="s3TabStack">
              <p>
                Tags for <code>{one.Key}</code>
              </p>
              {objTags.map((t, i) => (
                <div className="tools" key={i}>
                  <input
                    placeholder="Key"
                    value={t.Key}
                    onChange={(e) =>
                      setObjTags(
                        objTags.map((x, j) =>
                          j === i ? { ...x, Key: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <input
                    placeholder="Value"
                    value={t.Value}
                    onChange={(e) =>
                      setObjTags(
                        objTags.map((x, j) =>
                          j === i ? { ...x, Value: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <button
                    onClick={() =>
                      setObjTags(objTags.filter((_, j) => j !== i))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="tools">
                <button
                  onClick={() =>
                    setObjTags([...objTags, { Key: "", Value: "" }])
                  }
                >
                  Add tag
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await api("setObjectTags", {
                        Key: one.Key,
                        Settings: { Tags: objTags },
                      });
                      success("Object tags saved.");
                      dialog("");
                    })
                  }
                >
                  Save tags
                </button>
              </div>
            </div>
          ) : (
            <>
              {modal === "Discard changes" ? (
                <p>Leave this page and discard the current form?</p>
              ) : modal === "Create folder" ? (
                <label>
                  Folder name
                  <input
                    autoFocus
                    value={folder}
                    onChange={(e) => name(e.target.value)}
                    placeholder="images"
                  />
                </label>
              ) : (
                <>
                  <p>
                    {modal === "Empty bucket"
                      ? "Permanently remove all objects, versions and delete markers from "
                      : modal === "Delete bucket"
                        ? "Delete the empty bucket "
                        : sel.some((o) => !!o.Version)
                          ? "Permanently delete these selected versions from "
                          : "Versioned buckets receive delete markers. Unversioned objects are permanently removed from "}
                    <b>{chosen}</b>.
                  </p>
                  {modal === "Delete objects" && (
                    <pre>
                      {sel
                        .map(
                          (o) => o.Key + (o.Version ? " · " + o.Version : ""),
                        )
                        .join("\n")}
                    </pre>
                  )}
                  <label>
                    Type <b>{phrase}</b> to confirm
                    <input
                      autoFocus
                      aria-label="Confirmation"
                      value={text}
                      onChange={(e) => type(e.target.value)}
                    />
                  </label>
                </>
              )}
              <div className="tools end">
                <button disabled={busy} onClick={() => dialog("")}>
                  Cancel
                </button>
                <button
                  disabled={
                    busy ||
                    (modal === "Create folder"
                      ? !folder.trim() || folder.includes("/")
                      : modal !== "Discard changes" && text !== phrase)
                  }
                  className="primary"
                  onClick={confirm}
                >
                  {busy ? "Working…" : modal}
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
