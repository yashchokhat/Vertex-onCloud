import { useEffect, useState, useRef, type ReactNode } from "react";
import { names, type Cloud, type Status, type Call } from "./launch";
import { S3 } from "./S3";
import { EC2 } from "./EC2";
import { Lambda } from "./Lambda";
import { ECS } from "./ECS";
import { ServiceIcon } from "./ServiceIcons";
export const regions: Record<string, string> = {
  "ap-south-1": "Asia Pacific (Mumbai)",
  "us-east-1": "US East (N. Virginia)",
  "us-east-2": "US East (Ohio)",
  "us-west-2": "US West (Oregon)",
  "eu-west-1": "Europe (Ireland)",
  "eu-central-1": "Europe (Frankfurt)",
  "ap-southeast-1": "Asia Pacific (Singapore)",
  "ap-northeast-1": "Asia Pacific (Tokyo)",
};
const catalog: Record<string, string[]> = {
  s3: ["S3", "Storage", "Store and retrieve files in buckets"],
  ec2: ["EC2", "Compute", "Virtual servers"],
  ecs: ["ECS", "Compute", "Run containerized applications"],
  lambda: ["Lambda", "Compute", "Run functions"],
  vpc: ["VPC", "Networking", "Virtual private networks"],
  iam: ["IAM", "Security", "Identity and access"],
  dynamodb: ["DynamoDB", "Databases", "NoSQL tables"],
  rds: ["RDS", "Databases", "Relational databases"],
  sqs: ["SQS", "Application integration", "Message queues"],
  sns: ["SNS", "Application integration", "Notifications"],
  cloudwatch: ["CloudWatch", "Monitoring", "Logs and metrics"],
  blob: ["Blob Storage", "Storage"],
  queue: ["Queue Storage", "Storage"],
  cosmos: ["Azure Cosmos DB", "Databases"],
  sql: ["Azure SQL", "Databases"],
  arm: ["Resource Manager", "Management"],
  functions: ["Function App", "Compute"],
  keyvault: ["Key Vault", "Security"],
  gcs: ["Cloud Storage", "Storage"],
  pubsub: ["Pub/Sub", "Messaging"],
  bigquery: ["BigQuery", "Analytics"],
  compute: ["Compute Engine", "Compute"],
  firestore: ["Firestore", "Databases"],
  gke: ["Kubernetes Engine", "Compute"],
  run: ["Cloud Run", "Compute"],
  storage: ["Storage accounts", "Storage"],
  vm: ["Virtual machines", "Compute"],
};
const title = (k: string) =>
  catalog[k]?.[0] ||
  k.replace(/[-_]/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
const category = (k: string) => catalog[k]?.[1] || "Other";
export function Icon({ name }: { name: string }) {
  const shapes: Record<string, string> = {
    services:
      "M3 3h3v3H3zM10.5 3h3v3h-3zM18 3h3v3h-3zM3 10.5h3v3H3zM10.5 10.5h3v3h-3zM18 10.5h3v3h-3zM3 18h3v3H3zM10.5 18h3v3h-3zM18 18h3v3h-3z",
    menu: "M3 5h18M3 12h18M3 19h18",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6",
    bell: "M5 16h14l-2-3V9a5 5 0 0 0-10 0v4zM10 19q2 3 4 0M12 2v2",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4 3l-1 2m0 3h.1",
    settings: "M5 4v16M12 4v16M19 4v16M2 8h6M9 15h6M16 9h6",
    s3: "M4 5q8-4 16 0l-2 14q-6 4-12 0ZM4 5q8 5 16 0M6 10q6 4 12 0",
    refresh: "M20 10A8 8 0 1 0 19 16M20 4v6h-6",
    copy: "M9 9h12v12H9ZM5 16H3V3h13v2",
    folder: "M2 6h8l2 2h10v12H2z",
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="19"
      height="19"
      stroke="currentColor"
      fill={name === "services" ? "currentColor" : "none"}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="row">
        <h2>{title}</h2>
        <button className="plain" aria-label="Close" onClick={close}>
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
type Pref = {
  stars: string[];
  recent: string[];
  layout: string[];
  wide: string[];
  region: string;
  dark: boolean;
  manual: boolean;
};
const widgets = [
  "Recently visited",
  "Favorites",
  "Local status",
  "All services",
];
export function Console({
  id,
  call,
  status,
  back,
  pref,
  reconnect,
}: {
  id: Cloud;
  call: Call;
  status: Status;
  back: () => void;
  pref: unknown;
  reconnect: () => void;
}) {
  const aws = id === "aws",
    az = id === "az",
    c = status.Connection,
    d = c.Defaults;
  const [prefs, update] = useState<Pref>({
    stars: [],
    recent: [],
    layout: widgets,
    wide: [],
    region: "ap-south-1",
    dark: false,
    manual: false,
    ...(pref || {}),
  });
  const [overlay, show] = useState(""),
    [tab, group] = useState("All services"),
    [query, find] = useState(""),
    [idx, focus] = useState(0),
    [detail, inspect] = useState("");
  const [service, visit] = useState<"" | "s3" | "ec2" | "lambda" | "ecs">(""),
    [lost, offline] = useState(false),
    [checked, stamp] = useState(c.Checked),
    [notes, log] = useState<string[]>(["Connected to " + c.Endpoint]),
    [confirm, ask] = useState<() => void>();
  const dirty = useRef(false),
    search = useRef<HTMLInputElement>(null),
    origin = useRef<HTMLElement | null>(null),
    bar = useRef<HTMLDivElement>(null),
    pending = useRef(Promise.resolve());
  const { region, stars, layout, wide, recent } = prefs;
  function note(text: string) {
    log((x) => [text, ...x].slice(0, 24));
  }
  function save(p: Partial<Pref>) {
    const next = { ...prefs, ...p };
    update(next);
    pending.current = pending.current
      .then(async () => {
        await call("save", { Arg: JSON.stringify(next) });
      })
      .catch(() => note("Could not save console preferences"));
  }
  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      note("Copied to clipboard");
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.append(area);
      area.select();
      note(
        document.execCommand("copy")
          ? "Copied to clipboard"
          : "Clipboard unavailable",
      );
      area.remove();
    }
  }
  async function test() {
    try {
      const result = await call<Status["Connection"]>("test");
      stamp(result.Checked);
      offline(false);
    } catch {
      offline(true);
    }
  }
  useEffect(() => {
    const t = setInterval(test, 20000);
    return () => clearInterval(t);
  }, []);
  function close() {
    show("");
    find("");
    focus(0);
    origin.current?.focus();
  }
  function menu(name: string) {
    if (overlay === name) {
      close();
      return;
    }
    origin.current = document.activeElement as HTMLElement;
    show(name);
    find("");
    focus(0);
    group("All services");
  }
  function safe(fn: () => void) {
    if (dirty.current) ask(() => fn);
    else fn();
  }
  const goHome = () =>
    safe(() => {
      visit("");
      dirty.current = false;
      close();
    });
  const leave = () =>
    safe(() => {
      void pending.current.then(back);
    });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) {
        close();
        if (document.activeElement === search.current) search.current?.blur();
      }
      if (
        e.altKey &&
        e.code === "KeyS" &&
        !(e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable]",
        )
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    const outside = (e: MouseEvent) => {
      if (
        !bar.current?.contains(e.target as Node) &&
        !(e.target as HTMLElement).closest(".fly,dialog")
      )
        show("");
    };
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", outside);
    };
  }, []);
  const keys = Object.keys(c.Catalog || {});
  if (aws && !keys.includes("s3")) keys.push("s3");
  if (aws && !keys.includes("ec2")) keys.push("ec2");
  if (aws && !keys.includes("lambda")) keys.push("lambda");
  if (aws && !keys.includes("ecs")) keys.push("ecs");
  const featured = new Set(["s3", "ec2", "lambda", "ecs"]);
  keys.sort(
    (a, b) =>
      Number(featured.has(b)) - Number(featured.has(a)) ||
      title(a).localeCompare(title(b)),
  );
  const toggle = (xs: string[], k: string) =>
    xs.includes(k) ? xs.filter((x) => x !== k) : [...xs, k];
  function open(k: string) {
    const enter = () => {
      close();
      save({ recent: [k, ...recent.filter((x) => x !== k)].slice(0, 12) });
      if ((k === "s3" || k === "ec2" || k === "lambda" || k === "ecs") && aws) {
        dirty.current = false;
        visit(k);
      } else inspect(k);
    };
    if ((k === "s3" || k === "ec2" || k === "lambda" || k === "ecs") && aws)
      safe(enter);
    else enter();
  }
  const match = (k: string) =>
    [
      k,
      title(k),
      category(k),
      catalog[k]?.[2],
      k === "s3" ? "bucket upload download objects" : "",
      k === "ec2" ? "virtual server instance launch instance compute ami" : "",
      k === "lambda" ? "function serverless faas invoke handler runtime" : "",
      k === "ecs" ? "container cluster task service fargate docker" : "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  const filtered = (
    tab === "Favorites"
      ? stars
      : tab === "Recently visited"
        ? recent
        : keys.filter((k) => tab === "All services" || category(k) === tab)
  ).filter(match);
  const all = aws || az ? "All services" : "All products";
  function item(k: string, full = false) {
    return (
      <div key={k} className="serviceItem">
        <button className="link" onClick={() => open(k)}>
          <ServiceIcon id={k} category={category(k)} size={32} />
          <span>
            {title(k)}
            {full && (
              <small>
                {catalog[k]?.[2] || category(k)} · {c.Catalog[k] || "Unknown"}
              </small>
            )}
          </span>
        </button>
        <button
          className="plain star"
          aria-label={"Favorite " + title(k)}
          aria-pressed={stars.includes(k)}
          onClick={() => save({ stars: toggle(stars, k) })}
        >
          {stars.includes(k) ? "★" : "☆"}
        </button>
      </div>
    );
  }
  function move(i: number, delta: number) {
    const xs = [...layout];
    xs.splice(i + delta, 0, ...xs.splice(i, 1));
    save({ layout: xs });
  }
  const context = aws ? d.account_id : az ? d.subscription_id : d.project_id;
  const shortcuts = [...new Set([...stars, ...keys])].slice(0, 8);
  const summary = (
    <dl>
      {(aws
        ? [
            ["Account ID", d.account_id],
            ["Region", region],
          ]
        : az
          ? [
              ["Subscription", d.subscription_id],
              ["Tenant", d.tenant_id],
              ["Location", d.location],
            ]
          : [["Project ID", d.project_id]]
      ).map(([label, v]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>
            {v || "Unavailable"}{" "}
            {v && (
              <button
                className="plain"
                aria-label={"Copy " + label}
                onClick={() => copy(v)}
              >
                <Icon name="copy" />
              </button>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
  return (
    <div className={"cloud " + id + (prefs.dark ? " night" : "")}>
      <div ref={bar} className="top">
        <button aria-label="Console home" onClick={goHome}>
          <img src="./vertex-app.png" alt="Vertex" />
          {!aws && <strong>{names[id]}</strong>}
        </button>
        <button aria-label="Services" onClick={() => menu("services")}>
          <Icon name={aws ? "services" : "menu"} />
          {aws && <span>Services</span>}
        </button>
        {!az && !aws && (
          <button onClick={() => menu("context")}>
            {context || "Project"} ▾
          </button>
        )}
        <div className="search">
          <Icon name="search" />
          <input
            aria-label="Search services"
            placeholder={
              aws
                ? "Search"
                : az
                  ? "Search resources, services, and docs"
                  : "Search products and resources"
            }
            ref={search}
            value={query}
            onFocus={() => {
              if (overlay !== "search") menu("search");
            }}
            onChange={(e) => {
              find(e.target.value);
              show("search");
              focus(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                focus((i) =>
                  Math.max(
                    0,
                    Math.min(
                      7,
                      filtered.length - 1,
                      i + (e.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
              }
              if (e.key === "Enter" && filtered[idx]) open(filtered[idx]);
            }}
          />
          <kbd>⌥ S</kbd>
        </div>
        <button className="local" onClick={() => menu("connection")}>
          {lost ? "Offline" : "Local"}
        </button>
        {["bell", "help", "settings"].map((k, i) => (
          <button
            key={k}
            aria-label={["Notifications", "Help", "Settings"][i]}
            onClick={() => menu(k)}
          >
            <Icon name={k} />
          </button>
        ))}
        {aws && (
          <button onClick={() => menu("context")}>
            <span>{regions[region] || region}</span>
            <b>{region}</b> ▾
          </button>
        )}
        <button aria-label="Local account" onClick={() => menu("account")}>
          {aws ? context || "Account" : az ? "Directory" : "Account"} ▾
        </button>
      </div>
      {overlay && (
        <aside className={"fly " + overlay} aria-label={overlay}>
          {overlay !== "connection" && (
            <button
              className="plain dismiss"
              aria-label="Close panel"
              onClick={close}
            >
              ×
            </button>
          )}
          {overlay === "services" ? (
            <div className="catalog">
              <nav>
                {[
                  "Recently visited",
                  "Favorites",
                  "All services",
                  ...new Set(keys.map(category)),
                ].map((t) => (
                  <button
                    key={t}
                    className={t === tab ? "chosen" : ""}
                    onClick={() => group(t)}
                  >
                    {t === "All services" ? all : t}
                  </button>
                ))}
              </nav>
              <div>
                <h2>{tab === "All services" ? all : tab}</h2>
                <input
                  placeholder="Find a service"
                  value={query}
                  onChange={(e) => find(e.target.value)}
                />
                {!filtered.length && <p>No services to display.</p>}
                {filtered.map((k) => item(k, true))}
              </div>
            </div>
          ) : overlay === "search" ? (
            <>
              <h3>Services</h3>
              {filtered.slice(0, 8).map((k, i) => (
                <button
                  className={"result " + (i === idx ? "chosen" : "")}
                  key={k}
                  onClick={() => open(k)}
                >
                  {title(k)} · {category(k)}
                </button>
              ))}
              {!filtered.length && <p>No services match your search.</p>}
            </>
          ) : overlay === "account" ? (
            <>
              <h2>{names[id]} · Local</h2>
              {summary}
              <button onClick={() => menu("connection")}>
                Local connection
              </button>{" "}
              <button onClick={leave}>Switch provider</button>
            </>
          ) : overlay === "connection" ? (
            <div className="connCard">
              <div className="connHead">
                <div className="connTitleCol">
                  <h2>Local connection</h2>
                  <p className="connSub">
                    Loopback emulator health and runtime details
                  </p>
                </div>
                <div className="connHeadRight">
                  <span
                    className={"connPill " + (lost ? "offline" : "online")}
                    role="status"
                  >
                    <span className="connDot" aria-hidden="true" />
                    {lost ? "Disconnected" : "Connected"}
                  </span>
                  <button
                    className="plain connClose"
                    aria-label="Close panel"
                    onClick={close}
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="connEndpoint">
                <span className="connLabel">Endpoint</span>
                <div className="connEndpointRow">
                  <code>{c.Endpoint}</code>
                  <button
                    type="button"
                    className="connCopyBtn"
                    onClick={() => copy(c.Endpoint)}
                    aria-label="Copy endpoint URL"
                  >
                    <Icon name="copy" /> Copy
                  </button>
                </div>
              </div>

              <dl className="connGrid">
                <div>
                  <dt>Emulator</dt>
                  <dd>Floci {c.Version}</dd>
                </div>
                <div>
                  <dt>Storage mode</dt>
                  <dd>
                    {status.External
                      ? "External · persistence unknown"
                      : "Managed · persistent volume"}
                  </dd>
                </div>
                <div>
                  <dt>Runtime</dt>
                  <dd>{status.Docker || "Unavailable"}</dd>
                </div>
                <div>
                  <dt>Services</dt>
                  <dd>{c.Services} enabled</dd>
                </div>
                <div className="connSpan2">
                  <dt>Last verified</dt>
                  <dd>
                    {lost
                      ? "Connection lost — retry test below"
                      : new Date(checked).toLocaleTimeString()}
                  </dd>
                </div>
              </dl>

              <div className="connActions">
                <button
                  type="button"
                  className="primary"
                  onClick={() => void test()}
                >
                  Test connection
                </button>
                {aws && (
                  <button
                    type="button"
                    onClick={async () =>
                      copy(await call<string>("cli", { Region: region }))
                    }
                  >
                    Copy AWS CLI command
                  </button>
                )}
              </div>

              <details className="connDiag">
                <summary>Diagnostics</summary>
                <pre>
                  {[status.Storage, status.Link, ...(status.Log || [])]
                    .filter(Boolean)
                    .join("\n") || "No diagnostic messages recorded."}
                </pre>
              </details>
            </div>
          ) : overlay === "context" ? (
            aws ? (
              <>
                <h3>AWS Region</h3>
                {Object.entries(regions).map(([r, label]) => (
                  <button
                    key={r}
                    className={"result " + (region === r ? "chosen" : "")}
                    onClick={() =>
                      safe(() => {
                        save({ region: r });
                        close();
                      })
                    }
                  >
                    {label} · {r}
                  </button>
                ))}
              </>
            ) : (
              summary
            )
          ) : overlay === "settings" ? (
            <>
              <h2>Settings</h2>
              <label>
                <input
                  type="checkbox"
                  checked={prefs.dark}
                  onChange={() => save({ dark: !prefs.dark })}
                />{" "}
                Dark mode
              </label>
              <p>
                <label>
                  <input
                    type="checkbox"
                    checked={prefs.manual}
                    onChange={() => save({ manual: !prefs.manual })}
                  />{" "}
                  Ask before restarting a stopped stack
                </label>
              </p>
            </>
          ) : overlay === "bell" ? (
            <>
              <h2>Notifications</h2>
              {notes.map((v, i) => (
                <p key={i}>{v}</p>
              ))}
            </>
          ) : overlay === "widgets" ? (
            <>
              <h2>Add widgets</h2>
              {widgets.map((w) => (
                <p key={w}>
                  <button
                    disabled={layout.includes(w)}
                    onClick={() => save({ layout: [...layout, w] })}
                  >
                    {w}
                  </button>
                </p>
              ))}
            </>
          ) : overlay === "actions" ? (
            <button
              onClick={() => {
                save({ layout: widgets, wide: [] });
                close();
              }}
            >
              Reset layout
            </button>
          ) : (
            <>
              <h2>{service ? "Amazon S3" : "Local help"}</h2>
              <p>
                Use Services to find local capabilities. A star pins a shortcut.
                Open Local to inspect your endpoint. Use the account menu to
                switch providers.
              </p>
              {aws && (
                <>
                  <p>
                    Use S3 to create a bucket and upload files. A private object
                    requires a signed request.
                  </p>
                  <button
                    onClick={async () =>
                      copy(await call<string>("cli", { Region: region }))
                    }
                  >
                    Copy AWS CLI command
                  </button>
                </>
              )}
            </>
          )}
        </aside>
      )}
      {stars.length > 0 && (
        <div className="favorites">
          {stars.map((k) => (
            <button className="link" key={k} onClick={() => open(k)}>
              ★ {title(k)}
            </button>
          ))}
        </div>
      )}
      {lost && (
        <div role="alert">
          Local connection lost.{" "}
          <button onClick={() => safe(reconnect)}>Reconnect</button>
        </div>
      )}
      {c.Degraded && (
        <div className="notice">
          Some manifest details are unavailable. Only reported capabilities are
          shown.
        </div>
      )}
      {service === "s3" && aws ? (
        <S3
          key="s3"
          call={call}
          region={region}
          dirty={dirty}
          copy={copy}
          note={note}
          home={goHome}
          help={() => menu("help")}
        />
      ) : service === "ec2" && aws ? (
        <EC2
          key="ec2"
          call={call}
          region={region}
          dirty={dirty}
          copy={copy}
          note={note}
          home={goHome}
          help={() => menu("help")}
        />
      ) : service === "lambda" && aws ? (
        <Lambda
          key="lambda"
          call={call}
          region={region}
          copy={copy}
          note={note}
          home={goHome}
          help={() => menu("help")}
        />
      ) : service === "ecs" && aws ? (
        <ECS
          key="ecs"
          call={call}
          region={region}
          copy={copy}
          note={note}
          home={goHome}
          help={() => menu("help")}
        />
      ) : (
        <main className="home">
          <div className="row">
            <h1>{aws ? "Console Home" : az ? "Home" : "Welcome"}</h1>
            {aws && (
              <div>
                <button onClick={() => menu("actions")}>Actions ▾</button>{" "}
                <button className="primary" onClick={() => menu("widgets")}>
                  Add widgets
                </button>
              </div>
            )}
          </div>
          {aws ? (
            <div className="widgets">
              {layout.map((w, i) => (
                <section
                  className={"box " + (wide.includes(w) ? "wide" : "")}
                  key={w}
                >
                  <div className="row">
                    <h2>{w}</h2>
                    <details className="widgetMenu">
                      <summary aria-label={"Arrange " + w}>•••</summary>
                      <div>
                        <button disabled={i === 0} onClick={() => move(i, -1)}>
                          Move up
                        </button>
                        <button
                          disabled={i === layout.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          Move down
                        </button>
                        <button onClick={() => save({ wide: toggle(wide, w) })}>
                          {wide.includes(w) ? "Half width" : "Full width"}
                        </button>
                        <button
                          onClick={() =>
                            save({ layout: layout.filter((x) => x !== w) })
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </details>
                  </div>
                  {w === widgets[0] || w === widgets[1] ? (
                    <>
                      {(w === widgets[0] ? recent : stars).map((k) => item(k))}
                      {!(w === widgets[0] ? recent : stars).length && (
                        <p>
                          {w === widgets[0]
                            ? "Services you visit will appear here."
                            : "Choose a star in Services to add a favorite."}
                        </p>
                      )}
                    </>
                  ) : w === widgets[2] ? (
                    <div className="localStatusBox">
                      <div className="localStatusRow">
                        <span
                          className={
                            "localStatusPill " + (lost ? "offline" : "online")
                          }
                        >
                          <span className="connDot" aria-hidden="true" />
                          {lost ? "Disconnected" : "Healthy"}
                        </span>
                        <span className="localStatusMeta">
                          Floci {c.Version} · {c.Services} services
                        </span>
                      </div>
                      <div className="localStatusEnd">
                        <code>{c.Endpoint}</code>
                        <button
                          type="button"
                          className="link"
                          onClick={() => menu("connection")}
                        >
                          Details →
                        </button>
                      </div>
                      <p className="localStatusSub">
                        {status.External
                          ? "External instance"
                          : "Managed · persistent volume"}{" "}
                        · Verified {new Date(checked).toLocaleTimeString()}
                      </p>
                    </div>
                  ) : (
                    <>{keys.slice(0, 4).map((k) => item(k))}</>
                  )}
                  <button
                    className="link bottom"
                    onClick={() => menu("services")}
                  >
                    View all services
                  </button>
                </section>
              ))}
            </div>
          ) : (
            <>
              {!az && (
                <section className="box">
                  <h2>Project information</h2>
                  {summary}
                </section>
              )}
              <h2>{az ? "Azure services" : "Quick access"}</h2>
              <div className="quick">{shortcuts.map((k) => item(k))}</div>
              <button className="link" onClick={() => menu("services")}>
                {all} →
              </button>
              <section className="box">
                <h2>{az ? "Recent" : "Recent activity"}</h2>
                {!recent.length && <p>No recent services.</p>}
                {recent.map((k) => item(k))}
              </section>
              {az && summary}
            </>
          )}
        </main>
      )}
      {detail && (
        <Modal title={title(detail)} close={() => inspect("")}>
          <p>
            {c.Catalog[detail] || "Availability unknown"} · {c.Endpoint}
          </p>
          <h3>Management UI planned</h3>
          <p>
            {c.Catalog[detail] === "Disabled"
              ? "Disabled on this local stack."
              : c.Catalog[detail] === "Enabled"
                ? "Floci advertises this service. Vertex has no editor for it yet."
                : "Floci did not confirm this service’s status."}
          </p>
        </Modal>
      )}
      {confirm && (
        <Modal title="Leave this task?" close={() => ask(undefined)}>
          <p>
            Unfinished changes will be lost. An active upload may be
            interrupted.
          </p>
          <button onClick={() => ask(undefined)}>Stay</button>{" "}
          <button
            onClick={() => {
              void call("cancelTransfer");
              ask(undefined);
              confirm();
            }}
          >
            Leave
          </button>
        </Modal>
      )}
    </div>
  );
}
