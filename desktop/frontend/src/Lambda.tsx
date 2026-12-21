import { useEffect, useRef, useState } from "react";
import type { Call } from "./launch";
import { Icon, Modal } from "./Console";
import { ServiceIcon } from "./ServiceIcons";
import { size } from "./Upload";

type LambdaFn = {
  FunctionName: string;
  FunctionArn: string;
  Runtime: string;
  Role: string;
  Handler: string;
  Description: string;
  Timeout: number;
  MemorySize: number;
  CodeSize: number;
  LastModified: string;
  Version: string;
  State: string;
  Architectures?: string[];
  EphemeralStorage?: { Size: number };
  Environment?: { Variables?: Record<string, string> };
};

type LambdaDetail = {
  config: LambdaFn;
  tags: Record<string, string>;
  url?: { FunctionUrl: string; AuthType: string } | null;
  aliases: { AliasArn: string; Name: string; FunctionVersion: string }[];
  versions: LambdaFn[];
  concurrency?: number | null;
  policy?: string;
};

const TEST_PRESETS: Record<string, string> = {
  "Hello World": '{\n  "hello": "vertex"\n}',
  "S3 Put":
    '{\n  "Records": [\n    {\n      "eventSource": "aws:s3",\n      "s3": { "bucket": { "name": "my-bucket" }, "object": { "key": "images/test.png" } }\n    }\n  ]\n}',
  "API Gateway HTTP":
    '{\n  "rawPath": "/items",\n  "requestContext": { "http": { "method": "GET" } }\n}',
};

type DashData = {
  settings: {
    AccountLimit: {
      TotalCodeSize: number;
      ConcurrentExecutions: number;
      UnreservedConcurrentExecutions: number;
    };
    AccountUsage: { TotalCodeSize: number; FunctionCount: number };
  };
  functions: LambdaFn[];
  layers: number;
  eventSrcs: number;
};

type View = "dashboard" | "functions" | "create" | "detail" | "layers" | "esms";

const STARTERS: Record<
  string,
  { file: string; handler: string; code: string }
> = {
  "nodejs20.x": {
    file: "index.mjs",
    handler: "index.handler",
    code: `export const handler = async (event) => {\n  console.log("Event:", JSON.stringify(event));\n  return {\n    statusCode: 200,\n    body: JSON.stringify({ message: "Hello from Vertex Lambda!", event }),\n  };\n};\n`,
  },
  "nodejs22.x": {
    file: "index.mjs",
    handler: "index.handler",
    code: `export const handler = async (event) => {\n  return { ok: true, received: event };\n};\n`,
  },
  "python3.12": {
    file: "lambda_function.py",
    handler: "lambda_function.lambda_handler",
    code: `import json\n\ndef lambda_handler(event, context):\n    print("Event:", json.dumps(event))\n    return {"statusCode": 200, "body": json.dumps({"message": "Hello from Vertex Lambda!", "event": event})}\n`,
  },
  "python3.13": {
    file: "lambda_function.py",
    handler: "lambda_function.lambda_handler",
    code: `def lambda_handler(event, context):\n    return {"ok": True, "event": event}\n`,
  },
};

export function Lambda({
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
  const [view, setView] = useState<View>("functions");
  const [dash, setDash] = useState<DashData>();
  const [fns, setFns] = useState<LambdaFn[]>([]);
  const [layers, setLayers] = useState<Record<string, unknown>[]>([]);
  const [esms, setEsms] = useState<Record<string, unknown>[]>([]);
  const [activeName, setActiveName] = useState("");
  const [detail, setDetail] = useState<LambdaDetail>();
  const [tab, setTab] = useState("Code");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0);
  const [delName, setDelName] = useState("");
  const [delConfirm, setDelConfirm] = useState("");

  // Create form
  const [cName, setCName] = useState("");
  const [cRuntime, setCRuntime] = useState("nodejs20.x");
  const [cArch, setCArch] = useState("arm64");
  const [cHandler, setCHandler] = useState(STARTERS["nodejs20.x"].handler);
  const [cFile, setCFile] = useState(STARTERS["nodejs20.x"].file);
  const [cCode, setCCode] = useState(STARTERS["nodejs20.x"].code);
  const [cRole, setCRole] = useState(
    "arn:aws:iam::000000000000:role/lambda-role",
  );
  const [cDesc, setCDesc] = useState("");
  const [cMem, setCMem] = useState(128);
  const [cTimeout, setCTimeout] = useState(10);
  const [cTmp, setCTmp] = useState(512);
  const [cfgSub, setCfgSub] = useState("General");
  const [cfgTmp, setCfgTmp] = useState(512);
  const [urlCors, setUrlCors] = useState("*");
  const [permSid, setPermSid] = useState("");
  const [permPrincipal, setPermPrincipal] = useState("s3.amazonaws.com");
  const [permAction, setPermAction] = useState("lambda:InvokeFunction");

  // Detail editors
  const [editFile, setEditFile] = useState("index.mjs");
  const [editCode, setEditCode] = useState(STARTERS["nodejs20.x"].code);
  const [testPayload, setTestPayload] = useState('{\n  "hello": "vertex"\n}');
  const [invType, setInvType] = useState("RequestResponse");
  const [invRes, setInvRes] = useState<{
    statusCode: number;
    functionError: string;
    payload: string;
    logs: string;
    durationMs?: number;
    image?: string;
  }>();
  const [cfgDesc, setCfgDesc] = useState("");
  const [cfgHandler, setCfgHandler] = useState("");
  const [cfgMem, setCfgMem] = useState(128);
  const [cfgTimeout, setCfgTimeout] = useState(10);
  const [envRows, setEnvRows] = useState<{ k: string; v: string }[]>([]);
  const [urlAuth, setUrlAuth] = useState("NONE");
  const [concVal, setConcVal] = useState(5);
  const [aliasName, setAliasName] = useState("");
  const [aliasVer, setAliasVer] = useState("1");
  const [verDesc, setVerDesc] = useState("");
  const [tagKey, setTagKey] = useState("");
  const [tagVal, setTagVal] = useState("");
  const reqSeq = useRef(0);

  const api: Call = (method, fields) =>
    call(method, { Region: region, ...fields });

  async function refresh() {
    const seq = ++reqSeq.current;
    setLoading(true);
    setErr("");
    try {
      if (view === "dashboard") {
        const d = await api<DashData>("lambda:dashboard");
        if (seq === reqSeq.current) setDash(d);
      } else if (view === "functions") {
        const list = await api<LambdaFn[]>("lambda:list");
        if (seq === reqSeq.current) setFns(list);
      } else if (view === "layers") {
        const ls = await api<Record<string, unknown>[]>("lambda:layers");
        if (seq === reqSeq.current) setLayers(ls);
      } else if (view === "esms") {
        const es = await api<Record<string, unknown>[]>("lambda:eventSources");
        if (seq === reqSeq.current) setEsms(es);
      } else if (view === "detail" && activeName) {
        const d = await api<LambdaDetail>("lambda:get", { Key: activeName });
        if (seq !== reqSeq.current) return;
        setDetail(d);
        setCfgDesc(d.config.Description || "");
        setCfgHandler(d.config.Handler || "");
        setCfgMem(d.config.MemorySize || 128);
        setCfgTimeout(d.config.Timeout || 10);
        setCfgTmp(d.config.EphemeralStorage?.Size || 512);
        const st = STARTERS[d.config.Runtime];
        if (st) setEditFile(st.file);
        const vars = d.config.Environment?.Variables || {};
        setEnvRows(Object.entries(vars).map(([k, v]) => ({ k, v })));
        if (d.concurrency != null) setConcVal(d.concurrency);
      }
    } catch (e) {
      if (seq === reqSeq.current) setErr(String(e));
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [region, view, activeName, tick]);

  async function act(fn: () => Promise<void>, okMsg?: string) {
    setLoading(true);
    setErr("");
    setMsg("");
    try {
      await fn();
      if (okMsg) {
        setMsg(okMsg);
        note(okMsg);
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  function changeRuntime(rt: string) {
    setCRuntime(rt);
    const st = STARTERS[rt];
    if (st) {
      setCHandler(st.handler);
      setCFile(st.file);
      setCCode(st.code);
    }
  }

  const filtered = fns.filter((f) =>
    (f.FunctionName + " " + f.Runtime + " " + f.Description)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );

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
        <button className="link" onClick={() => setView("functions")}>
          AWS Lambda
        </button>{" "}
        ›{" "}
        <span>
          {view === "dashboard"
            ? "Dashboard"
            : view === "functions"
              ? "Functions"
              : view === "create"
                ? "Create function"
                : view === "detail"
                  ? activeName
                  : view === "layers"
                    ? "Layers"
                    : "Event source mappings"}
        </span>
        <button className="plain" aria-label="Lambda help" onClick={help}>
          <Icon name="help" />
        </button>
      </div>

      <div className="serviceLayout">
        {rail && (
          <aside className="rail">
            <div className="row">
              <span className="serviceHeaderRow">
                <ServiceIcon id="lambda" size={26} />
                <h2 style={{ margin: 0 }}>AWS Lambda</h2>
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
              onClick={() => setView("dashboard")}
            >
              Dashboard
            </button>
            <button
              className={"link" + (view === "functions" ? " chosen" : "")}
              onClick={() => setView("functions")}
            >
              Functions
            </button>
            <details open>
              <summary>Additional resources</summary>
              <button
                className={"link" + (view === "layers" ? " chosen" : "")}
                onClick={() => setView("layers")}
              >
                Layers
              </button>
              <button
                className={"link" + (view === "esms" ? " chosen" : "")}
                onClick={() => setView("esms")}
              >
                Event source mappings
              </button>
            </details>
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

          {view === "dashboard" && (
            <>
              <div className="row">
                <h1>Lambda Dashboard</h1>
                <button className="primary" onClick={() => setView("create")}>
                  Create function
                </button>
              </div>
              <div className="s3StatRow">
                <div className="s3Stat">
                  <span>Functions</span>
                  <strong>
                    {dash?.settings.AccountUsage.FunctionCount ?? 0}
                  </strong>
                </div>
                <div className="s3Stat">
                  <span>Code storage used</span>
                  <strong>
                    {size(dash?.settings.AccountUsage.TotalCodeSize ?? 0)}
                  </strong>
                </div>
                <div className="s3Stat">
                  <span>Layers</span>
                  <strong>{dash?.layers ?? 0}</strong>
                </div>
                <div className="s3Stat">
                  <span>Concurrent executions limit</span>
                  <strong>
                    {dash?.settings.AccountLimit.ConcurrentExecutions ?? "–"}
                  </strong>
                </div>
              </div>
            </>
          )}

          {view === "functions" && (
            <>
              <div className="row">
                <h1>
                  Functions <span>({fns.length})</span>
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
                      void act(async () =>
                        copy(await api<string>("lambda:cli", { Arg: "list" })),
                      )
                    }
                  >
                    Copy CLI
                  </button>
                  <button className="primary" onClick={() => setView("create")}>
                    Create function
                  </button>
                </div>
              </div>
              <section className="box">
                <input
                  type="search"
                  placeholder="Find functions by name, runtime, or description"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Function name</th>
                        <th>Runtime</th>
                        <th>Architecture</th>
                        <th>Code size</th>
                        <th>Memory / Timeout</th>
                        <th>Last modified</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((f) => (
                        <tr key={f.FunctionName}>
                          <td>
                            <button
                              className="link"
                              onClick={() => {
                                setActiveName(f.FunctionName);
                                setTab("Code");
                                setInvRes(undefined);
                                setView("detail");
                              }}
                            >
                              {f.FunctionName}
                            </button>
                          </td>
                          <td>{f.Runtime || "–"}</td>
                          <td>{f.Architectures?.join(", ") || "–"}</td>
                          <td>{size(f.CodeSize)}</td>
                          <td>
                            {f.MemorySize} MB / {f.Timeout} s
                          </td>
                          <td>{f.LastModified || "–"}</td>
                          <td>
                            <button
                              className="link"
                              onClick={() => copy(f.FunctionArn)}
                            >
                              Copy ARN
                            </button>{" "}
                            <button
                              onClick={() => {
                                setDelName(f.FunctionName);
                                setDelConfirm("");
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
                {!loading && !filtered.length && (
                  <p className="empty">No Lambda functions in {region}.</p>
                )}
              </section>
            </>
          )}

          {view === "create" && (
            <div className="s3TabStack">
              <h1>Create function</h1>
              <section className="box">
                <h2>Basic information</h2>
                <label>
                  Function name
                  <input
                    placeholder="my-local-function"
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                  />
                </label>
                <div className="tools">
                  <label>
                    Runtime
                    <select
                      value={cRuntime}
                      onChange={(e) => changeRuntime(e.target.value)}
                    >
                      {Object.keys(STARTERS).map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Architecture
                    <select
                      value={cArch}
                      onChange={(e) => setCArch(e.target.value)}
                    >
                      <option value="arm64">arm64</option>
                      <option value="x86_64">x86_64</option>
                    </select>
                  </label>
                  <label>
                    Handler
                    <input
                      value={cHandler}
                      onChange={(e) => setCHandler(e.target.value)}
                    />
                  </label>
                </div>
                <div className="tools">
                  <label>
                    Memory (MB)
                    <input
                      type="number"
                      min={128}
                      max={10240}
                      value={cMem}
                      onChange={(e) => setCMem(Number(e.target.value) || 128)}
                    />
                  </label>
                  <label>
                    Timeout (s)
                    <input
                      type="number"
                      min={1}
                      max={900}
                      value={cTimeout}
                      onChange={(e) =>
                        setCTimeout(Number(e.target.value) || 10)
                      }
                    />
                  </label>
                  <label>
                    Ephemeral /tmp (MB)
                    <input
                      type="number"
                      min={512}
                      max={10240}
                      value={cTmp}
                      onChange={(e) => setCTmp(Number(e.target.value) || 512)}
                    />
                  </label>
                </div>
                <label>
                  Description (optional)
                  <input
                    value={cDesc}
                    onChange={(e) => setCDesc(e.target.value)}
                  />
                </label>
                <label>
                  Execution role ARN
                  <input
                    value={cRole}
                    onChange={(e) => setCRole(e.target.value)}
                  />
                </label>
              </section>
              <section className="box">
                <h2>Inline starter code</h2>
                <label>
                  Filename
                  <input
                    value={cFile}
                    onChange={(e) => setCFile(e.target.value)}
                  />
                </label>
                <textarea
                  className="codeEditor"
                  rows={10}
                  value={cCode}
                  onChange={(e) => setCCode(e.target.value)}
                />
              </section>
              <div className="tools end">
                <button onClick={() => setView("functions")}>Cancel</button>
                <button
                  className="primary"
                  disabled={loading || !cName.trim()}
                  onClick={() =>
                    void act(async () => {
                      const created = await api<LambdaFn>("lambda:create", {
                        Arg: JSON.stringify({
                          functionName: cName.trim(),
                          runtime: cRuntime,
                          arch: cArch,
                          handler: cHandler.trim(),
                          role: cRole.trim(),
                          description: cDesc,
                          memorySize: cMem,
                          timeout: cTimeout,
                          ephemeralStorage: cTmp,
                          filename: cFile.trim(),
                          code: cCode,
                        }),
                      });
                      setActiveName(created.FunctionName);
                      setCName("");
                      setView("detail");
                    }, `Created Lambda function "${cName.trim()}".`)
                  }
                >
                  Create function
                </button>
              </div>
            </div>
          )}

          {view === "detail" && detail && (
            <div className="s3TabStack">
              <div className="row">
                <h1>
                  {detail.config.FunctionName}{" "}
                  <span>({detail.config.Runtime})</span>
                </h1>
                <div className="tools">
                  <button onClick={() => copy(detail.config.FunctionArn)}>
                    Copy ARN
                  </button>
                  <button
                    disabled={loading}
                    onClick={() =>
                      void act(async () => {
                        const env: Record<string, string> = {};
                        for (const r of envRows)
                          if (r.k.trim()) env[r.k.trim()] = r.v;
                        const res = await api<{
                          opened: boolean;
                          command: string;
                        }>("lambda:openTerminal", {
                          Key: detail.config.FunctionName,
                          Arg: JSON.stringify({
                            runtime: detail.config.Runtime,
                            handler: detail.config.Handler,
                            filename: editFile.trim(),
                            code: editCode,
                            payload: testPayload,
                            timeout: detail.config.Timeout,
                            memoryMB: detail.config.MemorySize,
                            env,
                          }),
                        });
                        if (!res.opened) copy(res.command);
                      }, "Opened Lambda runtime container in Terminal.")
                    }
                  >
                    Open in Terminal
                  </button>
                  <button
                    onClick={() =>
                      void act(async () =>
                        copy(
                          await api<string>("lambda:cli", {
                            Arg: "invoke",
                            Key: detail.config.FunctionName,
                          }),
                        ),
                      )
                    }
                  >
                    Copy invoke CLI
                  </button>
                  <button onClick={() => setView("functions")}>Back</button>
                </div>
              </div>
              <div className="tabs">
                {["Code", "Test", "Configuration", "Aliases", "Versions"].map(
                  (t) => (
                    <button
                      key={t}
                      aria-pressed={tab === t}
                      onClick={() => setTab(t)}
                    >
                      {t}
                    </button>
                  ),
                )}
              </div>

              {tab === "Code" && (
                <section className="box">
                  <h2>Code source</h2>
                  <p className="muted">
                    Zip packaged locally in Go and uploaded to Floci via{" "}
                    <code>UpdateFunctionCode</code>.
                  </p>
                  <label>
                    Filename
                    <input
                      value={editFile}
                      onChange={(e) => setEditFile(e.target.value)}
                    />
                  </label>
                  <textarea
                    className="codeEditor"
                    rows={12}
                    value={editCode}
                    onChange={(e) => setEditCode(e.target.value)}
                  />
                  <div className="tools end">
                    <button
                      className="primary"
                      disabled={loading}
                      onClick={() =>
                        void act(async () => {
                          await api("lambda:updateCode", {
                            Key: activeName,
                            Arg: JSON.stringify({
                              filename: editFile.trim(),
                              code: editCode,
                            }),
                          });
                          setTick((n) => n + 1);
                        }, "Function code deployed.")
                      }
                    >
                      Deploy code
                    </button>
                  </div>
                </section>
              )}

              {tab === "Test" && (
                <section className="box">
                  <h2>Test event</h2>
                  <div className="tools">
                    <label>
                      Invocation type
                      <select
                        value={invType}
                        onChange={(e) => setInvType(e.target.value)}
                      >
                        <option value="RequestResponse">
                          RequestResponse (sync)
                        </option>
                        <option value="Event">Event (async)</option>
                        <option value="DryRun">DryRun (validate)</option>
                      </select>
                    </label>
                    {Object.entries(TEST_PRESETS).map(([lbl, json]) => (
                      <button key={lbl} onClick={() => setTestPayload(json)}>
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className="codeEditor"
                    rows={7}
                    value={testPayload}
                    onChange={(e) => setTestPayload(e.target.value)}
                  />
                  <div className="tools end">
                    <button
                      disabled={loading}
                      onClick={() =>
                        void act(async () => {
                          const env: Record<string, string> = {};
                          for (const r of envRows)
                            if (r.k.trim()) env[r.k.trim()] = r.v;
                          setInvRes(
                            await api("lambda:runLocal", {
                              Key: activeName,
                              Arg: JSON.stringify({
                                runtime: detail.config.Runtime,
                                handler: detail.config.Handler,
                                filename: editFile.trim(),
                                code: editCode,
                                payload: testPayload,
                                timeout: detail.config.Timeout,
                                memoryMB: detail.config.MemorySize,
                                env,
                              }),
                            }),
                          );
                        }, "Executed locally in isolated Docker runtime.")
                      }
                    >
                      Run locally (Docker)
                    </button>
                    <button
                      className="primary"
                      disabled={loading}
                      onClick={() =>
                        void act(async () => {
                          setInvRes(
                            await api("lambda:invoke", {
                              Key: activeName,
                              Token: invType,
                              Arg: testPayload,
                            }),
                          );
                        }, "Function invoked.")
                      }
                    >
                      Invoke (Floci)
                    </button>
                  </div>
                  {invRes && (
                    <div className="box">
                      <p>
                        HTTP <b>{invRes.statusCode}</b>{" "}
                        {invRes.durationMs != null && (
                          <span className="muted">
                            · {invRes.durationMs} ms
                          </span>
                        )}{" "}
                        {invRes.image && (
                          <span className="muted">· {invRes.image}</span>
                        )}{" "}
                        {invRes.functionError && (
                          <span className="bad">· {invRes.functionError}</span>
                        )}
                      </p>
                      <pre className="codeEditor">
                        {invRes.payload || "(empty response)"}
                      </pre>
                      {invRes.logs && (
                        <>
                          <h3>Logs</h3>
                          <pre className="codeEditor">{invRes.logs}</pre>
                        </>
                      )}
                    </div>
                  )}
                </section>
              )}

              {tab === "Configuration" && (
                <div className="subNavLayout">
                  <nav
                    className="subNav box"
                    aria-label="Configuration sections"
                  >
                    {[
                      "General",
                      "Environment",
                      "Function URL",
                      "Concurrency",
                      "Permissions",
                      "Tags",
                    ].map((s) => (
                      <button
                        key={s}
                        className={cfgSub === s ? "chosen" : ""}
                        onClick={() => setCfgSub(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </nav>
                  <div className="s3TabStack">
                    {cfgSub === "General" && (
                      <section className="box">
                        <h2>General configuration</h2>
                        <label>
                          Description
                          <input
                            value={cfgDesc}
                            onChange={(e) => setCfgDesc(e.target.value)}
                          />
                        </label>
                        <div className="formGrid2">
                          <label>
                            Handler
                            <input
                              value={cfgHandler}
                              onChange={(e) => setCfgHandler(e.target.value)}
                            />
                          </label>
                          <label>
                            Memory (MB)
                            <input
                              type="number"
                              min={128}
                              max={10240}
                              value={cfgMem}
                              onChange={(e) =>
                                setCfgMem(Number(e.target.value) || 128)
                              }
                            />
                          </label>
                          <label>
                            Timeout (s)
                            <input
                              type="number"
                              min={1}
                              max={900}
                              value={cfgTimeout}
                              onChange={(e) =>
                                setCfgTimeout(Number(e.target.value) || 10)
                              }
                            />
                          </label>
                          <label>
                            Ephemeral /tmp (MB)
                            <input
                              type="number"
                              min={512}
                              max={10240}
                              value={cfgTmp}
                              onChange={(e) =>
                                setCfgTmp(Number(e.target.value) || 512)
                              }
                            />
                          </label>
                        </div>
                        <div className="tools end">
                          <button
                            className="primary"
                            disabled={loading}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:updateConfig", {
                                  Key: activeName,
                                  Arg: JSON.stringify({
                                    Description: cfgDesc,
                                    Handler: cfgHandler.trim(),
                                    MemorySize: cfgMem,
                                    Timeout: cfgTimeout,
                                    EphemeralStorage: { Size: cfgTmp },
                                  }),
                                });
                                setTick((n) => n + 1);
                              }, "General configuration saved.")
                            }
                          >
                            Save general config
                          </button>
                        </div>
                      </section>
                    )}

                    {cfgSub === "Environment" && (
                      <section className="box">
                        <h2>Environment variables ({envRows.length})</h2>
                        {envRows.map((row, i) => (
                          <div className="tools" key={i}>
                            <input
                              placeholder="KEY"
                              value={row.k}
                              onChange={(e) =>
                                setEnvRows(
                                  envRows.map((x, j) =>
                                    j === i ? { ...x, k: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                            <input
                              placeholder="value"
                              value={row.v}
                              onChange={(e) =>
                                setEnvRows(
                                  envRows.map((x, j) =>
                                    j === i ? { ...x, v: e.target.value } : x,
                                  ),
                                )
                              }
                            />
                            <button
                              onClick={() =>
                                setEnvRows(envRows.filter((_, j) => j !== i))
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <div className="tools end">
                          <button
                            onClick={() =>
                              setEnvRows([...envRows, { k: "", v: "" }])
                            }
                          >
                            Add variable
                          </button>
                          <button
                            className="primary"
                            disabled={loading}
                            onClick={() =>
                              void act(async () => {
                                const Variables: Record<string, string> = {};
                                for (const r of envRows)
                                  if (r.k.trim()) Variables[r.k.trim()] = r.v;
                                await api("lambda:updateConfig", {
                                  Key: activeName,
                                  Arg: JSON.stringify({
                                    Environment: { Variables },
                                  }),
                                });
                                setTick((n) => n + 1);
                              }, "Environment variables saved.")
                            }
                          >
                            Save variables
                          </button>
                        </div>
                      </section>
                    )}

                    {cfgSub === "Function URL" && (
                      <section className="box">
                        <h2>Function URL</h2>
                        {detail.url ? (
                          <>
                            <p>
                              <code>{detail.url.FunctionUrl}</code>{" "}
                              <button
                                className="link"
                                onClick={() => copy(detail.url!.FunctionUrl)}
                              >
                                Copy
                              </button>
                            </p>
                            <p>Auth type: {detail.url.AuthType}</p>
                            <button
                              disabled={loading}
                              onClick={() =>
                                void act(async () => {
                                  await api("lambda:deleteUrl", {
                                    Key: activeName,
                                  });
                                  setTick((n) => n + 1);
                                }, "Function URL deleted.")
                              }
                            >
                              Delete URL
                            </button>
                          </>
                        ) : (
                          <div className="s3TabStack">
                            <div className="formGrid2">
                              <label>
                                Auth type
                                <select
                                  value={urlAuth}
                                  onChange={(e) => setUrlAuth(e.target.value)}
                                >
                                  <option value="NONE">NONE</option>
                                  <option value="AWS_IAM">AWS_IAM</option>
                                </select>
                              </label>
                              <label>
                                CORS AllowOrigins (comma-separated)
                                <input
                                  value={urlCors}
                                  onChange={(e) => setUrlCors(e.target.value)}
                                />
                              </label>
                            </div>
                            <div className="tools end">
                              <button
                                className="primary"
                                disabled={loading}
                                onClick={() =>
                                  void act(async () => {
                                    await api("lambda:createUrl", {
                                      Key: activeName,
                                      Arg: JSON.stringify({
                                        AuthType: urlAuth,
                                        Cors: {
                                          AllowOrigins: urlCors
                                            .split(",")
                                            .map((s) => s.trim())
                                            .filter(Boolean),
                                          AllowMethods: ["GET", "POST"],
                                        },
                                      }),
                                    });
                                    setTick((n) => n + 1);
                                  }, "Function URL created.")
                                }
                              >
                                Create Function URL
                              </button>
                            </div>
                          </div>
                        )}
                      </section>
                    )}

                    {cfgSub === "Concurrency" && (
                      <section className="box">
                        <h2>Concurrency</h2>
                        <p>
                          Reserved:{" "}
                          <b>
                            {detail.concurrency != null
                              ? detail.concurrency
                              : "Unreserved"}
                          </b>
                        </p>
                        <div className="tools">
                          <input
                            type="number"
                            min={0}
                            value={concVal}
                            onChange={(e) =>
                              setConcVal(Number(e.target.value) || 0)
                            }
                          />
                          <button
                            className="primary"
                            disabled={loading}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:putConcurrency", {
                                  Key: activeName,
                                  Arg: JSON.stringify({ reserved: concVal }),
                                });
                                setTick((n) => n + 1);
                              }, "Reserved concurrency updated.")
                            }
                          >
                            Save
                          </button>
                          <button
                            disabled={loading || detail.concurrency == null}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:deleteConcurrency", {
                                  Key: activeName,
                                });
                                setTick((n) => n + 1);
                              }, "Reserved concurrency removed.")
                            }
                          >
                            Clear
                          </button>
                        </div>
                      </section>
                    )}

                    {cfgSub === "Permissions" && (
                      <section className="box">
                        <h2>Resource-based policy</h2>
                        <pre className="codeEditor">
                          {detail.policy ||
                            "No resource-based policy attached."}
                        </pre>
                        <h3>Add permission statement</h3>
                        <div className="formGrid3">
                          <label>
                            Statement ID
                            <input
                              placeholder="allow-s3"
                              value={permSid}
                              onChange={(e) => setPermSid(e.target.value)}
                            />
                          </label>
                          <label>
                            Principal
                            <input
                              value={permPrincipal}
                              onChange={(e) => setPermPrincipal(e.target.value)}
                            />
                          </label>
                          <label>
                            Action
                            <input
                              value={permAction}
                              onChange={(e) => setPermAction(e.target.value)}
                            />
                          </label>
                        </div>
                        <div className="tools end">
                          <button
                            disabled={loading || !permSid.trim()}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:removePermission", {
                                  Key: activeName,
                                  Arg: permSid.trim(),
                                });
                                setTick((n) => n + 1);
                              }, `Removed statement "${permSid.trim()}".`)
                            }
                          >
                            Remove by ID
                          </button>
                          <button
                            className="primary"
                            disabled={loading || !permSid.trim()}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:addPermission", {
                                  Key: activeName,
                                  Arg: JSON.stringify({
                                    StatementId: permSid.trim(),
                                    Principal: permPrincipal.trim(),
                                    Action: permAction.trim(),
                                  }),
                                });
                                setTick((n) => n + 1);
                              }, `Added statement "${permSid.trim()}".`)
                            }
                          >
                            Add permission
                          </button>
                        </div>
                      </section>
                    )}

                    {cfgSub === "Tags" && (
                      <section className="box">
                        <h2>Tags</h2>
                        {Object.entries(detail.tags).map(([k, v]) => (
                          <div className="row" key={k}>
                            <span>
                              <b>{k}</b> = {v}
                            </span>
                            <button
                              disabled={loading}
                              onClick={() =>
                                void act(async () => {
                                  await api("lambda:untag", {
                                    Key: detail.config.FunctionArn,
                                    Arg: k,
                                  });
                                  setTick((n) => n + 1);
                                }, `Removed tag "${k}".`)
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                        <div className="tools">
                          <input
                            placeholder="Tag key"
                            value={tagKey}
                            onChange={(e) => setTagKey(e.target.value)}
                          />
                          <input
                            placeholder="Tag value"
                            value={tagVal}
                            onChange={(e) => setTagVal(e.target.value)}
                          />
                          <button
                            className="primary"
                            disabled={loading || !tagKey.trim()}
                            onClick={() =>
                              void act(async () => {
                                await api("lambda:tag", {
                                  Key: detail.config.FunctionArn,
                                  Arg: JSON.stringify({
                                    [tagKey.trim()]: tagVal,
                                  }),
                                });
                                setTagKey("");
                                setTagVal("");
                                setTick((n) => n + 1);
                              }, "Tag saved.")
                            }
                          >
                            Add tag
                          </button>
                        </div>
                      </section>
                    )}
                  </div>
                </div>
              )}

              {tab === "Aliases" && (
                <section className="box">
                  <h2>Aliases ({detail.aliases.length})</h2>
                  {detail.aliases.map((al) => (
                    <div className="row" key={al.Name}>
                      <span>
                        <b>{al.Name}</b> → v{al.FunctionVersion}
                      </span>
                      <button
                        disabled={loading}
                        onClick={() =>
                          void act(async () => {
                            await api("lambda:deleteAlias", {
                              Key: activeName,
                              Arg: al.Name,
                            });
                            setTick((n) => n + 1);
                          }, `Deleted alias "${al.Name}".`)
                        }
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                  <div className="tools">
                    <input
                      placeholder="Alias name (e.g. prod)"
                      value={aliasName}
                      onChange={(e) => setAliasName(e.target.value)}
                    />
                    <input
                      placeholder="Version (e.g. 1)"
                      value={aliasVer}
                      onChange={(e) => setAliasVer(e.target.value)}
                    />
                    <button
                      className="primary"
                      disabled={loading || !aliasName.trim()}
                      onClick={() =>
                        void act(async () => {
                          await api("lambda:createAlias", {
                            Key: activeName,
                            Arg: JSON.stringify({
                              name: aliasName.trim(),
                              version: aliasVer.trim() || "$LATEST",
                            }),
                          });
                          setAliasName("");
                          setTick((n) => n + 1);
                        }, "Alias created.")
                      }
                    >
                      Create alias
                    </button>
                  </div>
                </section>
              )}

              {tab === "Versions" && (
                <section className="box">
                  <h2>Versions ({detail.versions.length})</h2>
                  {detail.versions.map((v) => (
                    <p key={v.FunctionArn}>
                      <b>{v.Version}</b> · {v.Description || "(no description)"}
                    </p>
                  ))}
                  <div className="tools">
                    <input
                      placeholder="Version description"
                      value={verDesc}
                      onChange={(e) => setVerDesc(e.target.value)}
                    />
                    <button
                      className="primary"
                      disabled={loading}
                      onClick={() =>
                        void act(async () => {
                          await api("lambda:publishVersion", {
                            Key: activeName,
                            Arg: verDesc,
                          });
                          setVerDesc("");
                          setTick((n) => n + 1);
                        }, "Published new version.")
                      }
                    >
                      Publish version
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}

          {view === "layers" && (
            <section className="box">
              <h1>Layers ({layers.length})</h1>
              {!layers.length ? (
                <p className="muted">No layers published in {region}.</p>
              ) : (
                <pre>{JSON.stringify(layers, null, 2)}</pre>
              )}
            </section>
          )}

          {view === "esms" && (
            <section className="box">
              <h1>Event source mappings ({esms.length})</h1>
              {!esms.length ? (
                <p className="muted">
                  No event source mappings configured in {region}.
                </p>
              ) : (
                <pre>{JSON.stringify(esms, null, 2)}</pre>
              )}
            </section>
          )}
        </main>
      </div>

      {delName && (
        <Modal title="Delete function" close={() => setDelName("")}>
          <p>
            Type <b>{delName}</b> to permanently delete this Lambda function.
          </p>
          <input
            autoFocus
            value={delConfirm}
            onChange={(e) => setDelConfirm(e.target.value)}
          />
          <div className="tools end">
            <button onClick={() => setDelName("")}>Cancel</button>
            <button
              className="primary"
              disabled={delConfirm !== delName || loading}
              onClick={() =>
                void act(async () => {
                  await api("lambda:delete", {
                    Key: delName,
                    Confirm: delConfirm,
                  });
                  setDelName("");
                  setTick((n) => n + 1);
                }, `Deleted "${delName}".`)
              }
            >
              Delete
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
