type TechItem = {
  id: string;
  label: string;
  angle: number; // degrees along upper half-circle: 180 (left) -> 90 (top) -> 0 (right)
  ring: "inner" | "outer";
};

// 12 exact official logos arranged in a balanced concentric upper half-circle arch
const STACK_ITEMS: TechItem[] = [
  // Outer arch (7 logos from left to right)
  { id: "aws", label: "AWS", angle: 174, ring: "outer" },
  { id: "azure", label: "Azure", angle: 146, ring: "outer" },
  { id: "gcp", label: "Google Cloud", angle: 118, ring: "outer" },
  { id: "k8s", label: "Kubernetes", angle: 90, ring: "outer" },
  { id: "docker", label: "Docker", angle: 62, ring: "outer" },
  { id: "tf", label: "Terraform", angle: 34, ring: "outer" },
  { id: "gha", label: "GitHub Actions", angle: 6, ring: "outer" },
  // Inner arch (5 logos from left to right)
  { id: "go", label: "Golang", angle: 158, ring: "inner" },
  { id: "rust", label: "Rust", angle: 124, ring: "inner" },
  { id: "react", label: "React", angle: 90, ring: "inner" },
  { id: "flutter", label: "Flutter", angle: 56, ring: "inner" },
  { id: "linux", label: "Linux", angle: 22, ring: "inner" },
];

function ExactLogo({ id }: { id: string }) {
  switch (id) {
    case "aws":
      return (
        <svg viewBox="0 0 64 40" width="24" height="16" aria-hidden="true">
          <text
            x="4"
            y="24"
            fontFamily="Arial, sans-serif"
            fontWeight="800"
            fontSize="26"
            letterSpacing="-1.2"
            fill="currentColor"
          >
            aws
          </text>
          <path
            fill="#44eafa"
            d="M4 28.5Q31 39 58 29Q34 44 4 30.5Z M51.5 27Q58.5 25 62 27Q62 31.5 57.5 35.5L59 28.5Z"
          />
        </svg>
      );
    case "azure":
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="currentColor"
            d="M13.05 4.24 6.56 18.05 2 18l5.09-8.76 5.96-5Zm.65 1.38L10.3 13.7l4.23 5.01-8.2.05L22 19 13.7 5.62Z"
          />
        </svg>
      );
    case "gcp":
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12.19 2.38a9.34 9.34 0 0 0-8.6 5.67 5.66 5.66 0 0 0 .93 11.24h13.76a4.72 4.72 0 0 0 .97-9.34 7.06 7.06 0 0 0-7.06-7.57Zm0 2.83a4.23 4.23 0 0 1 4.21 3.79l.25 2.09 2.05.43a1.89 1.89 0 0 1-.42 3.73H4.52a2.83 2.83 0 0 1-.46-5.62l1.64-.27.64-1.54a6.51 6.51 0 0 1 5.85-2.61Z"
          />
          <circle cx="12" cy="12" r="2.2" fill="#44eafa" />
        </svg>
      );
    case "gha":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 2.2a7.8 7.8 0 0 1 7.8 7.8 7.8 7.8 0 0 1-7.8 7.8A7.8 7.8 0 0 1 4.2 12 7.8 7.8 0 0 1 12 4.2Z"
          />
          <path
            fill="#44eafa"
            d="M10.2 8.2a.8.8 0 0 0-1.2.7v6.2a.8.8 0 0 0 1.2.7l5.3-3.1a.8.8 0 0 0 0-1.4Z"
          />
        </svg>
      );
    case "k8s":
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2 4.2 5.7 2.2 14.2 7.6 21h8.8l5.4-6.8-2-8.5L12 2Zm0 3.2a6.8 6.8 0 1 1-6.8 6.8A6.8 6.8 0 0 1 12 5.2Z"
          />
          <circle cx="12" cy="12" r="2.2" fill="#44eafa" />
          <path
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            d="M12 4.2v4.6M18 7.1l-3.6 2.9M19.5 13.7l-4.5-1M15.4 18.8l-2-4.1M8.6 18.8l2-4.1M4.5 13.7l4.5-1M6 7.1l3.6 2.9"
          />
        </svg>
      );
    case "docker":
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            fill="currentColor"
            d="M13.5 5h2.2v2.2h-2.2V5Zm-2.7 0H13v2.2h-2.2V5Zm0 2.7H13v2.2h-2.2V7.7Zm-2.7 0h2.2v2.2H8.1V7.7Zm-2.7 0h2.2v2.2H5.4V7.7Zm8.1 0h2.2v2.2h-2.2V7.7ZM10.8 10.4H13v2.2h-2.2v-2.2Zm-2.7 0h2.2v2.2H8.1v-2.2Zm-2.7 0h2.2v2.2H5.4v-2.2Zm-2.7 0h2.2v2.2H2.7v-2.2Zm10.8 0h2.2v2.2h-2.2v-2.2Z"
          />
          <path
            fill="#44eafa"
            d="M22.4 11.4a3.6 3.6 0 0 0-2.6-.9c-.4-.8-1.1-1.5-2.1-1.9l-.5-.2-.2.5a3.5 3.5 0 0 0 .3 2.9c-.4.2-1.1.4-2 .4H1.4c-.1 1.4.1 2.8.7 4 1.2 2.4 3.4 3.6 6.8 3.6 5.6 0 9.8-2.6 11.7-7.2 1.2.1 2.4-.1 3-1.2l.2-.4-.4-.2a2.5 2.5 0 0 0-1 .4Z"
          />
        </svg>
      );
    case "tf":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path fill="currentColor" d="M2 2l6 3.5v7L2 9V2Z" />
          <path fill="currentColor" d="M9 6l6 3.5v7L9 13V6Z" />
          <path fill="#44eafa" d="M16 9.5 22 6v7l-6 3.5v-7Z" />
          <path fill="currentColor" d="M9 14l6 3.5V22l-6-3.5V14Z" />
        </svg>
      );
    case "go":
      return (
        <svg viewBox="0 0 60 28" width="24" height="14" aria-hidden="true">
          <path
            fill="#44eafa"
            d="M2 10h11a1.4 1.4 0 0 1 0 2.8H2Zm-1 5h8a1.4 1.4 0 0 1 0 2.8H1Z"
          />
          <text
            x="17"
            y="22"
            fontFamily="Arial, sans-serif"
            fontWeight="900"
            fontSize="24"
            letterSpacing="-1.4"
            fill="currentColor"
          >
            GO
          </text>
        </svg>
      );
    case "rust":
      return (
        <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 1.8l1.6 2 2.5-.5.8 2.4 2.5.6-.3 2.5 2 1.6-1.3 2.2 1.3 2.2-2 1.6.3 2.5-2.5.6-.8 2.4-2.5-.5L12 22.2l-1.6-2-2.5.5-.8-2.4-2.5-.6.3-2.5-2-1.6 1.3-2.2-1.3-2.2 2-1.6-.3-2.5 2.5-.6.8-2.4 2.5.5L12 1.8Zm0 3.7a6.5 6.5 0 1 0 6.5 6.5A6.5 6.5 0 0 0 12 5.5Z"
          />
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="900"
            fontSize="11.5"
            fill="#44eafa"
          >
            R
          </text>
        </svg>
      );
    case "react":
      return (
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <circle cx="12" cy="12" r="2.2" fill="#44eafa" />
          <g fill="none" stroke="currentColor" strokeWidth="1.5">
            <ellipse cx="12" cy="12" rx="9.5" ry="3.8" />
            <ellipse
              cx="12"
              cy="12"
              rx="9.5"
              ry="3.8"
              transform="rotate(60 12 12)"
            />
            <ellipse
              cx="12"
              cy="12"
              rx="9.5"
              ry="3.8"
              transform="rotate(120 12 12)"
            />
          </g>
        </svg>
      );
    case "flutter":
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path fill="currentColor" d="M14.3 2 4.2 12.1l3.1 3.1L20.5 2h-6.2Z" />
          <path
            fill="#44eafa"
            d="M14.3 11.3 8.9 16.7l5.4 5.3h6.2l-5.4-5.3 5.4-5.4h-6.2Z"
          />
        </svg>
      );
    default: // Linux Tux silhouette
      return (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2.2c-2.4 0-3.8 1.9-3.8 4.4 0 1.4.2 2.2-.6 3.5-1.4 2.1-2.6 4.4-2.4 6.8.1 1 .8 1.7 1.7 2 .3.1.3.4 0 .6-.7.4-.9 1.1-.4 1.6.6.6 2 .5 3.1-.1.5-.3 1-.3 1.4-.3h2c.4 0 .9 0 1.4.3 1.1.6 2.5.7 3.1.1.5-.5.3-1.2-.4-1.6-.3-.2-.3-.5 0-.6.9-.3 1.6-1 1.7-2 .2-2.4-1-4.7-2.4-6.8-.8-1.3-.6-2.1-.6-3.5 0-2.5-1.4-4.4-3.8-4.4Z"
          />
          <ellipse cx="12" cy="14.2" rx="3.4" ry="4.1" fill="#07101b" />
          <circle cx="10.7" cy="6.4" r=".7" fill="#07101b" />
          <circle cx="13.3" cy="6.4" r=".7" fill="#07101b" />
          <path fill="#44eafa" d="M10.4 7.8h3.2L12 9.4Z" />
        </svg>
      );
  }
}

export function CreatorOrbit() {
  return (
    <div
      className="obArchStage"
      aria-label="Wojak engineer framed by a half-circle of AWS, Azure, GCP, GitHub Actions, Kubernetes, Docker, Terraform, Golang, Rust, React, Flutter, and Linux logos"
    >
      <div className="obArchGlow" aria-hidden="true" />
      <svg
        className="obArchLines"
        viewBox="0 0 520 330"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M 46 270 A 214 214 0 0 1 474 270"
          stroke="rgba(68, 234, 250, 0.24)"
          strokeWidth="1.2"
          strokeDasharray="5 6"
        />
        <path
          d="M 102 270 A 158 158 0 0 1 418 270"
          stroke="rgba(136, 167, 191, 0.22)"
          strokeWidth="1.1"
          strokeDasharray="4 6"
        />
        <path
          className="obArchPulse"
          d="M 46 270 A 214 214 0 0 1 474 270"
          stroke="#44eafa"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      {STACK_ITEMS.map((item, i) => {
        const rad = (item.angle * Math.PI) / 180;
        const radius = item.ring === "outer" ? 214 : 158;
        const x = 260 + Math.cos(rad) * radius;
        const y = 270 - Math.sin(rad) * radius;
        return (
          <div
            key={item.id}
            className={"obArchNode " + item.ring}
            style={{
              left: `${(x / 520) * 100}%`,
              top: `${(y / 330) * 100}%`,
              animationDelay: `${0.55 + i * 0.055}s, ${0.12 + i * 0.055}s`,
            }}
            title={item.label}
            aria-label={item.label}
          >
            <ExactLogo id={item.id} />
          </div>
        );
      })}

      <div className="obArchCore">
        <img
          src="./onboard-2-builder.jpg"
          alt="Minimalist monochrome Wojak-style engineer portrait"
          decoding="async"
        />
        <span className="obCoreRing" aria-hidden="true" />
      </div>
    </div>
  );
}
