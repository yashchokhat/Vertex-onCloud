import { useEffect, useState, useRef, type RefObject } from "react";
import type { Call } from "./launch";
import { Icon, Modal } from "./Console";
import { ServiceIcon } from "./ServiceIcons";
import {
  EC2Launch,
  fmtGiB,
  type EC2Catalog,
  type EC2Dashboard,
  type EC2Instance,
  type EC2Mode,
} from "./EC2Launch";
import { EC2Resources } from "./EC2Resources";

type View =
  | "dashboard"
  | "instances"
  | "launch"
  | "result"
  | "detail"
  | "images"
  | "volumes"
  | "network"
  | "extras";

type SortKey =
  | "name"
  | "instanceId"
  | "state"
  | "instanceType"
  | "availabilityZone"
  | "launchTime";
type Extras = {
  launchTemplates: { ID: string; Name: string; Default: number }[];
  addresses: { PublicIP: string; AllocationID: string; InstanceID: string }[];
  networkInterfaces: {
    ID: string;
    SubnetID: string;
    PrivateIP: string;
    Status: string;
    InstanceID: string;
  }[];
  snapshots: { ID: string; VolumeID: string; Size: number; State: string }[];
};

const DETAIL_TABS = [
  "Details",
  "Status and alarms",
  "Monitoring",
  "Security",
  "Networking",
  "Storage",
  "Tags",
];

export function EC2({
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
  const [rail, setRail] = useState(true);
  const [view, setView] = useState<View>("dashboard");
  const [dash, setDash] = useState<EC2Dashboard>();
  const [catalog, setCatalog] = useState<EC2Catalog>();
  const [instances, setInstances] = useState<EC2Instance[]>([]);
  const [mode, setMode] = useState<EC2Mode>();
  const [selIds, setSelIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState("");
  const [detailTab, setDetailTab] = useState("Details");
  const [filter, setFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState("");
  const [renameVal, setRenameVal] = useState("");
  const [tagKey, setTagKey] = useState("");
  const [tagVal, setTagVal] = useState("");
  const [cliWarn, setCliWarn] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("launchTime");
  const [sortDesc, setSortDesc] = useState(true);
  const [protectedFlag, setProtectedFlag] = useState<boolean | null>(null);
  const [userDataEdit, setUserDataEdit] = useState("");
  const [newInstType, setNewInstType] = useState("");
  const [extras, setExtras] = useState<Extras>();
  const [connInfo, setConnInfo] = useState<{
    mode: string;
    command: string;
    cli: string;
    note: string;
  }>();
  const [launchResult, setLaunchResult] = useState<{
    clientToken: string;
    instances: EC2Instance[];
    warnings?: string[];
  }>();
  const [tick, setTick] = useState(0);
  const [pendingNav, setPendingNav] = useState<View | "">("");
  const scrollY = useRef(0);
  const reqSeq = useRef(0);

  const api: Call = (method, fields) =>
    call(method, { Region: region, ...fields });

  async function refresh() {
    const seq = ++reqSeq.current;
    setLoading(true);
    setError("");
    try {
      if (view === "dashboard") {
        const d = await api<EC2Dashboard>("ec2:dashboard");
        if (seq !== reqSeq.current) return;
        setDash(d);
        setMode(d.mode);
      } else if (view === "instances" || view === "detail") {
        const res = await api<{
          instances: EC2Instance[];
          mode: EC2Mode;
        }>("ec2:instances");
        if (seq !== reqSeq.current) return;
        setInstances(res.instances);
        setMode(res.mode);
        setSelIds((prev) =>
          prev.filter((id) => res.instances.some((i) => i.instanceId === id)),
        );
      } else if (
        view === "volumes" ||
        view === "network" ||
        view === "extras"
      ) {
        const [c, inst, ex] = await Promise.all([
          api<EC2Catalog>("ec2:catalog"),
          api<{ instances: EC2Instance[]; mode: EC2Mode }>("ec2:instances"),
          api<Extras>("ec2:extras"),
        ]);
        if (seq !== reqSeq.current) return;
        setCatalog(c);
        setMode(c.mode);
        setInstances(inst.instances);
        setExtras(ex);
      } else if (view === "launch" || view === "images") {
        const c = await api<EC2Catalog>("ec2:catalog");
        if (seq !== reqSeq.current) return;
        setCatalog(c);
        setMode(c.mode);
      }
      if (view === "detail" && activeId) {
        setNewInstType(
          instances.find((i) => i.instanceId === activeId)?.instanceType || "",
        );
        try {
          const p = await api<boolean>("ec2:protection", { IDs: [activeId] });
          if (seq === reqSeq.current) setProtectedFlag(p);
        } catch {
          if (seq === reqSeq.current) setProtectedFlag(null);
        }
        try {
          const ud = await api<string>("ec2:getUserData", { IDs: [activeId] });
          if (seq === reqSeq.current) setUserDataEdit(ud);
        } catch {
          if (seq === reqSeq.current) setUserDataEdit("");
        }
      }
    } catch (e) {
      if (seq === reqSeq.current) setError(String(e));
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [region, view, tick]);

  const selected = instances.filter((i) => selIds.includes(i.instanceId));
  const detailInst = instances.find((i) => i.instanceId === activeId);
  const canStart =
    selected.length > 0 && selected.every((i) => i.state === "stopped");
  const canStop =
    selected.length > 0 && selected.every((i) => i.state === "running");
  const canReboot =
    selected.length > 0 && selected.every((i) => i.state === "running");
  const canTerminate =
    selected.length > 0 && selected.every((i) => i.state !== "terminated");

  function go(next: View) {
    if (view === "launch" && dirty.current) {
      setPendingNav(next);
      return;
    }
    if (view === "instances") scrollY.current = window.scrollY;
    setView(next);
    setError("");
    setNotice("");
    if (next === "instances") {
      requestAnimationFrame(() => window.scrollTo(0, scrollY.current));
    }
  }

  async function runState(
    op: "ec2:start" | "ec2:stop" | "ec2:reboot" | "ec2:terminate",
    label: string,
  ) {
    setLoading(true);
    setError("");
    try {
      await api(op, { IDs: selIds });
      setNotice(`${label} requested for ${selIds.join(", ")}.`);
      note(`EC2 ${label}: ${selIds.length} instance(s)`);
      setModal("");
      setTick((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function doRename() {
    if (selIds.length !== 1) return;
    setLoading(true);
    setError("");
    try {
      await api("ec2:rename", { IDs: selIds, Arg: renameVal.trim() });
      setNotice("Updated Name tag.");
      setModal("");
      setTick((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function saveTag(id: string) {
    const k = tagKey.trim();
    if (!k) return;
    setLoading(true);
    setError("");
    try {
      await api("ec2:tag", { IDs: [id], Tags: [{ key: k, value: tagVal }] });
      setTagKey("");
      setTagVal("");
      setNotice(`Saved tag "${k}".`);
      setTick((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function removeTag(id: string, key: string) {
    setLoading(true);
    setError("");
    try {
      await api("ec2:deleteTag", { IDs: [id], Arg: key });
      setNotice(`Removed tag "${key}".`);
      setTick((n) => n + 1);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }

  async function copyCLI(op: string, ids = selIds) {
    const cmd = await api<string>("ec2:cli", { Arg: op, IDs: ids });
    copy(cmd);
    setCliWarn("");
    setNotice("AWS CLI command copied.");
  }

  const filtered = instances
    .filter((it) => {
      if (stateFilter !== "all" && it.state !== stateFilter) return false;
      if (!filter.trim()) return true;
      const q = filter.trim().toLowerCase();
      const hay = [
        it.name,
        it.instanceId,
        it.state,
        it.instanceType,
        it.availabilityZone,
        ...it.tags.map((t) => `${t.key}=${t.value}`),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    })
    .sort((a, b) => {
      const av = String(a[sortBy] || "");
      const bv = String(b[sortBy] || "");
      return av.localeCompare(bv) * (sortDesc ? -1 : 1);
    });

  function toggleSort(key: SortKey) {
    if (sortBy === key) setSortDesc(!sortDesc);
    else {
      setSortBy(key);
      setSortDesc(false);
    }
  }

  return (
    <>
      <div className="crumb">
        <button
          aria-label="Toggle service navigation"
          className="plain"
          onClick={() => setRail(!rail)}
        >
          <Icon name="menu" />
        </button>
        <button className="link" onClick={home}>
          Console Home
        </button>{" "}
        ›{" "}
        <button className="link" onClick={() => go("dashboard")}>
          EC2
        </button>{" "}
        ›{" "}
        <span>
          {view === "dashboard"
            ? "Dashboard"
            : view === "instances"
              ? "Instances"
              : view === "launch"
                ? "Launch an instance"
                : view === "result"
                  ? "Launch result"
                  : view === "detail"
                    ? activeId
                    : view === "images"
                      ? "AMIs"
                      : view === "volumes"
                        ? "Volumes"
                        : view === "extras"
                          ? "Templates, EIPs, ENIs & Snapshots"
                          : "Network & Security"}
        </span>
        <span className="ec2ModePill" data-mode={mode?.mode || "practice"}>
          {mode?.label || "Checking mode…"}
        </span>
        <button className="plain" aria-label="EC2 help" onClick={help}>
          <Icon name="help" />
        </button>
      </div>

      <div className="serviceLayout">
        {rail && (
          <aside className="rail">
            <div className="row">
              <span className="serviceHeaderRow">
                <ServiceIcon id="ec2" size={26} />
                <h2 style={{ margin: 0 }}>EC2</h2>
              </span>
              <button
                className="plain"
                aria-label="Collapse navigation"
                onClick={() => setRail(false)}
              >
                ‹
              </button>
            </div>
            <button
              className={"link" + (view === "dashboard" ? " chosen" : "")}
              onClick={() => go("dashboard")}
            >
              EC2 Dashboard
            </button>
            <details open>
              <summary>Instances</summary>
              <button
                className={"link" + (view === "instances" ? " chosen" : "")}
                onClick={() => {
                  setStateFilter("all");
                  go("instances");
                }}
              >
                Instances
              </button>
              <button
                className={"link" + (view === "launch" ? " chosen" : "")}
                onClick={() => go("launch")}
              >
                Launch instances
              </button>
            </details>
            <details open>
              <summary>Images</summary>
              <button
                className={"link" + (view === "images" ? " chosen" : "")}
                onClick={() => go("images")}
              >
                AMIs
              </button>
            </details>
            <details open>
              <summary>Elastic Block Store</summary>
              <button
                className={"link" + (view === "volumes" ? " chosen" : "")}
                onClick={() => go("volumes")}
              >
                Volumes
              </button>
            </details>
            <details open>
              <summary>Network &amp; Security</summary>
              <button
                className={"link" + (view === "network" ? " chosen" : "")}
                onClick={() => go("network")}
              >
                VPC, Subnets &amp; Security Groups
              </button>
              <button
                className={"link" + (view === "extras" ? " chosen" : "")}
                onClick={() => go("extras")}
              >
                Templates, EIPs, ENIs &amp; Snapshots
              </button>
            </details>
          </aside>
        )}

        <main className="s3">
          {loading && <div className="vtxLoadingBar" aria-label="Loading" />}
          {notice && (
            <div className="success" role="status">
              {notice}
              <button
                className="plain"
                aria-label="Dismiss"
                onClick={() => setNotice("")}
              >
                ×
              </button>
            </div>
          )}
          {error && <div role="alert">{error}</div>}
          {mode && mode.mode !== "docker" && !mode.canExecute && (
            <div className="notice">
              <b>{mode.label}:</b> {mode.detail}
            </div>
          )}

          {view === "dashboard" && (
            <>
              <div className="row">
                <h1>EC2 Dashboard</h1>
                <div className="tools">
                  <button
                    disabled={loading}
                    onClick={() => setTick((n) => n + 1)}
                  >
                    <Icon name="refresh" />
                  </button>
                  <button className="primary" onClick={() => go("launch")}>
                    Launch instance
                  </button>
                </div>
              </div>
              <p className="muted">
                Region: <b>{region}</b> · Vertex · Local
              </p>
              <div className="widgets">
                <section className="box">
                  <h2>Resources</h2>
                  {dash ? (
                    <dl className="compact">
                      <div>
                        <dt>
                          <button
                            className="link"
                            onClick={() => {
                              setStateFilter("running");
                              go("instances");
                            }}
                          >
                            Instances (running)
                          </button>
                        </dt>
                        <dd>{dash.running}</dd>
                      </div>
                      <div>
                        <dt>
                          <button
                            className="link"
                            onClick={() => {
                              setStateFilter("stopped");
                              go("instances");
                            }}
                          >
                            Instances (stopped)
                          </button>
                        </dt>
                        <dd>{dash.stopped}</dd>
                      </div>
                      <div>
                        <dt>
                          <button
                            className="link"
                            onClick={() => {
                              setStateFilter("all");
                              go("instances");
                            }}
                          >
                            Instances (all)
                          </button>
                        </dt>
                        <dd>{dash.total}</dd>
                      </div>
                      <div>
                        <dt>Key pairs</dt>
                        <dd>{dash.keyPairs}</dd>
                      </div>
                      <div>
                        <dt>Security groups</dt>
                        <dd>{dash.securityGroups}</dd>
                      </div>
                      <div>
                        <dt>Volumes</dt>
                        <dd>{dash.volumes}</dd>
                      </div>
                    </dl>
                  ) : (
                    <p>Loading resources…</p>
                  )}
                  {dash?.unavailable?.length ? (
                    <small>Unavailable: {dash.unavailable.join(", ")}</small>
                  ) : null}
                </section>
                <section className="box">
                  <h2>Local compute capacity</h2>
                  {dash ? (
                    <>
                      <p>
                        Host RAM: {fmtGiB(dash.capacity.hostTotalBytes)} ·
                        Available: {fmtGiB(dash.capacity.hostAvailableBytes)}
                      </p>
                      <p>
                        EC2 50% budget:{" "}
                        {fmtGiB(dash.capacity.practiceBudgetBytes)} · Headroom:{" "}
                        {fmtGiB(dash.capacity.effectiveAvailableBytes)}
                      </p>
                      <small>
                        Limiting factor: {dash.capacity.limitingFactor}.
                        Protects at least 2 GiB of host available RAM.
                      </small>
                    </>
                  ) : (
                    <p>Checking capacity…</p>
                  )}
                </section>
              </div>
            </>
          )}

          {view === "instances" && (
            <>
              <div className="row">
                <h1>
                  Instances{" "}
                  <span>
                    ({selected.length}/{instances.length})
                  </span>
                </h1>
                <div className="tools">
                  <button
                    aria-label="Refresh"
                    disabled={loading}
                    onClick={() => setTick((n) => n + 1)}
                  >
                    <Icon name="refresh" />
                  </button>
                  <button
                    disabled={selected.length !== 1}
                    title={
                      selected.length !== 1
                        ? "Select one instance to inspect connection details."
                        : undefined
                    }
                    onClick={() => {
                      setConnInfo(undefined);
                      setModal("connect");
                      void api<{
                        mode: string;
                        command: string;
                        cli: string;
                        note: string;
                      }>("ec2:connectCmd", { IDs: [selected[0].instanceId] })
                        .then(setConnInfo)
                        .catch((e) => setError(String(e)));
                    }}
                  >
                    Connect
                  </button>
                  <button
                    disabled={!canStart}
                    onClick={() => setModal("start")}
                  >
                    Start
                  </button>
                  <button disabled={!canStop} onClick={() => setModal("stop")}>
                    Stop
                  </button>
                  <button
                    disabled={!canReboot}
                    onClick={() => setModal("reboot")}
                  >
                    Reboot
                  </button>
                  <button
                    disabled={!canTerminate}
                    onClick={() => setModal("terminate")}
                  >
                    Terminate
                  </button>
                  <button
                    disabled={selected.length !== 1}
                    onClick={() => {
                      setRenameVal(selected[0]?.name || "");
                      setModal("rename");
                    }}
                  >
                    Rename
                  </button>
                  <button
                    onClick={() =>
                      setCliWarn(
                        selected.length > 0 ? "describe" : "describe_all",
                      )
                    }
                  >
                    Copy CLI
                  </button>
                  <button className="primary" onClick={() => go("launch")}>
                    Launch instances
                  </button>
                </div>
              </div>
              <section className="box">
                <div className="row">
                  <input
                    type="search"
                    placeholder="Find instances by name, ID, state, type or tag"
                    aria-label="Filter instances"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  />
                  <div className="tools">
                    {["all", "running", "stopped", "terminated"].map((st) => (
                      <button
                        key={st}
                        className={stateFilter === st ? "chosen" : ""}
                        onClick={() => setStateFilter(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th />
                        {(
                          [
                            ["name", "Name"],
                            ["instanceId", "Instance ID"],
                            ["state", "State"],
                            ["instanceType", "Type"],
                          ] as [SortKey, string][]
                        ).map(([k, lbl]) => (
                          <th key={k}>
                            <button
                              className="plain"
                              onClick={() => toggleSort(k)}
                            >
                              {lbl}{" "}
                              {sortBy === k ? (sortDesc ? "▼" : "▲") : "▾"}
                            </button>
                          </th>
                        ))}
                        <th>Status check</th>
                        <th>
                          <button
                            className="plain"
                            onClick={() => toggleSort("availabilityZone")}
                          >
                            AZ{" "}
                            {sortBy === "availabilityZone"
                              ? sortDesc
                                ? "▼"
                                : "▲"
                              : "▾"}
                          </button>
                        </th>
                        <th>Private IP</th>
                        <th>Public IP</th>
                        <th>Key name</th>
                        <th>
                          <button
                            className="plain"
                            onClick={() => toggleSort("launchTime")}
                          >
                            Launch time{" "}
                            {sortBy === "launchTime"
                              ? sortDesc
                                ? "▼"
                                : "▲"
                              : "▾"}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((it) => (
                        <tr
                          key={it.instanceId}
                          className={
                            selIds.includes(it.instanceId) ? "selected" : ""
                          }
                        >
                          <td>
                            <input
                              type="checkbox"
                              aria-label={"Select " + it.instanceId}
                              checked={selIds.includes(it.instanceId)}
                              onChange={() =>
                                setSelIds((xs) =>
                                  xs.includes(it.instanceId)
                                    ? xs.filter((x) => x !== it.instanceId)
                                    : [...xs, it.instanceId],
                                )
                              }
                            />
                          </td>
                          <td>{it.name || "–"}</td>
                          <td>
                            <button
                              className="link"
                              onClick={() => {
                                setActiveId(it.instanceId);
                                setDetailTab("Details");
                                go("detail");
                              }}
                            >
                              {it.instanceId}
                            </button>{" "}
                            <button
                              className="plain"
                              aria-label={"Copy " + it.instanceId}
                              onClick={() => copy(it.instanceId)}
                            >
                              <Icon name="copy" />
                            </button>
                          </td>
                          <td>
                            <span className="statusDot" data-s={it.state} />{" "}
                            {it.state}
                          </td>
                          <td>{it.instanceType}</td>
                          <td>
                            {it.systemStatus} / {it.instanceStatus}
                          </td>
                          <td>{it.availabilityZone || "–"}</td>
                          <td>{it.privateIp || "–"}</td>
                          <td>{it.publicIp || "–"}</td>
                          <td>{it.keyName || "–"}</td>
                          <td>{it.launchTime || "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {loading ? (
                  <p role="status">Loading instances…</p>
                ) : !filtered.length ? (
                  <div className="empty">
                    <p>
                      {instances.length
                        ? "No matching instances."
                        : "No instances in this region."}
                    </p>
                    {instances.length > 0 && (
                      <button
                        onClick={() => {
                          setFilter("");
                          setStateFilter("all");
                        }}
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : null}
              </section>
              {selected.length === 1 && (
                <section className="box">
                  <h2>{selected[0].instanceId} summary</h2>
                  <p>
                    {selected[0].name || "(unnamed)"} · {selected[0].state} ·{" "}
                    {selected[0].instanceType} · {selected[0].availabilityZone}
                  </p>
                  <button
                    className="link"
                    onClick={() => {
                      setActiveId(selected[0].instanceId);
                      setDetailTab("Details");
                      go("detail");
                    }}
                  >
                    Open full details →
                  </button>
                </section>
              )}
            </>
          )}

          {view === "launch" &&
            (catalog ? (
              <EC2Launch
                api={api}
                region={region}
                catalog={catalog}
                dirty={dirty}
                onCancel={() => go("instances")}
                onLaunched={(res) => {
                  setLaunchResult(res);
                  setView("result");
                }}
              />
            ) : (
              <p role="status">Loading images, instance types, and network…</p>
            ))}

          {view === "result" && launchResult && (
            <section className="box">
              <h1>Successfully initiated launch</h1>
              <p>
                Client token: <code>{launchResult.clientToken}</code>
              </p>
              {launchResult.warnings?.map((w, i) => (
                <p key={i} className="notice">
                  {w}
                </p>
              ))}
              <ul>
                {launchResult.instances.map((it) => (
                  <li key={it.instanceId}>
                    <button
                      className="link"
                      onClick={() => {
                        setInstances((old) => [
                          it,
                          ...old.filter((x) => x.instanceId !== it.instanceId),
                        ]);
                        setActiveId(it.instanceId);
                        setView("detail");
                      }}
                    >
                      {it.instanceId}
                    </button>{" "}
                    ({it.name || "unnamed"} · {it.state} · {it.instanceType})
                  </li>
                ))}
              </ul>
              <button className="primary" onClick={() => go("instances")}>
                View all instances
              </button>
            </section>
          )}

          {view === "detail" && detailInst && (
            <>
              <div className="row">
                <h1>
                  {detailInst.name || detailInst.instanceId}{" "}
                  <span>({detailInst.instanceId})</span>
                </h1>
                <button onClick={() => go("instances")}>
                  Back to instances
                </button>
              </div>
              <div className="tabs">
                {DETAIL_TABS.map((t) => (
                  <button
                    key={t}
                    aria-pressed={t === detailTab}
                    onClick={() => setDetailTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <section className="box">
                {detailTab === "Details" && (
                  <div className="s3TabStack">
                    <dl className="kvGrid3">
                      <div>
                        <dt>Instance ID</dt>
                        <dd>
                          <code>{detailInst.instanceId}</code>
                        </dd>
                      </div>
                      <div>
                        <dt>State</dt>
                        <dd>
                          <span
                            className="statusDot"
                            data-s={detailInst.state}
                          />{" "}
                          {detailInst.state}
                        </dd>
                      </div>
                      <div>
                        <dt>Instance type</dt>
                        <dd>{detailInst.instanceType}</dd>
                      </div>
                      <div>
                        <dt>AMI</dt>
                        <dd>{detailInst.imageId}</dd>
                      </div>
                      <div>
                        <dt>Architecture</dt>
                        <dd>{detailInst.architecture || "Unknown"}</dd>
                      </div>
                      <div>
                        <dt>Key pair</dt>
                        <dd>{detailInst.keyName || "None"}</dd>
                      </div>
                      <div>
                        <dt>Availability Zone</dt>
                        <dd>{detailInst.availabilityZone || "–"}</dd>
                      </div>
                      <div>
                        <dt>Launch time</dt>
                        <dd>{detailInst.launchTime || "–"}</dd>
                      </div>
                      <div>
                        <dt>Termination protection</dt>
                        <dd>
                          {protectedFlag === null
                            ? "Unknown"
                            : protectedFlag
                              ? "Enabled"
                              : "Disabled"}{" "}
                          <button
                            className="link"
                            disabled={loading}
                            onClick={() =>
                              void (async () => {
                                setLoading(true);
                                setError("");
                                try {
                                  const next = !(protectedFlag ?? false);
                                  await api("ec2:setProtection", {
                                    IDs: [detailInst.instanceId],
                                    Arg: next ? "true" : "false",
                                  });
                                  setProtectedFlag(next);
                                  setNotice(
                                    `Termination protection ${next ? "enabled" : "disabled"}.`,
                                  );
                                } catch (e) {
                                  setError(String(e));
                                } finally {
                                  setLoading(false);
                                }
                              })()
                            }
                          >
                            {protectedFlag ? "Disable" : "Enable"}
                          </button>
                        </dd>
                      </div>
                    </dl>
                    <hr />
                    <div className="formGrid2">
                      <div>
                        <h3>Change instance type (stopped only)</h3>
                        <div className="tools">
                          <input
                            placeholder="e.g. t3.small"
                            value={newInstType}
                            onChange={(e) => setNewInstType(e.target.value)}
                          />
                          <button
                            disabled={
                              loading ||
                              detailInst.state !== "stopped" ||
                              !newInstType.trim()
                            }
                            onClick={() =>
                              void (async () => {
                                setLoading(true);
                                setError("");
                                try {
                                  await api("ec2:modifyType", {
                                    IDs: [detailInst.instanceId],
                                    Arg: newInstType.trim(),
                                  });
                                  setNotice(
                                    `Instance type changed to ${newInstType.trim()}.`,
                                  );
                                  setTick((n) => n + 1);
                                } catch (e) {
                                  setError(String(e));
                                } finally {
                                  setLoading(false);
                                }
                              })()
                            }
                          >
                            Apply type
                          </button>
                        </div>
                      </div>
                      <div>
                        <h3>User data (stopped only)</h3>
                        <textarea
                          className="codeEditor"
                          rows={4}
                          value={userDataEdit}
                          onChange={(e) => setUserDataEdit(e.target.value)}
                        />
                        <button
                          disabled={loading || detailInst.state !== "stopped"}
                          onClick={() =>
                            void (async () => {
                              setLoading(true);
                              setError("");
                              try {
                                await api("ec2:modifyUserData", {
                                  IDs: [detailInst.instanceId],
                                  Arg: userDataEdit,
                                });
                                setNotice("User data updated.");
                              } catch (e) {
                                setError(String(e));
                              } finally {
                                setLoading(false);
                              }
                            })()
                          }
                        >
                          Save user data
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {detailTab === "Status and alarms" && (
                  <p>
                    System status: <b>{detailInst.systemStatus}</b> · Instance
                    status: <b>{detailInst.instanceStatus}</b>. Running state is
                    never treated as a passed check.
                  </p>
                )}
                {detailTab === "Monitoring" && (
                  <p>
                    No CloudWatch graphs fabricated. Local execution mode:{" "}
                    <b>{mode?.label}</b>.
                  </p>
                )}
                {detailTab === "Security" && (
                  <p>
                    Security groups:{" "}
                    {detailInst.securityGroups
                      .map((g) => `${g.groupName} (${g.groupId})`)
                      .join(", ") || "None"}
                    . Packet filtering is not claimed in practice mode.
                  </p>
                )}
                {detailTab === "Networking" && (
                  <dl className="compact">
                    <div>
                      <dt>VPC</dt>
                      <dd>{detailInst.vpcId || "–"}</dd>
                    </div>
                    <div>
                      <dt>Subnet</dt>
                      <dd>{detailInst.subnetId || "–"}</dd>
                    </div>
                    <div>
                      <dt>Private IP</dt>
                      <dd>{detailInst.privateIp || "–"}</dd>
                    </div>
                    <div>
                      <dt>Public IP (simulated)</dt>
                      <dd>{detailInst.publicIp || "–"}</dd>
                    </div>
                  </dl>
                )}
                {detailTab === "Storage" && (
                  <p>
                    Root device: {detailInst.rootDeviceName} (
                    {detailInst.rootDeviceType}).{" "}
                    {detailInst.blockDevices.length} mapped device(s).
                  </p>
                )}
                {detailTab === "Tags" && (
                  <>
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Key</th>
                            <th>Value</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {detailInst.tags.length ? (
                            detailInst.tags.map((t) => (
                              <tr key={t.key}>
                                <td>
                                  <b>{t.key}</b>
                                </td>
                                <td>{t.value}</td>
                                <td>
                                  <button
                                    disabled={loading}
                                    onClick={() =>
                                      void removeTag(
                                        detailInst.instanceId,
                                        t.key,
                                      )
                                    }
                                  >
                                    Remove
                                  </button>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={3}>No tags.</td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    <div className="tools">
                      <input
                        placeholder="Tag key"
                        aria-label="New tag key"
                        value={tagKey}
                        onChange={(e) => setTagKey(e.target.value)}
                      />
                      <input
                        placeholder="Tag value"
                        aria-label="New tag value"
                        value={tagVal}
                        onChange={(e) => setTagVal(e.target.value)}
                      />
                      <button
                        className="primary"
                        disabled={loading || !tagKey.trim()}
                        onClick={() => void saveTag(detailInst.instanceId)}
                      >
                        Add / update tag
                      </button>
                    </div>
                  </>
                )}
              </section>
            </>
          )}

          {view === "images" && (
            <section className="box">
              <h1>AMIs ({catalog?.images.length || 0})</h1>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>AMI ID</th>
                      <th>Name</th>
                      <th>Architecture</th>
                      <th>Owner</th>
                      <th>Guest execution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalog?.images.map((img) => (
                      <tr key={img.imageId}>
                        <td>{img.imageId}</td>
                        <td>{img.name}</td>
                        <td>{img.architecture}</td>
                        <td>{img.ownerAlias || "–"}</td>
                        <td>
                          {img.executable ? "Verified" : "Simulated only"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {(view === "volumes" || view === "network" || view === "extras") && (
            <EC2Resources
              section={view}
              api={api}
              catalog={catalog}
              extras={extras}
              instances={instances}
              copy={copy}
              note={note}
              onReload={() => setTick((n) => n + 1)}
            />
          )}
        </main>
      </div>

      {modal === "connect" && selected[0] && (
        <Modal title="Connect to instance" close={() => setModal("")}>
          <div className="s3TabStack">
            <p>
              Instance: <b>{selected[0].name || selected[0].instanceId}</b> (
              <code>{selected[0].instanceId}</code>) · State:{" "}
              <span className="statusDot" data-s={selected[0].state} />{" "}
              <b>{selected[0].state}</b>
            </p>
            <p className="muted">
              {connInfo?.note || "Preparing direct container connection…"}
            </p>
            {selected[0].state !== "running" && (
              <div className="notice">
                Start this instance before connecting to its Linux shell.
              </div>
            )}
            {connInfo?.command && (
              <>
                <pre className="codeEditor">{connInfo.command}</pre>
                <div className="tools end">
                  {connInfo.cli && (
                    <button onClick={() => copy(connInfo.cli)}>
                      Copy AWS CLI describe
                    </button>
                  )}
                  <button onClick={() => copy(connInfo.command)}>
                    Copy command
                  </button>
                  <button
                    className="primary"
                    disabled={selected[0].state !== "running" || loading}
                    onClick={() => {
                      void (async () => {
                        setLoading(true);
                        setError("");
                        try {
                          const res = await api<{
                            opened: boolean;
                            command: string;
                            note?: string;
                          }>("ec2:openTerminal", {
                            IDs: [selected[0].instanceId],
                          });
                          if (res.opened) {
                            setNotice(
                              `Connected Terminal shell for ${selected[0].instanceId}.`,
                            );
                          } else {
                            copy(res.command);
                            setNotice(
                              res.note || "Command copied to clipboard.",
                            );
                          }
                          setModal("");
                        } catch (e) {
                          setError(String(e));
                        } finally {
                          setLoading(false);
                        }
                      })();
                    }}
                  >
                    {loading ? "Starting shell…" : "Connect in Terminal"}
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === "rename" && (
        <Modal title="Rename instance" close={() => setModal("")}>
          <label>
            Name tag
            <input
              autoFocus
              value={renameVal}
              onChange={(e) => setRenameVal(e.target.value)}
            />
          </label>
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button className="primary" onClick={doRename}>
              Save
            </button>
          </div>
        </Modal>
      )}
      {(modal === "start" ||
        modal === "stop" ||
        modal === "reboot" ||
        modal === "terminate") && (
        <Modal
          title={modal[0].toUpperCase() + modal.slice(1) + " instance(s)"}
          close={() => setModal("")}
        >
          <p>
            Selected: <b>{selIds.join(", ")}</b>
          </p>
          {modal === "terminate" && (
            <p className="notice">
              Termination permanently removes the instance record and any root
              volumes marked DeleteOnTermination.
            </p>
          )}
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button
              className="primary"
              onClick={() =>
                void runState(
                  ("ec2:" + modal) as
                    "ec2:start" | "ec2:stop" | "ec2:reboot" | "ec2:terminate",
                  modal,
                )
              }
            >
              Confirm {modal}
            </button>
          </div>
        </Modal>
      )}
      {pendingNav && (
        <Modal
          title="Discard launch configuration?"
          close={() => setPendingNav("")}
        >
          <p>Unsaved launch settings will be lost if you leave this page.</p>
          <div className="tools end">
            <button onClick={() => setPendingNav("")}>Stay</button>
            <button
              className="primary"
              onClick={() => {
                const target = pendingNav;
                dirty.current = false;
                setPendingNav("");
                setView(target);
                setError("");
                setNotice("");
              }}
            >
              Discard and leave
            </button>
          </div>
        </Modal>
      )}
      {cliWarn && (
        <Modal title="Copy AWS CLI command" close={() => setCliWarn("")}>
          <p>
            Copies a shell command using temporary practice credentials pointing
            at your local endpoint. It is never executed automatically.
          </p>
          <div className="tools end">
            <button
              onClick={() =>
                void copyCLI(
                  cliWarn === "describe_all" ? "describe" : cliWarn,
                  cliWarn === "describe_all" ? [] : selIds,
                )
              }
            >
              Copy describe
            </button>
            {selIds.length > 0 && (
              <>
                <button onClick={() => void copyCLI("stop")}>Copy stop</button>
                <button onClick={() => void copyCLI("terminate")}>
                  Copy terminate (destructive)
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
