import { useEffect, useState, useRef, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { gate, fadeDuration } from "./gate";
import { Onboarding, ONBOARD_STORAGE_KEY } from "./Onboarding";
import { EnvCheck } from "./EnvCheck";
import "./setup.css";

declare global {
  interface Window {
    firstPaint: Promise<number>;
    entryTimer: number;
    failStartup: (m: string) => void;
  }
}
export type Status = {
  Device: {
    os: string;
    arch: string;
    cpus: number;
    disk?: number;
    available?: number;
    osVersion?: string;
  };
  Docker: string;
  Floci: string;
  Storage: string;
  Link: string;
  Plan: string;
  PlanID: string;
  Action: string;
  Step: string;
  Problem: string;
  Profile: string;
  Busy: boolean;
  Checking: boolean;
  CanColima: boolean;
  External: boolean;
  CanConnect: boolean;
  Started: number;
  Log: string[] | null;
  Connection: {
    Version: string;
    Endpoint: string;
    Checked: string;
    CLI: string;
    Ready: boolean;
    Services: number;
    Catalog: Record<string, string>;
    Defaults: Record<string, string>;
    Degraded: boolean;
  };
};
export type Cloud = "aws" | "az" | "gcp" | "oci";
export type Send = (q: {
  Provider: Cloud;
  Method: string;
  Session?: string;
  [k: string]: unknown;
}) => Promise<unknown>;
export type Call = <T>(
  method: string,
  fields?: Record<string, unknown>,
) => Promise<T>;
type Primary = ComponentType<{ run: () => void; children: string }>;
const size = (n?: number) =>
  n ? (n / 2 ** 30).toFixed(1) + " GiB" : "Unknown";
const paths = [
  "M4 4h16v6H4zM4 14h16v6H4zM7 7h1m-1 10h1",
  "M7 18a5 5 0 0 1-1-10 6 6 0 0 1 11 2 4 4 0 1 1 0 8z",
  "M4 6c0-5 16-5 16 0s-16 5-16 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0",
  "M10 14l4-4m-6 1-2 2a4 4 0 0 0 6 6l2-2m2-4 2-2a4 4 0 0 0-6-6l-2 2",
];
import { Console } from "./Console";
import "./console.css";
export const names: Record<Cloud, string> = {
  aws: "Amazon Web Services (AWS)",
  az: "Microsoft Azure",
  gcp: "Google Cloud (GCP)",
  oci: "Oracle Cloud Infrastructure (OCI)",
};
const descriptions: Record<Cloud, string> = {
  aws: "AWS Management Console",
  az: "Azure portal · Frozen",
  gcp: "Google Cloud console · Frozen",
  oci: "OCI Console · Frozen",
};
const activeClouds = new Set<Cloud>(["aws"]);
const clouds: Cloud[] = ["aws", "az", "gcp", "oci"];

function Mark({ id, active }: { id: Cloud; active: boolean }) {
  const accent = active ? "#44eafa" : "currentColor";
  if (id === "aws")
    return (
      <svg viewBox="0 0 82 52" aria-hidden="true">
        <text
          x="7"
          y="33"
          fontFamily="Arial"
          fontSize="43"
          letterSpacing="-2"
          fill="#edf7ff"
        >
          aws
        </text>
        <path
          fill={accent}
          d="M3 35Q36 51 73 37Q42 61 3 37Z M64 34Q74 31 79 34Q79 40 73 46L75 36Z"
        />
      </svg>
    );
  if (id === "az")
    return (
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <path fill="currentColor" opacity="0.55" d="M31 6H60L32 89H2Z" />
        <path fill="currentColor" opacity="0.35" d="M32 55H73L87 89H69Z" />
        <path
          fill="currentColor"
          opacity="0.82"
          d="M31 6H65L94 89H65L40 13Q38 6 31 6"
        />
      </svg>
    );
  if (id === "oci")
    return (
      <svg viewBox="0 0 100 64" aria-hidden="true">
        <rect
          x="6"
          y="10"
          width="88"
          height="44"
          rx="22"
          fill="none"
          stroke="currentColor"
          opacity="0.72"
          strokeWidth="12"
        />
      </svg>
    );
  return (
    <svg viewBox="0 0 100 80" aria-hidden="true">
      <path
        fill="currentColor"
        opacity="0.75"
        d="M17 36A34 34 0 0 1 77 15L65 27Q47 7 31 32Z"
      />
      <path
        fill="currentColor"
        opacity="0.5"
        d="M68 8Q80 12 85 28A26 26 0 0 1 73 76H49V60H73A10 10 0 0 0 73 40H69Q67 24 56 20Z"
      />
      <path
        fill="currentColor"
        opacity="0.65"
        d="M49 76H27Q15 76 8 67L20 55Q23 60 28 60H49Z"
      />
      <path
        fill="currentColor"
        opacity="0.4"
        d="M8 67A26 26 0 1 1 54 49H38A10 10 0 1 0 20 55Z"
      />
    </svg>
  );
}

function LightningOverlay() {
  return (
    <span className="awsBolts" aria-hidden="true">
      <svg className="boltA" viewBox="0 0 36 52" fill="none">
        <path
          d="M22 2L6 28h11l-3 22 16-26H19l3-22z"
          fill="#44eafa"
          fillOpacity="0.16"
          stroke="#44eafa"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
      <span className="boltSweep" />
    </span>
  );
}

function FrostOverlay() {
  return (
    <span className="frostVeil" aria-hidden="true">
      <svg className="frostCrystal" viewBox="0 0 64 64" fill="none">
        <g
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.42"
        >
          <path d="M32 6v52M6 32h52M14 14l36 36M50 14L14 50" />
          <path d="M32 14l-5-5M32 14l5-5M32 50l-5 5M32 50l5 5M14 32l-5-5M14 32l-5 5M50 32l5-5M50 32l5 5" />
        </g>
      </svg>
    </span>
  );
}

function hasCompletedOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARD_STORAGE_KEY) === "done";
  } catch {
    return false;
  }
}

function Root({ send, Primary }: { send: Send; Primary: Primary }) {
  const [showOnboard, setShowOnboard] = useState(
    () => !hasCompletedOnboarding(),
  );
  const [checkingEnv, setCheckingEnv] = useState(false);
  const [id, choose] = useState<Cloud>(),
    [status, setStatus] = useState<Partial<Record<Cloud, string>>>({});
  const [error, fail] = useState(""),
    [session, setSession] = useState("");
  const seq = useRef(0),
    active = useRef(false);

  // Pause CSS animations automatically when the window/tab is hidden to cut CPU/GPU usage.
  useEffect(() => {
    const sync = () =>
      document.body.classList.toggle("vtx-hidden", document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  useEffect(() => {
    if (showOnboard || checkingEnv || id) return;
    const n = seq.current;
    document.querySelector<HTMLElement>(".choose h1")?.focus();
    for (const Provider of clouds) {
      if (!activeClouds.has(Provider)) continue;
      setStatus((x) => ({ ...x, [Provider]: "Checking" }));
      void send({ Method: "probe", Provider })
        .then((v) => {
          if (seq.current === n)
            setStatus((x) => ({ ...x, [Provider]: String(v) }));
        })
        .catch(() => {
          if (seq.current === n)
            setStatus((x) => ({ ...x, [Provider]: "Check on open" }));
        });
    }
  }, [id, showOnboard, checkingEnv]);

  async function select(Provider: Cloud) {
    if (!activeClouds.has(Provider) || active.current) return;
    active.current = true;
    const n = ++seq.current;
    fail("");
    choose(Provider);
    try {
      const key = String(await send({ Method: "select", Provider }));
      if (n === seq.current) setSession(key);
    } catch {
      if (n === seq.current) {
        fail("Could not reach the desktop. Retry the selected provider.");
        active.current = false;
      }
    }
  }
  function back() {
    seq.current++;
    if (id && session)
      void send({ Provider: id, Session: session, Method: "leave" }).catch(
        () => {},
      );
    active.current = false;
    choose(undefined);
    setSession("");
    setStatus({});
    fail("");
  }

  if (showOnboard) {
    return (
      <Onboarding
        onDone={() => {
          setShowOnboard(false);
          setCheckingEnv(true);
        }}
      />
    );
  }

  if (checkingEnv) {
    return (
      <EnvCheck
        send={send}
        silentIfReady
        onReady={() => setCheckingEnv(false)}
      />
    );
  }

  if (id && session) {
    const n = seq.current;
    const call: Call = async <T,>(Method: string, fields = {}) => {
      const result = await send({
        ...fields,
        Method,
        Provider: id,
        Session: session,
      });
      if (seq.current !== n) throw Error("Session ended");
      return result as T;
    };
    return (
      <Panel key={session} call={call} id={id} back={back} Primary={Primary} />
    );
  }
  if (id && error) {
    return (
      <main className="setup">
        <article>
          <h1>{names[id]}</h1>
          <p role="alert">{error}</p>
          <footer>
            <button onClick={() => select(id)}>Retry</button>
            <button onClick={back}>Back to providers</button>
          </footer>
        </article>
      </main>
    );
  }
  if (id) {
    return (
      <main className="directLaunch" aria-busy="true" aria-live="polite">
        <div className="directLaunchInner">
          <img
            src="./vertex-loading.gif"
            alt=""
            width="84"
            height="84"
            draggable={false}
          />
          <div className="directBar" aria-hidden="true" />
          <span>Opening {names[id]}…</span>
        </div>
      </main>
    );
  }
  return (
    <main className="choose">
      <section>
        <div className="identity01">
          <img src="./vertex-app.png" alt="" />
          Vertex <span>onCloud</span>
        </div>
        <h1 tabIndex={-1}>Choose a cloud provider</h1>
        <p>Practice locally on this computer.</p>
        <div className="providers">
          {clouds.map((cloud) => {
            const isActive = activeClouds.has(cloud);
            const label = isActive
              ? status[cloud] || "Check on open"
              : "Frozen";
            return (
              <button
                className={
                  cloud + (isActive ? " active energized" : " pending frozen")
                }
                key={cloud}
                aria-disabled={!isActive}
                title={
                  isActive
                    ? "Open " + names[cloud] + " Console"
                    : names[cloud] + " is frozen and coming soon."
                }
                onClick={() => (isActive ? void select(cloud) : undefined)}
              >
                {isActive ? <LightningOverlay /> : <FrostOverlay />}
                <Mark id={cloud} active={isActive} />
                <strong>{names[cloud]}</strong>
                <span>{descriptions[cloud]}</span>
                <footer>
                  <small data-state={label}>{label}</small>
                  {isActive ? (
                    <span aria-hidden="true">→</span>
                  ) : (
                    <span className="pendingTag" aria-hidden="true">
                      Ice
                    </span>
                  )}
                </footer>
              </button>
            );
          })}
        </div>
        <div className="chooseFoot">
          <button
            type="button"
            className="replayIntroBtn"
            onClick={() => setCheckingEnv(true)}
          >
            Check environment
          </button>
          <button
            type="button"
            className="replayIntroBtn"
            onClick={() => setShowOnboard(true)}
          >
            Replay intro
          </button>
        </div>
      </section>
    </main>
  );
}
function Panel({
  id,
  call,
  back,
  Primary,
}: {
  id: Cloud;
  call: Call;
  back: () => void;
  Primary: Primary;
}) {
  const [s, set] = useState<Status>(),
    [error, fail] = useState(""),
    [pref, prefs] = useState<unknown>(),
    [confirm, warn] = useState(false);
  const seq = useRef(0),
    auto = useRef(true);
  async function invoke(method: string, arg = "") {
    const n = ++seq.current;
    fail("");
    try {
      const next = await call<Status>(method, { Arg: arg });
      if (n !== seq.current) return;
      if (next.Action === "Start Floci" && next.PlanID && auto.current) {
        auto.current = false;
        void invoke("start", next.PlanID);
        return;
      }
      if (next.Connection.Ready) {
        const v = await call("preferences");
        if (n !== seq.current) return;
        prefs(v);
      }
      set(next);
    } catch (e) {
      if (n === seq.current) fail(String(e));
    }
  }
  useEffect(() => {
    void invoke("check");
    const close = async () => {
      await call("cancelTransfer");
      await call("cancel");
      const timer = setInterval(async () => {
        if (!(await call<Status>("status")).Busy) {
          clearInterval(timer);
          window.dispatchEvent(new Event("vertex-stopped"));
        }
      }, 500);
    };
    window.addEventListener("vertex-close", close);
    return () => window.removeEventListener("vertex-close", close);
  }, []);
  useEffect(() => {
    if (s && (s.Busy || s.Checking) && !error) {
      if (document.hidden) {
        const onVis = () => {
          if (!document.hidden) void invoke("status");
        };
        document.addEventListener("visibilitychange", onVis, { once: true });
        return () => document.removeEventListener("visibilitychange", onVis);
      }
      const timer = setTimeout(() => void invoke("status"), 600);
      return () => clearTimeout(timer);
    }
  }, [s, error]);
  const d = s?.Device;
  if (s?.Connection.Ready)
    return (
      <Console
        id={id}
        call={call}
        back={back}
        status={s}
        pref={pref}
        reconnect={() => {
          set(undefined);
          void invoke("check");
        }}
      />
    );
  const problem = error || s?.Problem;
  // Direct jump to console: do NOT show the "Set up your local cloud" popup while checking or auto-starting.
  // Only reveal the setup/recovery screen if there is an actual problem or manual user action required.
  const needsManualSetup =
    Boolean(problem) ||
    Boolean(s && !s.Busy && !s.Checking && !s.Connection.Ready);
  if (!needsManualSetup) {
    return (
      <main className="directLaunch" aria-busy="true" aria-live="polite">
        <div className="directLaunchInner">
          <img
            src="./vertex-loading.gif"
            alt=""
            width="84"
            height="84"
            draggable={false}
          />
          <div className="directBar" aria-hidden="true" />
          <span>{s?.Step || `Launching ${names[id]} Console…`}</span>
        </div>
      </main>
    );
  }
  const details = [
    d?.os,
    d?.arch,
    s?.Docker,
    s?.Floci,
    s?.Storage,
    s?.Link,
    ...(s?.Log || []),
    problem,
  ]
    .filter(Boolean)
    .join("\n");
  return (
    <main className="setup">
      <article>
        <header>
          <img width="40" height="40" src="./vertex-app.png" alt="" />
          <strong>
            Vertex <span>onCloud</span>
          </strong>
          <div>{names[id]}</div>
        </header>
        <h1>Local cloud attention needed</h1>
        <p>
          {d ? (
            <>
              {" "}
              {d.osVersion || d.os} · {d.arch} · {d.cpus} CPUs ·{" "}
              {size(d.available)} available RAM · {size(d.disk)} free disk
            </>
          ) : (
            "Checking " + names[id] + "…"
          )}
        </p>
        <section>
          {[
            ["Docker Engine", s?.Docker],
            ["Floci " + names[id], s?.Floci],
            ["Local storage", s?.Storage],
            ["Connection", s?.Link],
          ].map(([k, v], i) => (
            <div className="line" key={k}>
              <svg
                width="19"
                height="19"
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth="1.65"
              >
                <path d={paths[i]} />
              </svg>
              <b>{k}</b>
              <span>{v || "Checking…"}</span>
            </div>
          ))}
        </section>
        {s?.CanColima && !s.Busy && !s.CanConnect && (
          <label>
            Runtime
            <select
              value={s.Profile || "default"}
              onChange={(e) => invoke("check", e.target.value)}
            >
              <option value="default">Current context / Docker Desktop</option>
              <option value="colima">Colima · vertex</option>
            </select>
          </label>
        )}
        <p role="status">
          {s?.Busy || s?.Checking || problem ? s?.Step : s?.Plan}
        </p>
        {problem && <p role="alert">{problem}</p>}
        {s?.Busy && (
          <>
            <progress aria-label="Setup in progress" />
            {Math.floor((Date.now() - s.Started) / 1000)} s
          </>
        )}
        <footer>
          {problem ? (
            <Primary run={() => invoke("check", s?.Profile)}>Retry</Primary>
          ) : s?.PlanID ? (
            <Primary
              run={() => {
                auto.current = false;
                void invoke("start", s.PlanID);
              }}
            >
              {s.Action}
            </Primary>
          ) : s?.Busy ? (
            <button onClick={() => invoke("cancel")}>Cancel</button>
          ) : null}
          <button onClick={() => (s?.Busy ? warn(true) : back())}>
            Back to providers
          </button>
        </footer>
        {confirm && (
          <p>
            Stop setup at the next safe point?{" "}
            <button onClick={back}>Stop and leave</button>{" "}
            <button onClick={() => warn(false)}>Stay</button>
          </p>
        )}
        <details>
          <summary>View details</summary>
          <pre>{details}</pre>
          <button onClick={() => navigator.clipboard.writeText(details)}>
            Copy diagnostics
          </button>
        </details>
      </article>
    </main>
  );
}
export async function launch(send: Send, preview: boolean, Primary: Primary) {
  const el = (id: string) => document.getElementById(id)!;
  const splash = el("splash"),
    root = el("root");
  if (!splash || root.dataset.bound) return;
  root.dataset.bound = "true";
  const paint = await window.firstPaint;
  if (splash.classList.contains("failed")) return;
  clearTimeout(window.entryTimer);
  const show = () => {
    root.inert = false;
    splash.classList.add("done");
    root.querySelector("h1")?.focus();
    setTimeout(
      () => splash.remove(),
      fadeDuration(matchMedia("(prefers-reduced-motion: reduce)").matches),
    );
  };
  const timer = gate(
    paint,
    preview,
    show,
    (resume) => {
      splash.classList.add("stopped");
      el("status").textContent = "Console ready";
      const b = el("continue");
      b.hidden = false;
      b.onclick = resume;
      b.focus();
    },
    () => window.failStartup("Startup timed out. Please retry."),
  );
  try {
    flushSync(() =>
      createRoot(root).render(<Root send={send} Primary={Primary} />),
    );
    timer.ready();
  } catch {
    timer.cancel();
    window.failStartup("Could not load setup. Please retry.");
  }
}
