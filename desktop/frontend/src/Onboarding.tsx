import { useEffect, useState, type ReactNode } from "react";
import { CreatorOrbit } from "./CreatorOrbit";

export const ONBOARD_STORAGE_KEY = "vertex.onboarding.v1";

type Slide = {
  id: string;
  title: string;
  accent: string;
  singleLineTitle?: boolean;
  lead: string;
  image: string;
  imageAlt: string;
  visual?: ReactNode;
  details: ReactNode;
};

function GitHubIcon() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12 .5a12 12 0 0 0-3.79 23.39c.6.11.82-.26.82-.58v-2.04c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.28-1.55 3.29-1.23 3.29-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.47-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45Z" />
    </svg>
  );
}

function PlatformIcon({ kind }: { kind: "linux" | "mac" | "win" }) {
  if (kind === "linux") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 17l6-6-6-6" />
        <path d="M12 19h8" />
      </svg>
    );
  }
  if (kind === "mac") {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M2 20h20" />
      </svg>
    );
  }
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="8" height="8" rx="1" />
      <rect x="13" y="3" width="8" height="8" rx="1" />
      <rect x="3" y="13" width="8" height="8" rx="1" />
      <rect x="13" y="13" width="8" height="8" rx="1" />
    </svg>
  );
}

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [leaving, setLeaving] = useState(false);

  const slides: Slide[] = [
    {
      id: "intro",
      title: "Vertex",
      accent: "onCloud",
      lead: "A high-fidelity desktop cloud console for practicing real AWS infrastructure on your own computer — fast, isolated, and completely free of cloud bills.",
      image: "./onboard-1-intro.jpg",
      imageAlt:
        "Minimalist Wojak-style engineer at a desk with a glowing cyan wireframe cloud cube",
      details: (
        <>
          <ul className="obPoints">
            <li>
              <strong>Console-grade workflows</strong> — Manage S3 buckets,
              policies, EC2 instances, EBS volumes, VPCs, Security Groups,
              Lambda, and ECS from one interface.
            </li>
            <li>
              <strong>Direct local shells</strong> — Connect straight into
              isolated EC2 Linux containers and execute Lambda functions locally
              with realistic limits.
            </li>
            <li>
              <strong>Strict loopback safety</strong> — Bound to{" "}
              <code>127.0.0.1</code> with practice credentials and zero risk of
              accidental cloud spend.
            </li>
          </ul>
          <div className="obMetrics">
            <div>
              <strong>139</strong>
              <span>Floci AWS services</span>
            </div>
            <div>
              <strong>Local</strong>
              <span>Loopback isolation</span>
            </div>
            <div>
              <strong>$0</strong>
              <span>Cloud billing risk</span>
            </div>
          </div>
        </>
      ),
    },
    {
      id: "creator",
      title: "Built by",
      accent: "Yash P. Chokhat",
      lead: "Engineered at Vertex Lab to give developers, students, and cloud architects a calm, dependable local sandbox with production-inspired ergonomics.",
      image: "./onboard-2-builder.jpg",
      imageAlt:
        "Minimalist monochrome Wojak-style engineer framed by a half-circle of cloud and engineering logos",
      visual: <CreatorOrbit />,
      details: (
        <>
          <ul className="obPoints">
            <li>
              <strong>Security-first architecture</strong> — Host Docker sockets
              are never mounted into emulator containers; resource budgets
              protect host memory.
            </li>
            <li>
              <strong>Real API behavior</strong> — Every action invokes genuine
              AWS SigV4 endpoints and surfaces real responses without fabricated
              metrics.
            </li>
            <li>
              <strong>Thoughtful desktop polish</strong> — Minimal motion,
              keyboard accessibility, low idle usage, and clean single-theme
              visuals.
            </li>
          </ul>
          <div className="obActionsRow">
            <a
              className="obGithubBtn"
              href="https://github.com/yashchokhat/Vertex-onCloud"
              target="_blank"
              rel="noopener noreferrer"
            >
              <GitHubIcon />
              <span>GitHub</span>
            </a>
            <a
              className="obGithubBtn"
              href="https://www.linkedin.com/in/y%C4%81sh/"
              target="_blank"
              rel="noopener noreferrer"
            >
              <LinkedInIcon />
              <span>LinkedIn</span>
            </a>
            <span className="obMutedTag">Vertex Lab</span>
          </div>
        </>
      ),
    },
    {
      id: "engine",
      title: "Vertex Engine",
      accent: "× Floci CLI",
      singleLineTitle: true,
      lead: "Pop the hood to see what powers every request: Floci runs the cloud APIs inside Vertex Engine, paired cleanly with Docker and Golang side by side.",
      image: "./onboard-3-hood.jpg",
      imageAlt:
        "Car with hood open revealing Floci inside the engine bay, flanked by Docker and Go side by side",
      details: (
        <>
          <div className="obEngineGrid">
            <div className="obEngineCard">
              <small>Runtime layer</small>
              <strong>Docker</strong>
              <p>
                Hosts isolated local Linux containers, Lambda sandboxes, and
                emulator instances with strict CPU and RAM caps.
              </p>
            </div>
            <div className="obEngineCard core">
              <small>Under the hood</small>
              <strong>Floci CLI</strong>
              <p>
                Drives local AWS service APIs under Vertex Engine with fast
                startup and zero external cloud accounts.
              </p>
            </div>
            <div className="obEngineCard">
              <small>Native core</small>
              <strong>Golang</strong>
              <p>
                Orchestrates SigV4 requests, capacity admission, safe cleanup,
                and native terminal hand-offs with minimal memory.
              </p>
            </div>
          </div>
        </>
      ),
    },
    {
      id: "platforms",
      title: "One console,",
      accent: "every desktop",
      lead: "Built on a shared Go backend so the same local cloud workflows travel cleanly across Linux, macOS, and Windows workstations.",
      image: "./onboard-4-platform.jpg",
      imageAlt:
        "Minimalist Wojak-style engineer behind three connected wireframe displays for Linux, macOS, and Windows",
      details: (
        <div className="obPlatformGrid">
          <div className="obPlatformTile">
            <header>
              <PlatformIcon kind="linux" />
              <strong>Linux</strong>
            </header>
            <p>
              Shared Go core with native local Docker socket detection and
              standard CLI hand-off.
            </p>
          </div>
          <div className="obPlatformTile">
            <header>
              <PlatformIcon kind="mac" />
              <strong>macOS</strong>
            </header>
            <p>
              Native Cocoa WKWebView shell with Docker Desktop or Colima runtime
              support and Terminal connect.
            </p>
          </div>
          <div className="obPlatformTile">
            <header>
              <PlatformIcon kind="win" />
              <strong>Windows</strong>
            </header>
            <p>
              Cross-vetted Go backend with PowerShell AWS CLI command generation
              and Docker Desktop support.
            </p>
          </div>
        </div>
      ),
    },
    {
      id: "ai",
      title: "Upcoming",
      accent: "Agentic AI",
      lead: "The next chapter brings autonomous, safety-guarded cloud agents directly into your local sandbox — helping you design, inspect, and troubleshoot faster.",
      image: "./onboard-5-ai.jpg",
      imageAlt:
        "Minimalist Wojak-style engineer relaxing in a chair sipping a cold drink while cyan AI agents work on floating screens",
      details: (
        <>
          <ul className="obPoints">
            <li>
              <strong>Architecture &amp; topology review</strong> — Inspect
              VPCs, security group rules, IAM policies, and S3 permissions
              against best practices.
            </li>
            <li>
              <strong>Guided troubleshooting</strong> — Diagnose failing Lambda
              invocations, container exits, and misconfigured routes from real
              local logs.
            </li>
            <li>
              <strong>Human-in-the-loop safety</strong> — Every destructive
              action stays gated behind explicit confirmation inside your local
              environment.
            </li>
          </ul>
          <div className="obChips">
            <span>Local-safe agents</span>
            <span>Approval-gated actions</span>
            <span>Coming soon</span>
          </div>
        </>
      ),
    },
  ];

  const total = slides.length;
  const slide = slides[index];
  const isLast = index === total - 1;

  function finish() {
    if (leaving) return;
    setLeaving(true);
    try {
      localStorage.setItem(ONBOARD_STORAGE_KEY, "done");
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(onDone, reduced ? 0 : 260);
  }

  function goTo(next: number) {
    if (next < 0 || next >= total || next === index) return;
    setDir(next > index ? 1 : -1);
    setIndex(next);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goTo(index + 1);
      else if (e.key === "ArrowLeft") goTo(index - 1);
      else if (e.key === "Enter" && isLast) finish();
      else if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Preload only the single adjacent next slide for low memory usage.
  useEffect(() => {
    const next = slides[index + 1];
    if (!next) return;
    const img = new Image();
    img.decoding = "async";
    img.src = next.image;
  }, [index]);

  const pct = (index + 1) / total;

  return (
    <main
      className={"onboard" + (leaving ? " leaving" : "")}
      aria-label="Vertex onCloud introduction"
    >
      <div className="obAmbient" aria-hidden="true" />
      <div className="obProgress" aria-hidden="true">
        <span style={{ transform: `scaleX(${pct})` }} />
      </div>

      <section className="obShell">
        <header className="obTop">
          <div className="obBrand">
            <img src="./vertex.png" alt="" width="32" height="32" />
            <strong>
              Vertex <span>onCloud</span>
            </strong>
          </div>
          <button type="button" className="obSkip" onClick={finish}>
            Skip intro
          </button>
        </header>

        <article
          key={slide.id}
          className="obStage"
          data-dir={dir > 0 ? "next" : "prev"}
        >
          <div className="obCopy">
            <h1
              tabIndex={-1}
              className={slide.singleLineTitle ? "obTitleSingle" : undefined}
            >
              {slide.title} <span>{slide.accent}</span>
            </h1>
            <p className="obLead">{slide.lead}</p>
            <div className="obDetails">{slide.details}</div>
          </div>

          {slide.visual ? (
            <div className="obVisualWrap">{slide.visual}</div>
          ) : (
            <figure className="obMedia">
              <img
                src={slide.image}
                alt={slide.imageAlt}
                decoding="async"
                fetchPriority={index === 0 ? "high" : "auto"}
              />
              <span className="obMediaFrame" aria-hidden="true" />
            </figure>
          )}
        </article>

        <footer className="obFoot">
          <div className="obDots" role="tablist" aria-label="Onboarding slides">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${s.title} ${s.accent}`}
                className={i === index ? "active" : ""}
                onClick={() => goTo(i)}
              />
            ))}
          </div>

          <span className="obHint" aria-hidden="true">
            Use ← → arrow keys
          </span>

          <div className="obNav">
            <button
              type="button"
              className="obBtnGhost"
              disabled={index === 0}
              onClick={() => goTo(index - 1)}
            >
              ← Back
            </button>
            {isLast ? (
              <button type="button" className="obBtnPrimary" onClick={finish}>
                Get started →
              </button>
            ) : (
              <button
                type="button"
                className="obBtnPrimary"
                onClick={() => goTo(index + 1)}
              >
                Next →
              </button>
            )}
          </div>
        </footer>
      </section>
    </main>
  );
}
