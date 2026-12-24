import "./onboarding-art.css";

// The illustrations share a 560 × 315 coordinate system at half resolution.
function Signal({ d, delay = 0 }: { d: string; delay?: number }) {
  return (
    <path
      className="obSignal"
      d={d}
      pathLength="100"
      style={{ animationDelay: delay + "s" }}
    />
  );
}

function Engine() {
  return (
    <>
      <Signal d="M82 254L126 279Q131 282 141 280L204 267Q213 264 212 253V211Q213 161 248 174" />
      <Signal d="M481 247L457 254L487 261L409 286Q398 289 379 278Q372 277 373 268" />
      <g className="obIgnition">
        <ellipse
          cx="319"
          cy="178"
          rx="67"
          ry="25"
          fill="url(#obLight)"
          stroke="none"
        />
        <path d="M286 173L310 169L352 176L334 186L300 183Z" opacity=".7" />
      </g>
      <g className="obLights">
        <path
          d="M265 201Q290 202 320 211L326 220L293 217Q275 216 265 201M409 190L418 199L405 209Z"
          fill="#efffff"
        />
        {[294, 411].map((x) => (
          <g key={x} transform={`translate(${x} ${x === 294 ? 210 : 201})`}>
            <ellipse rx="62" ry="29" fill="url(#obLight)" stroke="none" />
            <ellipse rx="94" ry="1.4" fill="url(#obLight)" stroke="none" />
          </g>
        ))}
      </g>
    </>
  );
}

function Desktops() {
  return (
    <>
      {[
        "M70 177L189 190V280L70 263Z",
        "M206 189H354V281H206Z",
        "M371 190L490 177V263L371 280Z",
      ].map((d, i) => (
        <g key={d}>
          <path
            className="obBoot"
            d={d}
            fill="#0a1523"
            style={{ animationDelay: i * 0.23 + "s" }}
          />
          <path
            className="obEdge"
            d={d}
            pathLength="100"
            style={{ animationDelay: i * 0.23 + "s" }}
          />
        </g>
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${225 + i * 10})`}>
          <Signal d="M176 0H228" delay={i * 0.24} />
          <Signal d="M332 0H383" delay={i * 0.24 + 0.55} />
        </g>
      ))}
      <path className="obCursor" d="M139 232h6" strokeWidth="2" />
    </>
  );
}

function Agents() {
  return (
    <>
      <Signal d="M310 105C254 17 406 94 387 139Q384 153 310 105" />
      <Signal d="M374 106C451 30 267 94 282 140Q292 158 374 106" delay={0.65} />
      <Signal
        d="M318 53L335 51M361 49L378 45M405 66V85M428 74V87M430 121V141H422"
        delay={0.24}
      />
      {[
        [310, 105],
        [383, 66],
        [374, 106],
        [322, 137],
        [343, 104],
      ].map(([cx, cy], i) => (
        <circle
          key={cx}
          className="obNodeGlow"
          cx={cx}
          cy={cy}
          r="16"
          fill="url(#obLight)"
          stroke="none"
          style={{ animationDelay: i * 0.38 + "s" }}
        />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          className="obTyping"
          d={`M266 ${51 + i * 6}l${[24, 39, 17, 31, 21][i]} -2`}
          pathLength="1"
          style={{ animationDelay: i * 0.35 + "s" }}
        />
      ))}
      <Signal d="M210 137L199 118L187 116" delay={1.3} />
    </>
  );
}

function Engineer() {
  return (
    <>
      <Signal d="M310.5 165.5V116L270.5 95.5L310.5 75L350.5 95.5V144.5L310.5 165.5" />
      <Signal
        d="M310.5 75V116L350.5 95.5L324 143L287 124L270.5 144.5V95.5"
        delay={0.85}
      />
      {[
        [310.5, 75],
        [350.5, 95.5],
        [310.5, 116],
        [270.5, 144.5],
        [310.5, 165.5],
      ].map(([x, y], i) => (
        <circle
          key={y}
          className="obNodeGlow"
          cx={x}
          cy={y}
          r="10"
          stroke="none"
          fill="url(#obLight)"
          style={{ animationDelay: i * 0.43 + "s" }}
        />
      ))}
      <g className="obEngineerBlink" stroke="#dce7f1" strokeWidth="7">
        <path d="M394 88h8M419 87h9" />
        <path
          d="M393 87q5 4 11 0M418 86q6 4 12 0"
          stroke="#101824"
          strokeWidth="1.25"
        />
      </g>
    </>
  );
}

const scenes = {
  intro: Engineer,
  engine: Engine,
  platforms: Desktops,
  ai: Agents,
};

export function OnboardingArt({
  scene,
  src,
  alt,
}: {
  scene: keyof typeof scenes;
  src: string;
  alt: string;
}) {
  const Action = scenes[scene];
  return (
    <figure className="obMedia" data-scene={scene}>
      <div className="obCamera">
        <img
          src={src}
          alt={alt}
          decoding="async"
          fetchPriority={scene === "intro" ? "high" : "auto"}
        />
        <svg
          className="obIllustration"
          viewBox="0 0 560 315"
          aria-hidden="true"
          fill="none"
          stroke="#83faff"
          strokeLinecap="round"
        >
          <defs>
            <radialGradient id="obLight">
              <stop stopColor="#ebffff" />
              <stop offset=".3" stopColor="#4eecff" stopOpacity=".58" />
              <stop offset="1" stopColor="#00cdff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <Action />
        </svg>
      </div>
      <span className="obMediaFrame" aria-hidden="true" />
    </figure>
  );
}
