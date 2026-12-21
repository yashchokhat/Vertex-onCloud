import type { CSSProperties } from "react";

type IconSpec = {
  grad: [string, string];
  paths: string[];
  fills?: { d: string; opacity?: number }[];
  text?: { label: string; size?: number; y?: number };
};

// High-fidelity AWS Architecture Icon gradients & vector geometry.
const SPECS: Record<string, IconSpec> = {
  s3: {
    grad: ["#1B660F", "#6CAE3E"],
    paths: [
      "M5 7c0-1.6 3.1-2.8 7-2.8S19 5.4 19 7l-1.5 11.4c-.3 1.3-2.6 2.3-5.5 2.3s-5.2-1-5.5-2.3L5 7Z",
      "M5 7c0 1.6 3.1 2.8 7 2.8S19 8.6 19 7",
      "M19 10.6c1.5.4 2.2 1.7 1.6 3.1-.5 1.2-1.7 1.9-3 2",
      "M9.2 13.8a2.8 2.8 0 0 0 5.6 0",
    ],
  },
  ec2: {
    grad: ["#C8511B", "#FF9900"],
    paths: [
      "M7 7h10v10H7z",
      "M10 10h4v4h-4z",
      "M9 4v3M12 4v3M15 4v3M9 17v3M12 17v3M15 17v3M4 9h3M4 12h3M4 15h3M17 9h3M17 12h3M17 15h3",
    ],
  },
  lambda: {
    grad: ["#C8511B", "#FF9900"],
    paths: [],
    text: { label: "λ", size: 18, y: 18 },
  },
  ecs: {
    grad: ["#C8511B", "#FF9900"],
    paths: [
      "M12 3l8 4.6v8.8L12 21l-8-4.6V7.6L12 3z",
      "M12 12l8-4.4M12 12v9M12 12L4 7.6",
      "M9 6.2l6 3.5",
    ],
  },
  eks: {
    grad: ["#C8511B", "#FF9900"],
    paths: [
      "M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9L12 3z",
      "M12 8v8M8.5 10l7 4M15.5 10l-7 4",
    ],
  },
  ecr: {
    grad: ["#C8511B", "#FF9900"],
    paths: ["M4 6.5h16v4.5H4z", "M4 13h16v4.5H4z", "M7.5 8.75h4M7.5 15.25h4"],
  },
  dynamodb: {
    grad: ["#2E27AD", "#527FFF"],
    paths: [
      "M5 6.2c0-1.3 3.1-2.4 7-2.4s7 1.1 7 2.4-3.1 2.4-7 2.4-7-1.1-7-2.4z",
      "M5 6.2v11.6c0 1.3 3.1 2.4 7 2.4s7-1.1 7-2.4V6.2",
      "M5 12c0 1.3 3.1 2.4 7 2.4s7-1.1 7-2.4",
      "M13.2 8.8l-2.4 3.4h2.1l-.9 2.9 2.6-3.5h-2.1l.7-2.8z",
    ],
  },
  rds: {
    grad: ["#2E27AD", "#527FFF"],
    paths: [
      "M5.5 6.5c0-1.2 2.9-2.2 6.5-2.2s6.5 1 6.5 2.2-2.9 2.2-6.5 2.2-6.5-1-6.5-2.2z",
      "M5.5 6.5v11c0 1.2 2.9 2.2 6.5 2.2s6.5-1 6.5-2.2v-11",
      "M5.5 12c0 1.2 2.9 2.2 6.5 2.2s6.5-1 6.5-2.2",
    ],
  },
  iam: {
    grad: ["#BD0816", "#FF5252"],
    paths: [
      "M12 3l7.2 3v5.4c0 4.4-3.1 8-7.2 9.6-4.1-1.6-7.2-5.2-7.2-9.6V6L12 3z",
      "M9.2 12.2l1.9 1.9 3.8-4",
    ],
  },
  kms: {
    grad: ["#BD0816", "#FF5252"],
    paths: [
      "M8.5 11.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z",
      "M11.3 10.2L20 18.8M16 14.8l2.2-2.2",
    ],
  },
  secretsmanager: {
    grad: ["#BD0816", "#FF5252"],
    paths: [
      "M6.5 11h11v8.5h-11z",
      "M8.8 11V8a3.2 3.2 0 0 1 6.4 0v3",
      "M12 14.2v2.4",
    ],
  },
  vpc: {
    grad: ["#4D27AA", "#B072FF"],
    paths: [
      "M6.5 16.8a3.6 3.6 0 0 1-.5-7.1 5.1 5.1 0 0 1 9.7-1.5A4 4 0 0 1 17.2 16.8H6.5z",
      "M8.8 12.8h6.4M12 9.6v6.4",
    ],
  },
  route53: {
    grad: ["#4D27AA", "#B072FF"],
    paths: [
      "M12 3v18",
      "M4.5 7.5h10.5l2.2 2-2.2 2H4.5z",
      "M19.5 13.5H9l-2.2 2L9 17.5h10.5z",
    ],
  },
  cloudfront: {
    grad: ["#4D27AA", "#B072FF"],
    paths: [
      "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16z",
      "M4.2 12h15.6M12 4c2.6 2.5 2.6 13.5 0 16M12 4c-2.6 2.5-2.6 13.5 0 16",
    ],
  },
  apigateway: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 12h4l2-4.2 4 8.4 2-4.2h4", "M4.5 5.5v13M19.5 5.5v13"],
  },
  apigatewayv2: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 12h4l2-4.2 4 8.4 2-4.2h4", "M4.5 5.5v13M19.5 5.5v13"],
  },
  sqs: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: [
      "M4 6.8h11v4.2H4z",
      "M9 13h11v4.2H9z",
      "M17.2 8.9h2.6M4.2 15.1h2.6",
    ],
  },
  sns: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M5 12h4.8l6.2-5v10l-6.2-5H5z", "M18.6 9.3a3.8 3.8 0 0 1 0 5.4"],
  },
  events: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: [
      "M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4",
      "M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z",
    ],
  },
  states: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 5.5h6v4H4zM14 5.5h6v4h-6zM9 14.5h6v4H9z", "M10 7.5h4M12 9.5v5"],
  },
  logs: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M5 4.8h14v14.4H5z", "M8 8.8h8M8 12.2h8M8 15.6h5"],
  },
  monitoring: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 17l5-5 4 3.2 7-8.2", "M4 20h16"],
  },
  cloudwatch: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 17l5-5 4 3.2 7-8.2", "M4 20h16"],
  },
  cloudformation: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4 7l8-4 8 4-8 4-8-4z", "M4 12l8 4 8-4M4 17l8 4 8-4"],
  },
  ssm: {
    grad: ["#B0084D", "#FF4F8B"],
    paths: ["M4.5 5h15v14h-15z", "M8.5 9l2.8 3-2.8 3M13 15h3"],
  },
  kinesis: {
    grad: ["#4D27AA", "#B072FF"],
    paths: ["M4 8c4 0 5 8 16 8", "M4 16c4 0 5-8 16-8", "M4 12h16"],
  },
  bedrock: {
    grad: ["#016859", "#01A88D"],
    paths: [
      "M12 3l7.2 4.2v9.6L12 21l-7.2-4.2V7.2L12 3z",
      "M12 8v8M8.5 10l3.5 2 3.5-2",
    ],
  },
  sagemaker: {
    grad: ["#016859", "#01A88D"],
    paths: ["M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z", "M9 9l6 6M15 9l-6 6"],
  },
};

const CATEGORY_GRADS: Record<string, [string, string]> = {
  Storage: ["#1B660F", "#6CAE3E"],
  Compute: ["#C8511B", "#FF9900"],
  Databases: ["#2E27AD", "#527FFF"],
  Networking: ["#4D27AA", "#B072FF"],
  Security: ["#BD0816", "#FF5252"],
  "Application integration": ["#B0084D", "#FF4F8B"],
  Monitoring: ["#B0084D", "#FF4F8B"],
  Analytics: ["#4D27AA", "#B072FF"],
  "AI/ML": ["#016859", "#01A88D"],
};

export function ServiceIcon({
  id,
  category,
  size = 32,
}: {
  id: string;
  category?: string;
  size?: number;
}) {
  const key = id.toLowerCase();
  const spec = SPECS[key];
  const [c1, c2] = spec?.grad ||
    (category && CATEGORY_GRADS[category]) || ["#3B434C", "#68737E"];
  const style: CSSProperties = {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.22),
    background: `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`,
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    boxShadow:
      "0 1px 2px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.24)",
  };
  const svgSize = Math.round(size * 0.72);
  return (
    <span aria-hidden="true" style={style}>
      {spec?.text ? (
        <svg viewBox="0 0 24 24" width={svgSize} height={svgSize}>
          <text
            x="12"
            y={spec.text.y || 17}
            textAnchor="middle"
            fill="#fff"
            fontFamily="Georgia, 'Times New Roman', serif"
            fontWeight="700"
            fontSize={spec.text.size || 18}
          >
            {spec.text.label}
          </text>
        </svg>
      ) : spec ? (
        <svg
          viewBox="0 0 24 24"
          width={svgSize}
          height={svgSize}
          fill="none"
          stroke="#fff"
          strokeWidth="1.85"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {spec.paths.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </svg>
      ) : (
        <span
          style={{
            color: "#fff",
            fontSize: Math.max(10, Math.round(size * 0.35)),
            fontWeight: 700,
            letterSpacing: "-0.3px",
          }}
        >
          {key.slice(0, 2).toUpperCase()}
        </span>
      )}
    </span>
  );
}
