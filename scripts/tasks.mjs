import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  cpSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { join, resolve, delimiter } from "node:path";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const task = process.argv[2] ?? "setup";
const read = (file) => readFileSync(file, "utf8").trim();
const env = process.env;
const cli = "github.com/wailsapp/wails/v3";
const version = "v3.0.0";
const win = process.platform === "win32";
const tools = resolve(".tools/bin");
const frontend = "desktop/frontend";
env.GOBIN = tools;
env.PATH = tools + delimiter + env.PATH;
env.GOTOOLCHAIN = "go" + read(".go-version");
env.VERTEX_SPLASH_PREVIEW = task === "preview" ? "1" : "0";
env.VITE_PORT = "9245";
const run = (cmd, args, cwd = ".", capture = false) => {
  const proc = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
    shell: win && cmd === "npm",
  });
  if (proc.error) throw proc.error;
  if (proc.status !== 0) {
    if (capture) console.error(proc.stderr);
    process.exit(proc.status ?? 1);
  }
  return proc.stdout?.trim();
};
const wails = (...args) => run("wails3", args, "desktop");
const go = (...args) => run("go", args);
const npm = (args, cwd) => run("npm", args, cwd);
const check = () => {
  if (process.versions.node !== read(".nvmrc"))
    throw Error("Select Node " + read(".nvmrc") + " LTS first.");
  go("version");
};
function template() {
  // Keep the official native task files. Never overwrite an existing local task tree.
  if (existsSync("desktop/Taskfile.yml")) {
    copyFileSync("desktop/appicon.png", "desktop/build/appicon.png");
    return;
  }
  const stage = resolve(".tools/template");
  const src = join(stage, "vertex-oncloud");
  mkdirSync(stage, { recursive: true });
  if (!existsSync(join(src, "Taskfile.yml"))) {
    run(
      "wails3",
      [
        "init",
        "-n",
        "vertex-oncloud",
        "-t",
        "react",
        "-productname",
        "Vertex onCloud",
      ],
      stage,
    );
  }
  const config = join(src, "build", "config.yml");
  if (existsSync(config)) {
    const yaml = read(config)
      .replace(/^(\s*productVersion:).*$/m, '$1 "0.2.0"')
      .replace(/^(\s*productIdentifier:).*$/m, '$1 "dev.vertex.oncloud"')
      .replace(/^(\s*companyName:).*$/m, '$1 "Vertex"')
      .replace(
        /^(\s*productDescription:).*$/m,
        '$1 "Local cloud practice console"',
      );
    writeFileSync(config, yaml + "\n");
  }
  copyFileSync("desktop/appicon.png", join(src, "build", "appicon.png"));
  cpSync(join(src, "build"), "desktop/build", {
    recursive: true,
    force: false,
  });
  copyFileSync(join(src, "Taskfile.yml"), "desktop/Taskfile.yml");
}
function setup() {
  mkdirSync(tools, { recursive: true });
  go("mod", "tidy");
  go("install", cli + "/cmd/wails3@" + version);
  run("wails3", ["doctor"]);
  run("wails3", ["init", "-l"]);
  template();
  mkdirSync(frontend + "/dist", { recursive: true });
  if (!existsSync(frontend + "/dist/index.html"))
    copyFileSync(frontend + "/index.html", frontend + "/dist/index.html");
  run("go", ["mod", "tidy"], "desktop");
  const actual = run(
    "go",
    ["list", "-m", "-f", "{{.Version}}", cli],
    "desktop",
    true,
  );
  if (actual !== version) throw Error("Unexpected Wails version: " + actual);
  npm(["ci"]);
  if (!existsSync(frontend + "/package-lock.json")) {
    npm(["install", "--package-lock-only", "--no-audit"], frontend);
    const lock = JSON.parse(read(frontend + "/package-lock.json"));
    const pkg = JSON.parse(read(frontend + "/package.json"));
    for (const name of Object.keys(pkg.dependencies))
      pkg.dependencies[name] = lock.packages["node_modules/" + name].version;
    writeFileSync(
      frontend + "/package.json",
      JSON.stringify(pkg, null, 2) + "\n",
    );
    npm(["install", "--package-lock-only", "--no-audit"], frontend);
  }
  npm(["ci"], frontend);
  wails("generate", "bindings", "-ts");
}
function verify() {
  wails("generate", "bindings", "-ts");
  npm(["run", "build"], frontend);
  for (const cwd of [".", "desktop"]) {
    run("go", ["vet", "./..."], cwd);
    run("go", ["test", "-timeout", "60s", "./..."], cwd);
  }
  npm(["run", "typecheck"]);
  npm(["run", "lint"]);
  npm(["run", "lint"], frontend);
  npm(["test"]);
}
check();
switch (task) {
  case "setup":
    setup();
    break;
  case "preview":
  case "dev":
    wails("dev");
    break;
  case "verify":
    verify();
    break;
  case "build":
    copyFileSync("desktop/appicon.png", "desktop/build/appicon.png");
    wails("build");
    if (
      process.platform === "darwin" &&
      !readdirSync("desktop/bin").some((s) => s.endsWith(".app"))
    )
      wails("task", "darwin:package");
    break;
  default:
    throw Error("Use setup, dev, preview, verify or build.");
}
