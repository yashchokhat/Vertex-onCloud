import { useState } from "react";
import type { Call } from "./launch";
import { ServiceIcon } from "./ServiceIcons";

export type EC2Mode = {
  mode: "practice" | "docker" | "setup_required";
  label: string;
  detail: string;
  dockerSocketMounted: boolean;
  resourceLimitsEnabled: boolean;
  publishSGPorts: boolean;
  loopbackBind: boolean;
  external: boolean;
  canExecute: boolean;
  blocker?: string;
};

export type CapacityDecision = {
  allowed: boolean;
  reason?: string;
  limitingFactor: string;
  unknown: boolean;
  practiceBudgetBytes: number;
  remainingBudgetBytes: number;
  hostHeadroomBytes: number;
  runtimeHeadroomBytes: number;
  effectiveAvailableBytes: number;
  unconsumedPromiseBytes: number;
  requestedBytes: number;
  hostTotalBytes: number;
  hostAvailableBytes: number;
  runtimeTotalBytes: number;
};

export type EC2Tag = { key: string; value: string };
export type EC2GroupRef = { groupId: string; groupName: string };
export type EC2BlockDevice = {
  deviceName: string;
  volumeId: string;
  status: string;
  deleteOnTermination: boolean;
  volumeSize?: number;
  volumeType?: string;
};

export type EC2Instance = {
  instanceId: string;
  name: string;
  state: string;
  stateCode: number;
  stateReason?: string;
  instanceType: string;
  imageId: string;
  architecture: string;
  availabilityZone: string;
  vpcId: string;
  subnetId: string;
  privateIp: string;
  publicIp: string;
  privateDns: string;
  publicDns: string;
  keyName: string;
  launchTime: string;
  rootDeviceName: string;
  rootDeviceType: string;
  platform?: string;
  securityGroups: EC2GroupRef[];
  blockDevices: EC2BlockDevice[];
  tags: EC2Tag[];
  systemStatus: string;
  instanceStatus: string;
  terminationProtected?: boolean;
};

export type EC2Image = {
  imageId: string;
  name: string;
  description: string;
  architecture: string;
  ownerAlias: string;
  state: string;
  rootDeviceName: string;
  rootDeviceType: string;
  volumeSize: number;
  volumeType: string;
  virtualization: string;
  platformDetails: string;
  executable: boolean;
  executableReason?: string;
};

export type EC2InstanceType = {
  instanceType: string;
  vCpus: number;
  memoryMiB: number;
  architectures: string[];
  currentGeneration: boolean;
  burstable: boolean;
  fits: boolean;
  disabledWhy?: string;
};

export type EC2Vpc = {
  vpcId: string;
  cidrBlock: string;
  state: string;
  isDefault: boolean;
  tags?: EC2Tag[];
};

export type EC2Subnet = {
  subnetId: string;
  vpcId: string;
  cidrBlock: string;
  availabilityZone: string;
  availableIps: number;
  defaultForAz: boolean;
  state: string;
};

export type EC2SecurityGroup = {
  groupId: string;
  groupName: string;
  description: string;
  vpcId: string;
};

export type EC2KeyPair = {
  keyName: string;
  keyFingerprint: string;
  keyPairId: string;
  keyType: string;
};

export type EC2Volume = {
  volumeId: string;
  size: number;
  volumeType: string;
  state: string;
  availabilityZone: string;
  instanceId: string;
  device: string;
};

export type EC2Catalog = {
  region: string;
  mode: EC2Mode;
  capacity: CapacityDecision;
  hostArch: string;
  cpus: number;
  diskFreeBytes: number;
  images: EC2Image[];
  instanceTypes: EC2InstanceType[];
  zones: { zoneName: string; zoneId: string; state: string }[];
  vpcs: EC2Vpc[];
  subnets: EC2Subnet[];
  securityGroups: EC2SecurityGroup[];
  keyPairs: EC2KeyPair[];
  volumes: EC2Volume[];
  warnings?: string[];
};

export type EC2Dashboard = {
  region: string;
  mode: EC2Mode;
  capacity: CapacityDecision;
  total: number;
  running: number;
  stopped: number;
  pending: number;
  terminated: number;
  keyPairs: number;
  securityGroups: number;
  volumes: number;
  subnets: number;
  vpcs: number;
  unavailable?: string[];
  lastCheckedAt: string;
};

export type EC2LaunchSpec = {
  name: string;
  tags: EC2Tag[];
  imageId: string;
  instanceType: string;
  count: number;
  keyName: string;
  withoutKey: boolean;
  vpcId: string;
  subnetId: string;
  securityGroupIds: string[];
  associatePublicIp: boolean;
  volumeSizeGiB: number;
  volumeType: string;
  deleteOnTerminate: boolean;
  rootDeviceName: string;
  userData: string;
  terminationProtect: boolean;
  metadataTokens?: string;
  metadataEndpoint?: string;
  clientToken: string;
};

export const fmtGiB = (b: number) =>
  b ? (b / 2 ** 30).toFixed(1) + " GiB" : "0.0 GiB";

const OS_FAMILIES = [
  { id: "amzn", label: "Amazon Linux", badge: "AL", color: "#232F3E" },
  { id: "ubuntu", label: "Ubuntu", badge: "UB", color: "#E95420" },
  { id: "debian", label: "Debian", badge: "DB", color: "#A80030" },
  { id: "alpine", label: "Alpine", badge: "AP", color: "#0D597F" },
  { id: "rhel", label: "Red Hat", badge: "RH", color: "#EE0000" },
  { id: "suse", label: "SUSE", badge: "SU", color: "#30BA78" },
  { id: "rocky", label: "Rocky", badge: "RK", color: "#10B981" },
  { id: "windows", label: "Windows", badge: "WN", color: "#0078D4" },
];

function matchOsFamily(img: EC2Image, fam: string): boolean {
  const s = (
    img.name +
    " " +
    img.imageId +
    " " +
    img.description
  ).toLowerCase();
  if (fam === "amzn") return s.includes("amzn") || s.includes("al2023");
  if (fam === "suse") return s.includes("suse") || s.includes("sles");
  return s.includes(fam);
}

function SectionHead({
  num,
  title,
  desc,
}: {
  num: number;
  title: string;
  desc: string;
}) {
  return (
    <div className="ec2LaunchHead">
      <span className="stepBadge">{num}</span>
      <div>
        <h2>{title}</h2>
        <small>{desc}</small>
      </div>
    </div>
  );
}

export function EC2Launch({
  api,
  region,
  catalog,
  dirty,
  onCancel,
  onLaunched,
}: {
  api: Call;
  region: string;
  catalog: EC2Catalog;
  dirty: { current: boolean };
  onCancel: () => void;
  onLaunched: (result: {
    clientToken: string;
    instances: EC2Instance[];
    warnings?: string[];
  }) => void;
}) {
  const defaultImg =
    catalog.images.find((i) =>
      catalog.hostArch === "arm64"
        ? i.architecture === "arm64" && matchOsFamily(i, "amzn")
        : i.architecture === "x86_64" && matchOsFamily(i, "amzn"),
    ) ||
    catalog.images.find((i) => i.architecture === catalog.hostArch) ||
    catalog.images[0];
  const imgArchMatches = (t: EC2InstanceType, arch?: string) =>
    !arch || !t.architectures.length || t.architectures.includes(arch);
  const defaultType =
    catalog.instanceTypes.find(
      (t) =>
        t.fits &&
        imgArchMatches(t, defaultImg?.architecture) &&
        (t.instanceType === "t4g.micro" ||
          t.instanceType === "t3.micro" ||
          t.instanceType === "t2.micro" ||
          t.memoryMiB <= 1024),
    ) ||
    catalog.instanceTypes.find((t) =>
      imgArchMatches(t, defaultImg?.architecture),
    ) ||
    catalog.instanceTypes[0];
  const defaultVpc = catalog.vpcs.find((v) => v.isDefault) || catalog.vpcs[0];
  const defaultSub =
    catalog.subnets.find((s) => s.vpcId === defaultVpc?.vpcId) ||
    catalog.subnets[0];
  const defaultSg =
    catalog.securityGroups.find((g) => g.vpcId === defaultVpc?.vpcId) ||
    catalog.securityGroups[0];

  const [name, setName] = useState("");
  const [tags, setTags] = useState<EC2Tag[]>([]);
  const [osFam, setOsFam] = useState("amzn");
  const [imageId, setImageId] = useState(defaultImg?.imageId || "");
  const [imgFilter, setImgFilter] = useState("");
  const [instanceType, setInstanceType] = useState(
    defaultType?.instanceType || "",
  );
  const [typeFilter, setTypeFilter] = useState("");
  const [typeChip, setTypeChip] = useState<"match" | "all" | "small">("match");
  const [count, setCount] = useState(1);
  const [withoutKey, setWithoutKey] = useState(true);
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState("");
  const [keyPairs, setKeyPairs] = useState<EC2KeyPair[]>(catalog.keyPairs);
  const [editNet, setEditNet] = useState(false);
  const [vpcId, setVpcId] = useState(defaultVpc?.vpcId || "");
  const [subnetId, setSubnetId] = useState(defaultSub?.subnetId || "");
  const [sgIds, setSgIds] = useState<string[]>(
    defaultSg ? [defaultSg.groupId] : [],
  );
  const [publicIp, setPublicIp] = useState(false);
  const [volSize, setVolSize] = useState(defaultImg?.volumeSize || 8);
  const [volType, setVolType] = useState(defaultImg?.volumeType || "gp3");
  const [delOnTerm, setDelOnTerm] = useState(true);
  const [userData, setUserData] = useState("");
  const [termProtect, setTermProtect] = useState(false);
  const [metaTokens, setMetaTokens] = useState("optional");
  const [metaEndpoint, setMetaEndpoint] = useState("enabled");
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [token] = useState(
    () =>
      "vtx-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 10),
  );

  const selectedImg = catalog.images.find((i) => i.imageId === imageId);
  const selectedType = catalog.instanceTypes.find(
    (t) => t.instanceType === instanceType,
  );
  const vpcSubnets = catalog.subnets.filter((s) => !vpcId || s.vpcId === vpcId);
  const vpcSgs = catalog.securityGroups.filter(
    (g) => !vpcId || g.vpcId === vpcId,
  );
  const reqBytes = (selectedType?.memoryMiB || 0) * 1024 * 1024 * count;
  const headroom = catalog.capacity.effectiveAvailableBytes || 1;
  const usedPct = Math.min(100, Math.round((reqBytes / headroom) * 100));
  const dupTag = tags.some(
    (t, i) =>
      !t.key.trim() ||
      t.key.trim() === "Name" ||
      tags.findIndex((x) => x.key.trim() === t.key.trim()) !== i,
  );

  function markDirty() {
    dirty.current = true;
  }

  function pickAmi(nextId: string) {
    markDirty();
    setImageId(nextId);
    const img = catalog.images.find((i) => i.imageId === nextId);
    if (!img) return;
    setVolSize(img.volumeSize || 8);
    setVolType(img.volumeType || "gp3");
    const cur = catalog.instanceTypes.find(
      (t) => t.instanceType === instanceType,
    );
    if (cur && !imgArchMatches(cur, img.architecture)) {
      const nextType =
        catalog.instanceTypes.find(
          (t) =>
            imgArchMatches(t, img.architecture) &&
            (catalog.mode.mode !== "docker" || t.fits) &&
            (t.instanceType === "t4g.micro" ||
              t.instanceType === "t3.micro" ||
              t.instanceType === "t2.micro" ||
              t.memoryMiB <= 1024),
        ) ||
        catalog.instanceTypes.find((t) => imgArchMatches(t, img.architecture));
      if (nextType) setInstanceType(nextType.instanceType);
    }
  }

  function selectOsFamily(fam: string) {
    setOsFam(fam);
    const matches = catalog.images.filter((i) => matchOsFamily(i, fam));
    if (!matches.length) return;
    const preferred =
      matches.find((i) => i.architecture === catalog.hostArch) || matches[0];
    pickAmi(preferred.imageId);
  }

  function changeVpc(nextVpc: string) {
    markDirty();
    setVpcId(nextVpc);
    const sub = catalog.subnets.find((s) => s.vpcId === nextVpc);
    const sg = catalog.securityGroups.find((g) => g.vpcId === nextVpc);
    setSubnetId(sub?.subnetId || "");
    setSgIds(sg ? [sg.groupId] : []);
  }

  async function createKey() {
    if (!newKey.trim()) return;
    setBusy(true);
    setBusyLabel("Creating key pair…");
    setError("");
    try {
      const res = await api<{
        keyPair: EC2KeyPair;
        saved: boolean;
        warning?: string;
      }>("ec2:createKeyPair", { Arg: newKey.trim() });
      setKeyPairs((xs) => [...xs, res.keyPair]);
      setKeyName(res.keyPair.keyName);
      setWithoutKey(false);
      setNewKey("");
      setNotice(
        res.warning ||
          (res.saved
            ? "Key pair created and private key saved (0600)."
            : "Key pair created."),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  }

  async function submit() {
    setError("");
    if (catalog.mode.mode === "setup_required") {
      setError(
        "EC2 execution mode requires setup: " +
          (catalog.mode.blocker || catalog.mode.detail),
      );
      return;
    }
    if (!imageId) {
      setError("Select an Application and OS Image (AMI).");
      document.getElementById("ec2-sec-ami")?.scrollIntoView();
      return;
    }
    if (!instanceType) {
      setError("Select an instance type.");
      document.getElementById("ec2-sec-type")?.scrollIntoView();
      return;
    }
    if (dupTag) {
      setError("Fix duplicate, empty, or reserved Name tag keys.");
      document.getElementById("ec2-sec-name")?.scrollIntoView();
      return;
    }
    if (!withoutKey && !keyName) {
      setError("Select a key pair or choose Proceed without a key pair.");
      document.getElementById("ec2-sec-key")?.scrollIntoView();
      return;
    }
    if (
      selectedImg &&
      selectedType &&
      !imgArchMatches(selectedType, selectedImg.architecture)
    ) {
      setError(
        `Instance type ${selectedType.instanceType} (${selectedType.architectures.join("/")}) is incompatible with AMI architecture ${selectedImg.architecture}.`,
      );
      document.getElementById("ec2-sec-type")?.scrollIntoView();
      return;
    }
    if (catalog.mode.mode === "docker" && selectedType && !selectedType.fits) {
      setError(
        selectedType.disabledWhy || "Selected instance type exceeds RAM limit.",
      );
      return;
    }
    setBusy(true);
    setBusyLabel(`Launching ${count} instance(s) in ${region}…`);
    try {
      const spec: EC2LaunchSpec = {
        name: name.trim(),
        tags,
        imageId,
        instanceType,
        count,
        keyName: withoutKey ? "" : keyName,
        withoutKey,
        vpcId,
        subnetId,
        securityGroupIds: sgIds,
        associatePublicIp: publicIp,
        volumeSizeGiB: volSize,
        volumeType: volType,
        deleteOnTerminate: delOnTerm,
        rootDeviceName: selectedImg?.rootDeviceName || "/dev/xvda",
        userData,
        terminationProtect: termProtect,
        metadataTokens: metaTokens,
        metadataEndpoint: metaEndpoint,
        clientToken: token,
      };
      const res = await api<{
        clientToken: string;
        instances: EC2Instance[];
        warnings?: string[];
      }>("ec2:launch", { Launch: spec });
      dirty.current = false;
      onLaunched(res);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  }

  const familyImages = catalog.images.filter((i) => {
    const q = imgFilter.trim().toLowerCase();
    if (q) {
      return (
        i.name +
        " " +
        i.imageId +
        " " +
        i.description +
        " " +
        i.architecture
      )
        .toLowerCase()
        .includes(q);
    }
    return matchOsFamily(i, osFam);
  });
  const amiList = familyImages.length ? familyImages : catalog.images;

  const filteredTypes = catalog.instanceTypes.filter((t) => {
    if (typeChip === "match" && !imgArchMatches(t, selectedImg?.architecture))
      return false;
    if (typeChip === "small" && t.memoryMiB > 2048) return false;
    return (t.instanceType + " " + t.architectures.join(" "))
      .toLowerCase()
      .includes(typeFilter.trim().toLowerCase());
  });

  return (
    <div className="ec2Launch">
      <div className="serviceHeaderRow">
        <ServiceIcon id="ec2" size={38} />
        <div>
          <h1 style={{ margin: 0 }}>Launch an instance</h1>
          <p className="muted" style={{ margin: 0 }}>
            Launch in <b>{region}</b> · <b>{catalog.mode.label}</b>
          </p>
        </div>
      </div>
      <div className="ec2LaunchGrid">
        <div className="ec2LaunchMain">
          {busy && (
            <>
              <div className="vtxLoadingBar" />
              <div className="vtxLoadingRow" role="status">
                <span className="vtxSpinner" /> {busyLabel || "Working…"}
              </div>
            </>
          )}
          {error && <div role="alert">{error}</div>}
          {notice && (
            <div className="success" role="status">
              {notice}
            </div>
          )}

          <section className="box" id="ec2-sec-name">
            <SectionHead
              num={1}
              title="Name and tags"
              desc="A tag consists of a case-sensitive key-value pair."
            />
            <label>
              Name
              <input
                aria-label="Instance name"
                placeholder="e.g. My Web Server"
                value={name}
                onChange={(e) => {
                  markDirty();
                  setName(e.target.value);
                }}
              />
            </label>
            <details>
              <summary>Additional tags ({tags.length})</summary>
              {tags.map((t, i) => (
                <div className="tools" key={i}>
                  <input
                    placeholder="Key"
                    aria-label="Tag key"
                    value={t.key}
                    onChange={(e) => {
                      markDirty();
                      setTags(
                        tags.map((x, j) =>
                          j === i ? { ...x, key: e.target.value } : x,
                        ),
                      );
                    }}
                  />
                  <input
                    placeholder="Value"
                    aria-label="Tag value"
                    value={t.value}
                    onChange={(e) => {
                      markDirty();
                      setTags(
                        tags.map((x, j) =>
                          j === i ? { ...x, value: e.target.value } : x,
                        ),
                      );
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      markDirty();
                      setTags(tags.filter((_, j) => j !== i));
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
              {dupTag && (
                <p className="bad">
                  Tag keys must be unique, nonempty, and cannot duplicate Name.
                </p>
              )}
              <button
                type="button"
                onClick={() => {
                  markDirty();
                  setTags([...tags, { key: "", value: "" }]);
                }}
              >
                Add tag
              </button>
            </details>
          </section>

          <section className="box" id="ec2-sec-ami">
            <SectionHead
              num={2}
              title="Application and OS images"
              desc="Choose an operating system, then select a compatible image."
            />
            <input
              type="search"
              aria-label="Search AMIs"
              placeholder="Search images by name or architecture"
              value={imgFilter}
              onChange={(e) => setImgFilter(e.target.value)}
            />
            <div className="osGrid">
              {OS_FAMILIES.map((f) => {
                const has = catalog.images.some((i) => matchOsFamily(i, f.id));
                return (
                  <button
                    type="button"
                    key={f.id}
                    disabled={!has}
                    aria-pressed={osFam === f.id && !imgFilter}
                    className={
                      "osCard" +
                      (osFam === f.id && !imgFilter ? " selected" : "")
                    }
                    onClick={() => selectOsFamily(f.id)}
                  >
                    <span className="osChip" style={{ background: f.color }}>
                      {f.badge}
                    </span>
                    <span>{f.label}</span>
                  </button>
                );
              })}
            </div>
            <label>
              Amazon Machine Image (AMI)
              <select value={imageId} onChange={(e) => pickAmi(e.target.value)}>
                {amiList.map((img) => (
                  <option key={img.imageId} value={img.imageId}>
                    {img.description || img.name} — {img.architecture} (
                    {img.imageId})
                  </option>
                ))}
              </select>
            </label>
            {selectedImg && (
              <div className="amiPreview">
                <strong>{selectedImg.description || selectedImg.name}</strong>
                <small style={{ margin: 0 }}>{selectedImg.name}</small>
                <div className="amiMeta">
                  <span>
                    AMI ID: <code>{selectedImg.imageId}</code>
                  </span>
                  <span>
                    Architecture: <b>{selectedImg.architecture}</b>
                  </span>
                  <span>
                    Virtualization: <b>{selectedImg.virtualization || "hvm"}</b>
                  </span>
                  <span>
                    Root device: <b>{selectedImg.rootDeviceType || "ebs"}</b>
                  </span>
                  <span>
                    Default volume:{" "}
                    <b>
                      {selectedImg.volumeSize || 8} GiB{" "}
                      {selectedImg.volumeType || "gp2"}
                    </b>
                  </span>
                </div>
              </div>
            )}
          </section>

          <section className="box" id="ec2-sec-type">
            <SectionHead
              num={3}
              title="Instance type"
              desc={`Host ${catalog.cpus} CPUs (${catalog.hostArch}) · Budget ${fmtGiB(catalog.capacity.practiceBudgetBytes)} · Headroom ${fmtGiB(catalog.capacity.effectiveAvailableBytes)}`}
            />
            <div className="row">
              <input
                type="search"
                aria-label="Search instance types"
                placeholder="Filter instance types (e.g. t4g.micro, t3.micro)"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              />
              <div className="tools pillRow">
                {(
                  [
                    [
                      "match",
                      `Matching (${selectedImg?.architecture || "arch"})`,
                    ],
                    ["small", "≤ 2 GiB RAM"],
                    ["all", "All types"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={typeChip === k}
                    className={typeChip === k ? "chosen" : ""}
                    onClick={() => setTypeChip(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="scroll ec2TypeTable">
              <table>
                <thead>
                  <tr>
                    <th />
                    <th>Instance type</th>
                    <th>vCPUs</th>
                    <th>Memory</th>
                    <th>Architecture</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTypes.slice(0, 60).map((t) => {
                    const archMismatch = !imgArchMatches(
                      t,
                      selectedImg?.architecture,
                    );
                    const disabled =
                      archMismatch ||
                      (catalog.mode.mode === "docker" && !t.fits);
                    return (
                      <tr
                        key={t.instanceType}
                        className={
                          t.instanceType === instanceType ? "selected" : ""
                        }
                        onClick={() => {
                          if (!disabled) {
                            markDirty();
                            setInstanceType(t.instanceType);
                          }
                        }}
                      >
                        <td>
                          <input
                            type="radio"
                            disabled={disabled}
                            aria-label={"Select " + t.instanceType}
                            checked={t.instanceType === instanceType}
                            onChange={() => {
                              markDirty();
                              setInstanceType(t.instanceType);
                            }}
                          />
                        </td>
                        <td>
                          <b>{t.instanceType}</b>
                        </td>
                        <td>{t.vCpus}</td>
                        <td>{(t.memoryMiB / 1024).toFixed(2)} GiB</td>
                        <td>{t.architectures.join(", ")}</td>
                        <td>
                          {archMismatch
                            ? `Requires ${t.architectures.join("/")} AMI`
                            : disabled
                              ? t.disabledWhy || "Exceeds limit"
                              : "Available"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="box" id="ec2-sec-key">
            <SectionHead
              num={4}
              title="Key pair (login)"
              desc="Use a key pair for SSH access, or proceed without one for local direct Terminal connect."
            />
            <label>
              <input
                type="checkbox"
                checked={withoutKey}
                onChange={(e) => {
                  markDirty();
                  setWithoutKey(e.target.checked);
                }}
              />{" "}
              Proceed without a key pair (direct local shell still works via{" "}
              <b>Connect → Connect in Terminal</b>)
            </label>
            {!withoutKey && (
              <div className="formGrid2">
                <label>
                  Key pair name
                  <select
                    value={keyName}
                    onChange={(e) => {
                      markDirty();
                      setKeyName(e.target.value);
                    }}
                  >
                    <option value="">Choose a key pair</option>
                    {keyPairs.map((k) => (
                      <option key={k.keyName} value={k.keyName}>
                        {k.keyName}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Create new key pair
                  <div className="tools">
                    <input
                      placeholder="my-key-pair"
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={busy || !newKey.trim()}
                      onClick={createKey}
                    >
                      {busy && busyLabel.includes("key") ? (
                        <span className="vtxSpinner" />
                      ) : (
                        "Create"
                      )}
                    </button>
                  </div>
                </label>
              </div>
            )}
          </section>

          <section className="box" id="ec2-sec-net">
            <div className="row">
              <SectionHead
                num={5}
                title="Network settings"
                desc="VPC, subnet, auto-assign public IP, and firewall (security groups)."
              />
              <button type="button" onClick={() => setEditNet(!editNet)}>
                {editNet ? "Done" : "Edit"}
              </button>
            </div>
            {!editNet ? (
              <dl className="kvGrid3">
                <div>
                  <dt>VPC</dt>
                  <dd>{vpcId || "Unavailable"}</dd>
                </div>
                <div>
                  <dt>Subnet</dt>
                  <dd>{subnetId || "No preference"}</dd>
                </div>
                <div>
                  <dt>Auto-assign public IP</dt>
                  <dd>{publicIp ? "Enable" : "Disable"}</dd>
                </div>
                <div>
                  <dt>Firewall (security groups)</dt>
                  <dd>{sgIds.join(", ") || "None"}</dd>
                </div>
              </dl>
            ) : (
              <div className="s3TabStack">
                <div className="formGrid2">
                  <label>
                    VPC
                    <select
                      value={vpcId}
                      onChange={(e) => changeVpc(e.target.value)}
                    >
                      {catalog.vpcs.map((v) => (
                        <option key={v.vpcId} value={v.vpcId}>
                          {v.vpcId} ({v.cidrBlock})
                          {v.isDefault ? " · default" : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Subnet
                    <select
                      value={subnetId}
                      onChange={(e) => {
                        markDirty();
                        setSubnetId(e.target.value);
                      }}
                    >
                      <option value="">No preference</option>
                      {vpcSubnets.map((s) => (
                        <option key={s.subnetId} value={s.subnetId}>
                          {s.subnetId} ({s.availabilityZone} · {s.cidrBlock})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <fieldset>
                  <legend>Security groups</legend>
                  {vpcSgs.map((g) => (
                    <label key={g.groupId}>
                      <input
                        type="checkbox"
                        checked={sgIds.includes(g.groupId)}
                        onChange={() => {
                          markDirty();
                          setSgIds((xs) =>
                            xs.includes(g.groupId)
                              ? xs.filter((x) => x !== g.groupId)
                              : [...xs, g.groupId],
                          );
                        }}
                      />{" "}
                      <b>{g.groupName}</b> ({g.groupId}) — {g.description}
                    </label>
                  ))}
                </fieldset>
                <label>
                  <input
                    type="checkbox"
                    checked={publicIp}
                    onChange={(e) => {
                      markDirty();
                      setPublicIp(e.target.checked);
                    }}
                  />{" "}
                  Auto-assign simulated public IP
                </label>
              </div>
            )}
          </section>

          <section className="box" id="ec2-sec-storage">
            <SectionHead
              num={6}
              title="Configure storage"
              desc={`Root volume attached at ${selectedImg?.rootDeviceName || "/dev/xvda"} (emulated metadata).`}
            />
            <div className="storageRow">
              <label>
                Size (GiB)
                <input
                  type="number"
                  aria-label="Root volume size GiB"
                  min={1}
                  max={1024}
                  value={volSize}
                  onChange={(e) => {
                    markDirty();
                    setVolSize(Math.max(1, Number(e.target.value) || 8));
                  }}
                />
              </label>
              <label>
                Volume type
                <select
                  aria-label="Volume type"
                  value={volType}
                  onChange={(e) => {
                    markDirty();
                    setVolType(e.target.value);
                  }}
                >
                  <option value="gp3">gp3 (SSD)</option>
                  <option value="gp2">gp2 (SSD)</option>
                  <option value="io1">io1 (IOPS SSD)</option>
                  <option value="io2">io2 (IOPS SSD)</option>
                  <option value="st1">st1 (Throughput HDD)</option>
                  <option value="sc1">sc1 (Cold HDD)</option>
                  <option value="standard">standard</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={delOnTerm}
                  onChange={(e) => {
                    markDirty();
                    setDelOnTerm(e.target.checked);
                  }}
                />{" "}
                Delete on termination
              </label>
            </div>
          </section>

          <details className="box" id="ec2-sec-adv">
            <summary>7. Advanced details</summary>
            <div className="formGrid3">
              <label>
                Termination protection
                <select
                  value={termProtect ? "enable" : "disable"}
                  onChange={(e) => {
                    markDirty();
                    setTermProtect(e.target.value === "enable");
                  }}
                >
                  <option value="disable">Disable</option>
                  <option value="enable">Enable</option>
                </select>
              </label>
              <label>
                Metadata accessible (IMDS)
                <select
                  value={metaEndpoint}
                  onChange={(e) => {
                    markDirty();
                    setMetaEndpoint(e.target.value);
                  }}
                >
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
              <label>
                Metadata version (IMDSv2)
                <select
                  value={metaTokens}
                  onChange={(e) => {
                    markDirty();
                    setMetaTokens(e.target.value);
                  }}
                >
                  <option value="optional">V1 and V2 (optional)</option>
                  <option value="required">V2 only (token required)</option>
                </select>
              </label>
            </div>
            <label>
              User data (runs once inside the isolated guest container on
              Connect)
              <textarea
                className="codeEditor"
                rows={5}
                value={userData}
                onChange={(e) => {
                  markDirty();
                  setUserData(e.target.value);
                }}
                placeholder={"#!/bin/sh\necho hello > /tmp/boot.txt"}
              />
            </label>
            <small>
              Output is captured inside the guest at{" "}
              <code>/var/log/vertex-userdata.log</code>. Never runs on your
              host.
            </small>
          </details>
        </div>

        <aside className="ec2Summary box">
          <h2>Summary</h2>
          <label>
            Number of instances
            <input
              type="number"
              min={1}
              max={10}
              value={count}
              onChange={(e) => {
                markDirty();
                setCount(
                  Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                );
              }}
            />
          </label>
          <dl className="compact">
            <div className="longValue">
              <dt>
                <a href="#ec2-sec-ami">Image (AMI)</a>
              </dt>
              <dd title={selectedImg?.name}>{selectedImg?.name || "None"}</dd>
            </div>
            <div>
              <dt>
                <a href="#ec2-sec-type">Instance type</a>
              </dt>
              <dd>{selectedType?.instanceType || "None"}</dd>
            </div>
            <div className="longValue">
              <dt>
                <a href="#ec2-sec-net">Security groups</a>
              </dt>
              <dd>{sgIds.join(", ") || "None"}</dd>
            </div>
            <div>
              <dt>
                <a href="#ec2-sec-storage">Storage</a>
              </dt>
              <dd>
                1× {volSize} GiB ({volType})
              </dd>
            </div>
          </dl>
          <div className="summaryMeter">
            <div className="row" style={{ marginBottom: 4 }}>
              <small style={{ margin: 0 }}>Requested RAM</small>
              <small style={{ margin: 0 }}>
                <b>{fmtGiB(reqBytes)}</b> /{" "}
                {fmtGiB(catalog.capacity.effectiveAvailableBytes)}
              </small>
            </div>
            <div className="s3BarTrack">
              <div
                className="s3BarFill"
                style={{
                  width: `${usedPct}%`,
                  background:
                    reqBytes > catalog.capacity.effectiveAvailableBytes
                      ? "#d13212"
                      : undefined,
                }}
              />
            </div>
            {reqBytes > catalog.capacity.effectiveAvailableBytes && (
              <small role="status">
                Requested RAM exceeds available memory.
              </small>
            )}
          </div>
          <div className="s3TabStack">
            <button
              type="button"
              className="primary awsSummaryBtn"
              disabled={busy || catalog.mode.mode === "setup_required"}
              onClick={submit}
            >
              {busy ? (
                <>
                  <span className="vtxSpinner" /> Launching…
                </>
              ) : (
                "Launch instance"
              )}
            </button>
            <button
              type="button"
              className="awsSummaryBtn"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
