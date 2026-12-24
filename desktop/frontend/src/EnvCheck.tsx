import { useEffect, useState } from "react";
import type { Send } from "./launch";

export type EnvItem = {
  id: string;
  name: string;
  required: boolean;
  ok: boolean;
  status: string;
  detail: string;
  url?: string;
  label?: string;
  command?: string;
};

export type EnvReport = {
  os: string;
  arch: string;
  osLabel: string;
  cpus: number;
  allReady: boolean;
  items: EnvItem[];
};

export function EnvCheck({
  send,
  onReady,
  silentIfReady,
}: {
  send: Send;
  onReady: () => void;
  silentIfReady?: boolean;
}) {
  const [report, setReport] = useState<EnvReport>();
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");

  async function runCheck() {
    setChecking(true);
    setError("");
    try {
      const res = (await send({
        Provider: "aws",
        Method: "env:check",
      })) as EnvReport;
      setReport(res);
      if (silentIfReady && res.allReady) {
        onReady();
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void runCheck();
  }, []);

  function copyCmd(id: string, cmd: string) {
    void navigator.clipboard?.writeText(cmd);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? "" : cur)), 1600);
  }

  // While probing silently right after onboarding, render a clean minimal loader.
  if (checking && !report) {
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
          <span>Checking local environment…</span>
        </div>
      </main>
    );
  }

  if (report?.allReady && silentIfReady) {
    return null;
  }

  return (
    <main className="envPage" aria-label="Environment setup check">
      <div className="obAmbient" aria-hidden="true" />
      <section className="envShell">
        <header className="envTop">
          <div className="obBrand">
            <img src="./vertex-app.png" alt="" width="34" height="34" />
            <strong>
              Vertex <span>onCloud</span>
            </strong>
          </div>
          {report && (
            <span className="envOsPill">
              {report.osLabel} · {report.arch} · {report.cpus} CPUs
            </span>
          )}
        </header>

        <div className="envHead">
          <h1>
            Finish setting up your <span>local cloud</span>
          </h1>
          <p>
            One or more required tools are not ready on this computer yet. Use
            the direct download buttons below for {report?.osLabel || "your OS"}
            , then click <strong>Re-check</strong>. Once everything is green,
            this screen will not appear again.
          </p>
        </div>

        {error && (
          <div className="envAlert" role="alert">
            {error}
          </div>
        )}

        <div className="envList">
          {(report?.items || []).map((it) => (
            <article
              key={it.id}
              className={
                "envItem " + (it.ok ? "ok" : it.required ? "missing" : "opt")
              }
            >
              <div className="envItemTop">
                <div className="envTitleWrap">
                  <span
                    className={"envDot " + (it.ok ? "ok" : "warn")}
                    aria-hidden="true"
                  />
                  <strong>{it.name}</strong>
                  <span className="envTag">
                    {it.required ? "Required" : "Optional"}
                  </span>
                </div>
                <span className={"envStatus " + (it.ok ? "ok" : "warn")}>
                  {it.status}
                </span>
              </div>

              <p className="envDetail">{it.detail}</p>

              {!it.ok && (
                <div className="envActions">
                  {it.url && (
                    <a
                      className="obBtnPrimary envDlBtn"
                      href={it.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {it.label || "Download"} ↗
                    </a>
                  )}
                  {it.command && (
                    <div className="envCmdBox">
                      <code>{it.command}</code>
                      <button
                        type="button"
                        className="obBtnGhost envCopyBtn"
                        onClick={() => copyCmd(it.id, it.command!)}
                      >
                        {copiedId === it.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>

        <footer className="envFoot">
          <button
            type="button"
            className="obBtnGhost"
            disabled={checking}
            onClick={onReady}
          >
            Continue to providers
          </button>
          <button
            type="button"
            className="obBtnPrimary"
            disabled={checking}
            onClick={() => void runCheck()}
          >
            {checking ? (
              <span className="envBtnLoad">
                <span className="vtxSpinner" aria-hidden="true" /> Checking…
              </span>
            ) : (
              "Re-check environment"
            )}
          </button>
        </footer>
      </section>
    </main>
  );
}
