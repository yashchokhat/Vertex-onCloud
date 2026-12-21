import { useEffect, useRef, useState } from "react";
import type { Call } from "./launch";
import { Icon, Modal } from "./Console";
import { ServiceIcon } from "./ServiceIcons";

type Cluster = {
  clusterArn: string;
  clusterName: string;
  status: string;
  registeredContainerInstancesCount: number;
  runningTasksCount: number;
  pendingTasksCount: number;
  activeServicesCount: number;
};

type TaskDef = {
  taskDefinitionArn: string;
  family: string;
  revision: number;
  status: string;
  networkMode: string;
  cpu?: string;
  memory?: string;
  containerDefinitions: {
    name: string;
    image: string;
    cpu?: number;
    memory?: number;
    portMappings?: { containerPort: number; protocol?: string }[];
  }[];
};

type EcsService = {
  serviceArn: string;
  serviceName: string;
  clusterArn: string;
  status: string;
  desiredCount: number;
  runningCount: number;
  pendingCount: number;
  taskDefinition: string;
  launchType: string;
};

type EcsTask = {
  taskArn: string;
  clusterArn: string;
  taskDefinitionArn: string;
  lastStatus: string;
  desiredStatus: string;
  launchType: string;
};

type View = "clusters" | "clusterDetail" | "taskDefs";

export function ECS({
  call,
  region,
  copy,
  note,
  home,
  help,
}: {
  call: Call;
  region: string;
  copy: (v: string) => void;
  note: (s: string) => void;
  home: () => void;
  help: () => void;
}) {
  const [rail, setRail] = useState(true);
  const [view, setView] = useState<View>("clusters");
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [taskDefs, setTaskDefs] = useState<TaskDef[]>([]);
  const [activeCluster, setActiveCluster] = useState("");
  const [services, setServices] = useState<EcsService[]>([]);
  const [tasks, setTasks] = useState<EcsTask[]>([]);
  const [tab, setTab] = useState<"Services" | "Tasks">("Services");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0);
  const [modal, setModal] = useState("");

  // Forms
  const [clusterName, setClusterName] = useState("");
  const [delConfirm, setDelConfirm] = useState("");
  const [tdFamily, setTdFamily] = useState("");
  const [tdNet, setTdNet] = useState("bridge");
  const [tdCName, setTdCName] = useState("web");
  const [tdImage, setTdImage] = useState("nginx:alpine");
  const [tdMem, setTdMem] = useState(256);
  const [tdCpu, setTdCpu] = useState(128);
  const [tdPort, setTdPort] = useState(80);
  const [svcName, setSvcName] = useState("");
  const [svcTd, setSvcTd] = useState("");
  const [svcCount, setSvcCount] = useState(1);
  const [runTd, setRunTd] = useState("");
  const reqSeq = useRef(0);

  const api: Call = (method, fields) =>
    call(method, { Region: region, ...fields });

  async function refresh() {
    const seq = ++reqSeq.current;
    setLoading(true);
    setErr("");
    try {
      if (view === "clusters") {
        const cs = await api<Cluster[]>("ecs:clusters");
        if (seq === reqSeq.current) setClusters(cs);
      } else if (view === "taskDefs") {
        const tds = await api<TaskDef[]>("ecs:taskDefs");
        if (seq === reqSeq.current) setTaskDefs(tds);
      } else if (view === "clusterDetail" && activeCluster) {
        const [det, tds] = await Promise.all([
          api<{ services: EcsService[]; tasks: EcsTask[] }>(
            "ecs:clusterDetail",
            { Key: activeCluster },
          ),
          api<TaskDef[]>("ecs:taskDefs"),
        ]);
        if (seq !== reqSeq.current) return;
        setServices(det.services || []);
        setTasks(det.tasks || []);
        setTaskDefs(tds || []);
        if (tds?.length && !svcTd)
          setSvcTd(`${tds[0].family}:${tds[0].revision}`);
        if (tds?.length && !runTd)
          setRunTd(`${tds[0].family}:${tds[0].revision}`);
      }
    } catch (e) {
      if (seq === reqSeq.current) setErr(String(e));
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [region, view, activeCluster, tick]);

  async function act(fn: () => Promise<void>, okMsg: string) {
    setLoading(true);
    setErr("");
    setMsg("");
    try {
      await fn();
      setMsg(okMsg);
      note(okMsg);
      setModal("");
      setTick((n) => n + 1);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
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
        <button className="link" onClick={() => setView("clusters")}>
          Amazon ECS
        </button>{" "}
        ›{" "}
        <span>
          {view === "clusters"
            ? "Clusters"
            : view === "taskDefs"
              ? "Task definitions"
              : activeCluster}
        </span>
        <button className="plain" aria-label="ECS help" onClick={help}>
          <Icon name="help" />
        </button>
      </div>

      <div className="serviceLayout">
        {rail && (
          <aside className="rail">
            <div className="row">
              <span className="serviceHeaderRow">
                <ServiceIcon id="ecs" size={26} />
                <h2 style={{ margin: 0 }}>Amazon ECS</h2>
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
              className={"link" + (view === "clusters" ? " chosen" : "")}
              onClick={() => setView("clusters")}
            >
              Clusters
            </button>
            <button
              className={"link" + (view === "taskDefs" ? " chosen" : "")}
              onClick={() => setView("taskDefs")}
            >
              Task definitions
            </button>
          </aside>
        )}

        <main className="s3">
          {loading && <div className="vtxLoadingBar" aria-label="Loading" />}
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

          {view === "clusters" && (
            <>
              <div className="row">
                <h1>
                  Clusters <span>({clusters.length})</span>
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
                    onClick={() =>
                      void act(async () => {
                        copy(await api<string>("ecs:cli", { Arg: "clusters" }));
                      }, "Copied ECS CLI command.")
                    }
                  >
                    Copy CLI
                  </button>
                  <button
                    className="primary"
                    onClick={() => {
                      setClusterName("");
                      setModal("createCluster");
                    }}
                  >
                    Create cluster
                  </button>
                </div>
              </div>
              <section className="box">
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Cluster name</th>
                        <th>Status</th>
                        <th>Active services</th>
                        <th>Running tasks</th>
                        <th>Pending tasks</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {clusters.map((c) => (
                        <tr key={c.clusterArn}>
                          <td>
                            <button
                              className="link"
                              onClick={() => {
                                setActiveCluster(c.clusterName);
                                setView("clusterDetail");
                              }}
                            >
                              {c.clusterName}
                            </button>
                          </td>
                          <td>
                            <span
                              className="statusDot"
                              data-s={
                                c.status === "ACTIVE" ? "running" : "stopped"
                              }
                            />{" "}
                            {c.status}
                          </td>
                          <td>{c.activeServicesCount}</td>
                          <td>{c.runningTasksCount}</td>
                          <td>{c.pendingTasksCount}</td>
                          <td>
                            <button
                              className="link"
                              onClick={() => copy(c.clusterArn)}
                            >
                              Copy ARN
                            </button>{" "}
                            <button
                              onClick={() => {
                                setActiveCluster(c.clusterName);
                                setDelConfirm("");
                                setModal("deleteCluster");
                              }}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!loading && !clusters.length && (
                  <p className="empty">No ECS clusters in {region}.</p>
                )}
              </section>
            </>
          )}

          {view === "taskDefs" && (
            <>
              <div className="row">
                <h1>
                  Task definitions <span>({taskDefs.length})</span>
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
                    className="primary"
                    onClick={() => setModal("registerTd")}
                  >
                    Create task definition
                  </button>
                </div>
              </div>
              <section className="box">
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Family : Revision</th>
                        <th>Status</th>
                        <th>Network mode</th>
                        <th>Containers</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {taskDefs.map((td) => (
                        <tr key={td.taskDefinitionArn}>
                          <td>
                            <b>
                              {td.family}:{td.revision}
                            </b>
                          </td>
                          <td>{td.status}</td>
                          <td>{td.networkMode || "bridge"}</td>
                          <td>
                            {td.containerDefinitions
                              .map((cd) => `${cd.name} (${cd.image})`)
                              .join(", ")}
                          </td>
                          <td>
                            <button
                              className="link"
                              onClick={() => copy(td.taskDefinitionArn)}
                            >
                              Copy ARN
                            </button>{" "}
                            <button
                              onClick={() =>
                                void act(async () => {
                                  await api("ecs:deregisterTaskDef", {
                                    Key: td.taskDefinitionArn,
                                  });
                                }, `Deregistered ${td.family}:${td.revision}.`)
                              }
                            >
                              Deregister
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!loading && !taskDefs.length && (
                  <p className="empty">No task definitions registered.</p>
                )}
              </section>
            </>
          )}

          {view === "clusterDetail" && (
            <>
              <div className="row">
                <h1>{activeCluster}</h1>
                <div className="tools">
                  <button
                    disabled={loading}
                    onClick={() => setTick((n) => n + 1)}
                  >
                    <Icon name="refresh" />
                  </button>
                  <button onClick={() => setModal("runTask")}>Run task</button>
                  <button
                    className="primary"
                    onClick={() => setModal("createService")}
                  >
                    Create service
                  </button>
                </div>
              </div>
              <div className="tabs">
                {(["Services", "Tasks"] as const).map((t) => (
                  <button
                    key={t}
                    aria-pressed={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t} ({t === "Services" ? services.length : tasks.length})
                  </button>
                ))}
              </div>
              <section className="box">
                {tab === "Services" ? (
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Service name</th>
                          <th>Status</th>
                          <th>Task definition</th>
                          <th>Desired / Running</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {services.map((s) => (
                          <tr key={s.serviceArn}>
                            <td>
                              <b>{s.serviceName}</b>
                            </td>
                            <td>
                              <span
                                className="statusDot"
                                data-s={
                                  s.status === "ACTIVE" ? "running" : "stopped"
                                }
                              />{" "}
                              {s.status}
                            </td>
                            <td>{s.taskDefinition.split("/").pop()}</td>
                            <td>
                              {s.desiredCount} / {s.runningCount}
                            </td>
                            <td>
                              <button
                                onClick={() =>
                                  void act(
                                    async () => {
                                      await api("ecs:updateService", {
                                        Arg: JSON.stringify({
                                          cluster: activeCluster,
                                          service: s.serviceName,
                                          desiredCount: s.desiredCount + 1,
                                        }),
                                      });
                                    },
                                    `Scaled ${s.serviceName} to ${s.desiredCount + 1}.`,
                                  )
                                }
                              >
                                +1
                              </button>{" "}
                              <button
                                onClick={() =>
                                  void act(async () => {
                                    await api("ecs:deleteService", {
                                      Arg: JSON.stringify({
                                        cluster: activeCluster,
                                        service: s.serviceName,
                                      }),
                                    });
                                  }, `Deleted service ${s.serviceName}.`)
                                }
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!services.length && (
                      <p className="empty">No services in this cluster.</p>
                    )}
                  </div>
                ) : (
                  <div className="scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Task ID</th>
                          <th>Status</th>
                          <th>Task definition</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {tasks.map((t) => (
                          <tr key={t.taskArn}>
                            <td>
                              <code>{t.taskArn.split("/").pop()}</code>
                            </td>
                            <td>{t.lastStatus}</td>
                            <td>{t.taskDefinitionArn.split("/").pop()}</td>
                            <td>
                              <button
                                onClick={() =>
                                  void act(async () => {
                                    await api("ecs:stopTask", {
                                      Arg: JSON.stringify({
                                        cluster: activeCluster,
                                        task: t.taskArn,
                                      }),
                                    });
                                  }, "Stop task requested.")
                                }
                              >
                                Stop
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!tasks.length && (
                      <p className="empty">No running tasks returned.</p>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      {modal === "createCluster" && (
        <Modal title="Create cluster" close={() => setModal("")}>
          <label>
            Cluster name
            <input
              autoFocus
              placeholder="my-ecs-cluster"
              value={clusterName}
              onChange={(e) => setClusterName(e.target.value)}
            />
          </label>
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button
              className="primary"
              disabled={!clusterName.trim() || loading}
              onClick={() =>
                void act(async () => {
                  await api("ecs:createCluster", { Arg: clusterName.trim() });
                }, `Created cluster "${clusterName.trim()}".`)
              }
            >
              Create
            </button>
          </div>
        </Modal>
      )}

      {modal === "deleteCluster" && (
        <Modal title="Delete cluster" close={() => setModal("")}>
          <p>
            Type <b>{activeCluster}</b> to confirm deletion.
          </p>
          <input
            autoFocus
            value={delConfirm}
            onChange={(e) => setDelConfirm(e.target.value)}
          />
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button
              className="primary"
              disabled={delConfirm !== activeCluster || loading}
              onClick={() =>
                void act(async () => {
                  await api("ecs:deleteCluster", {
                    Key: activeCluster,
                    Confirm: delConfirm,
                  });
                  setView("clusters");
                }, `Deleted cluster "${activeCluster}".`)
              }
            >
              Delete
            </button>
          </div>
        </Modal>
      )}

      {modal === "registerTd" && (
        <Modal title="Create task definition" close={() => setModal("")}>
          <div className="s3TabStack">
            <div className="formGrid2">
              <label>
                Family name
                <input
                  placeholder="vertex-app"
                  value={tdFamily}
                  onChange={(e) => setTdFamily(e.target.value)}
                />
              </label>
              <label>
                Network mode
                <select
                  value={tdNet}
                  onChange={(e) => setTdNet(e.target.value)}
                >
                  <option value="bridge">bridge</option>
                  <option value="awsvpc">awsvpc</option>
                  <option value="host">host</option>
                </select>
              </label>
            </div>
            <div className="formGrid2">
              <label>
                Container name
                <input
                  value={tdCName}
                  onChange={(e) => setTdCName(e.target.value)}
                />
              </label>
              <label>
                Image
                <input
                  value={tdImage}
                  onChange={(e) => setTdImage(e.target.value)}
                />
              </label>
            </div>
            <div className="formGrid3">
              <label>
                CPU units
                <input
                  type="number"
                  value={tdCpu}
                  onChange={(e) => setTdCpu(Number(e.target.value) || 128)}
                />
              </label>
              <label>
                Memory (MiB)
                <input
                  type="number"
                  value={tdMem}
                  onChange={(e) => setTdMem(Number(e.target.value) || 256)}
                />
              </label>
              <label>
                Container port
                <input
                  type="number"
                  value={tdPort}
                  onChange={(e) => setTdPort(Number(e.target.value) || 80)}
                />
              </label>
            </div>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={!tdFamily.trim() || loading}
                onClick={() =>
                  void act(async () => {
                    await api("ecs:registerTaskDef", {
                      Arg: JSON.stringify({
                        family: tdFamily.trim(),
                        networkMode: tdNet,
                        containerDefinitions: [
                          {
                            name: tdCName.trim() || "app",
                            image: tdImage.trim() || "nginx:alpine",
                            cpu: tdCpu,
                            memory: tdMem,
                            essential: true,
                            portMappings: [
                              { containerPort: tdPort, protocol: "tcp" },
                            ],
                          },
                        ],
                      }),
                    });
                    setTdFamily("");
                  }, "Task definition registered.")
                }
              >
                Register
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === "createService" && (
        <Modal title="Create service" close={() => setModal("")}>
          <div className="s3TabStack">
            <label>
              Service name
              <input
                placeholder="web-svc"
                value={svcName}
                onChange={(e) => setSvcName(e.target.value)}
              />
            </label>
            <label>
              Task definition
              <select value={svcTd} onChange={(e) => setSvcTd(e.target.value)}>
                {taskDefs.map((td) => {
                  const ref = `${td.family}:${td.revision}`;
                  return (
                    <option key={td.taskDefinitionArn} value={ref}>
                      {ref}
                    </option>
                  );
                })}
              </select>
            </label>
            <label>
              Desired count
              <input
                type="number"
                min={0}
                value={svcCount}
                onChange={(e) => setSvcCount(Number(e.target.value) || 0)}
              />
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={!svcName.trim() || !svcTd || loading}
                onClick={() =>
                  void act(async () => {
                    await api("ecs:createService", {
                      Arg: JSON.stringify({
                        cluster: activeCluster,
                        serviceName: svcName.trim(),
                        taskDefinition: svcTd,
                        desiredCount: svcCount,
                      }),
                    });
                    setSvcName("");
                  }, `Created service "${svcName.trim()}".`)
                }
              >
                Create
              </button>
            </div>
          </div>
        </Modal>
      )}

      {modal === "runTask" && (
        <Modal title="Run task" close={() => setModal("")}>
          <div className="s3TabStack">
            <label>
              Task definition
              <select value={runTd} onChange={(e) => setRunTd(e.target.value)}>
                {taskDefs.map((td) => {
                  const ref = `${td.family}:${td.revision}`;
                  return (
                    <option key={td.taskDefinitionArn} value={ref}>
                      {ref}
                    </option>
                  );
                })}
              </select>
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={!runTd || loading}
                onClick={() =>
                  void act(async () => {
                    await api("ecs:runTask", {
                      Arg: JSON.stringify({
                        cluster: activeCluster,
                        taskDefinition: runTd,
                      }),
                    });
                  }, "Task started.")
                }
              >
                Run
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
