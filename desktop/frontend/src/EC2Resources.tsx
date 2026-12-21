import { useEffect, useState } from "react";
import type { Call } from "./launch";
import type { EC2Catalog, EC2Instance } from "./EC2Launch";
import { Modal } from "./Console";

type SGDetail = {
  groupId: string;
  groupName: string;
  description: string;
  vpcId: string;
  ingress: {
    protocol: string;
    fromPort: number;
    toPort: number;
    cidr: string;
  }[];
};

type Extras = {
  launchTemplates: { ID: string; Name: string; Default: number }[];
  addresses: { PublicIP: string; AllocationID: string; InstanceID: string }[];
  networkInterfaces: {
    ID: string;
    SubnetID: string;
    PrivateIP: string;
    Status: string;
    InstanceID: string;
  }[];
  snapshots: { ID: string; VolumeID: string; Size: number; State: string }[];
};

export function EC2Resources({
  section,
  api,
  catalog,
  extras,
  instances,
  copy,
  note,
  onReload,
}: {
  section: "volumes" | "network" | "extras";
  api: Call;
  catalog?: EC2Catalog;
  extras?: Extras;
  instances: EC2Instance[];
  copy: (v: string) => void;
  note: (v: string) => void;
  onReload: () => void;
}) {
  const [netTab, setNetTab] = useState<
    "VPCs" | "Subnets" | "Security Groups" | "Key Pairs"
  >("VPCs");
  const [extTab, setExtTab] = useState<
    "Launch Templates" | "Elastic IPs" | "Network Interfaces" | "Snapshots"
  >("Network Interfaces");
  const [sgs, setSgs] = useState<SGDetail[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [modal, setModal] = useState("");

  // Modal form fields
  const firstZone = catalog?.zones.find((z) => z.zoneName)?.zoneName || "";
  const [volAz, setVolAz] = useState(firstZone);
  const [volSize, setVolSize] = useState(8);
  const [volType, setVolType] = useState("gp3");
  const [targetId, setTargetId] = useState("");
  const [attachInst, setAttachInst] = useState("");
  const [attachDev, setAttachDev] = useState("/dev/sdf");
  const [snapDesc, setSnapDesc] = useState("");
  const [vpcCidr, setVpcCidr] = useState("10.0.0.0/16");
  const [subVpc, setSubVpc] = useState(catalog?.vpcs[0]?.vpcId || "");
  const [subCidr, setSubCidr] = useState("10.0.1.0/24");
  const [subAz, setSubAz] = useState(firstZone);
  const [sgName, setSgName] = useState("");
  const [sgDesc, setSgDesc] = useState("");
  const [sgVpc, setSgVpc] = useState(catalog?.vpcs[0]?.vpcId || "");
  const [rulePort, setRulePort] = useState(22);
  const [ruleProto, setRuleProto] = useState("tcp");
  const [ruleCidr, setRuleCidr] = useState("127.0.0.1/32");
  const [kpName, setKpName] = useState("");
  const [eniSub, setEniSub] = useState(catalog?.subnets[0]?.subnetId || "");
  const [ltName, setLtName] = useState("");
  const [ltAmi, setLtAmi] = useState(catalog?.images[0]?.imageId || "");
  const [ltType, setLtType] = useState("t4g.micro");
  const [sgReqSeq] = useState(() => ({ current: 0 }));

  const activeInstances = instances.filter((i) => i.state !== "terminated");

  useEffect(() => {
    if (!volAz && firstZone) setVolAz(firstZone);
    if (!subAz && firstZone) setSubAz(firstZone);
  }, [firstZone, volAz, subAz]);

  useEffect(() => {
    if (section === "network" && netTab === "Security Groups") {
      const seq = ++sgReqSeq.current;
      void api<SGDetail[]>("ec2:sgDetails")
        .then((res) => {
          if (seq === sgReqSeq.current) setSgs(res);
        })
        .catch((e) => {
          if (seq === sgReqSeq.current) setErr(String(e));
        });
    }
  }, [section, netTab, catalog]);

  function openCreateLT() {
    const firstAmi = catalog?.images[0];
    setLtAmi(firstAmi?.imageId || "");
    const matchingType = catalog?.instanceTypes.find(
      (t) =>
        !firstAmi?.architecture ||
        t.architectures.includes(firstAmi.architecture),
    );
    setLtType(
      matchingType?.instanceType ||
        catalog?.instanceTypes[0]?.instanceType ||
        "t4g.micro",
    );
    setModal("createLT");
  }

  function formatRulePort(r: SGDetail["ingress"][number]) {
    if (r.protocol === "-1") return "All traffic";
    if (r.protocol === "icmp" && r.fromPort < 0) return "icmp (all)";
    if (r.fromPort === r.toPort) return `${r.protocol}:${r.fromPort}`;
    return `${r.protocol}:${r.fromPort}-${r.toPort}`;
  }

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      note(ok);
      setModal("");
      onReload();
      if (section === "network" && netTab === "Security Groups") {
        const seq = ++sgReqSeq.current;
        const fresh = await api<SGDetail[]>("ec2:sgDetails");
        if (seq === sgReqSeq.current) setSgs(fresh);
      }
    } catch (e) {
      setErr(String(e));
    } finally {
      setBusy(false);
    }
  }

  const banners = (
    <>
      {busy && <div className="vtxLoadingBar" aria-label="Loading" />}
      {msg && (
        <div className="success" role="status">
          {msg}
        </div>
      )}
      {err && <div role="alert">{err}</div>}
    </>
  );

  if (section === "volumes") {
    const vols = catalog?.volumes || [];
    return (
      <div className="s3TabStack">
        {banners}
        <div className="row">
          <h1>
            EBS Volumes <span>({vols.length})</span>
          </h1>
          <div className="tools">
            <button onClick={onReload} disabled={busy}>
              Refresh
            </button>
            <button
              className="primary"
              onClick={() => {
                setVolAz(firstZone);
                setModal("createVolume");
              }}
            >
              Create volume
            </button>
          </div>
        </div>
        <section className="box">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Volume ID</th>
                  <th>Size</th>
                  <th>Type</th>
                  <th>State</th>
                  <th>Availability Zone</th>
                  <th>Attached instance</th>
                  <th>Device</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {vols.length ? (
                  vols.map((v) => (
                    <tr key={v.volumeId}>
                      <td>
                        <button
                          className="link"
                          onClick={() => copy(v.volumeId)}
                        >
                          <code>{v.volumeId}</code>
                        </button>
                      </td>
                      <td>{v.size} GiB</td>
                      <td>{v.volumeType}</td>
                      <td>
                        <span
                          className="statusDot"
                          data-s={v.state === "in-use" ? "running" : "stopped"}
                        />{" "}
                        {v.state}
                      </td>
                      <td>{v.availabilityZone || "–"}</td>
                      <td>{v.instanceId || "–"}</td>
                      <td>{v.device || "–"}</td>
                      <td>
                        <button
                          onClick={() => {
                            setTargetId(v.volumeId);
                            setSnapDesc("");
                            setModal("createSnap");
                          }}
                        >
                          Snapshot
                        </button>{" "}
                        {v.state === "in-use" ? (
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("ec2:detachVolume", {
                                    Arg: v.volumeId,
                                  }).then(() => {}),
                                `Detached ${v.volumeId}.`,
                              )
                            }
                          >
                            Detach
                          </button>
                        ) : (
                          <>
                            <button
                              disabled={!activeInstances.length}
                              title={
                                !activeInstances.length
                                  ? "No active instances to attach to."
                                  : undefined
                              }
                              onClick={() => {
                                setTargetId(v.volumeId);
                                setAttachInst(
                                  activeInstances[0]?.instanceId || "",
                                );
                                setModal("attachVol");
                              }}
                            >
                              Attach
                            </button>{" "}
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api("ec2:deleteVolume", {
                                      Arg: v.volumeId,
                                    }).then(() => {}),
                                  `Deleted ${v.volumeId}.`,
                                )
                              }
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8}>No EBS volumes in this region.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {modal === "createVolume" && (
          <Modal title="Create EBS volume" close={() => setModal("")}>
            <div className="s3TabStack">
              <div className="formGrid3">
                <label>
                  Size (GiB)
                  <input
                    type="number"
                    min={1}
                    value={volSize}
                    onChange={(e) => setVolSize(Number(e.target.value) || 8)}
                  />
                </label>
                <label>
                  Type
                  <select
                    value={volType}
                    onChange={(e) => setVolType(e.target.value)}
                  >
                    {["gp3", "gp2", "io1", "io2", "st1", "sc1"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Availability Zone
                  <select
                    value={volAz || firstZone}
                    onChange={(e) => setVolAz(e.target.value)}
                  >
                    {catalog?.zones
                      .filter((z) => z.zoneName)
                      .map((z) => (
                        <option key={z.zoneName} value={z.zoneName}>
                          {z.zoneName}
                        </option>
                      ))}
                  </select>
                </label>
              </div>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:createVolume", {
                          Arg: JSON.stringify({
                            az: volAz || firstZone,
                            size: volSize,
                            volumeType: volType,
                          }),
                        }).then(() => {}),
                      "Created EBS volume.",
                    )
                  }
                >
                  Create
                </button>
              </div>
            </div>
          </Modal>
        )}

        {modal === "attachVol" && (
          <Modal title={`Attach ${targetId}`} close={() => setModal("")}>
            <div className="s3TabStack">
              <label>
                Instance
                <select
                  value={attachInst}
                  onChange={(e) => setAttachInst(e.target.value)}
                >
                  {activeInstances.map((i) => (
                    <option key={i.instanceId} value={i.instanceId}>
                      {i.name || i.instanceId} ({i.instanceId})
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Device name
                <input
                  value={attachDev}
                  onChange={(e) => setAttachDev(e.target.value)}
                />
              </label>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy || !attachInst}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:attachVolume", {
                          Arg: JSON.stringify({
                            volumeId: targetId,
                            instanceId: attachInst,
                            device: attachDev,
                          }),
                        }).then(() => {}),
                      `Attached ${targetId} to ${attachInst}.`,
                    )
                  }
                >
                  Attach
                </button>
              </div>
            </div>
          </Modal>
        )}

        {modal === "createSnap" && (
          <Modal
            title={`Create snapshot from ${targetId}`}
            close={() => setModal("")}
          >
            <div className="s3TabStack">
              <label>
                Description
                <input
                  value={snapDesc}
                  onChange={(e) => setSnapDesc(e.target.value)}
                  placeholder="Optional snapshot description"
                />
              </label>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:createSnapshot", {
                          Arg: JSON.stringify({
                            volumeId: targetId,
                            description: snapDesc,
                          }),
                        }).then(() => {}),
                      `Created snapshot of ${targetId}.`,
                    )
                  }
                >
                  Create snapshot
                </button>
              </div>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  if (section === "network") {
    return (
      <div className="s3TabStack">
        {banners}
        <div className="row">
          <h1>VPC, Subnets, Security Groups &amp; Key Pairs</h1>
          <button onClick={onReload} disabled={busy}>
            Refresh
          </button>
        </div>
        <div className="tabs">
          {(["VPCs", "Subnets", "Security Groups", "Key Pairs"] as const).map(
            (t) => (
              <button
                key={t}
                aria-pressed={netTab === t}
                onClick={() => setNetTab(t)}
              >
                {t} (
                {t === "VPCs"
                  ? catalog?.vpcs.length || 0
                  : t === "Subnets"
                    ? catalog?.subnets.length || 0
                    : t === "Security Groups"
                      ? catalog?.securityGroups.length || 0
                      : catalog?.keyPairs.length || 0}
                )
              </button>
            ),
          )}
        </div>

        <section className="box">
          {netTab === "VPCs" && (
            <>
              <div className="row">
                <h2>VPCs</h2>
                <button
                  className="primary"
                  onClick={() => setModal("createVpc")}
                >
                  Create VPC
                </button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>VPC ID</th>
                      <th>CIDR block</th>
                      <th>State</th>
                      <th>Default</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {catalog?.vpcs.map((v) => (
                      <tr key={v.vpcId}>
                        <td>
                          <button
                            className="link"
                            onClick={() => copy(v.vpcId)}
                          >
                            <code>{v.vpcId}</code>
                          </button>
                        </td>
                        <td>{v.cidrBlock}</td>
                        <td>
                          <span className="statusDot" data-s="running" />{" "}
                          {v.state}
                        </td>
                        <td>{v.isDefault ? "Yes" : "No"}</td>
                        <td>
                          {!v.isDefault && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api("ec2:deleteVpc", {
                                      Arg: v.vpcId,
                                    }).then(() => {}),
                                  `Deleted ${v.vpcId}.`,
                                )
                              }
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {netTab === "Subnets" && (
            <>
              <div className="row">
                <h2>Subnets</h2>
                <button
                  className="primary"
                  onClick={() => {
                    setSubVpc(catalog?.vpcs[0]?.vpcId || "");
                    setSubAz(catalog?.zones[0]?.zoneName || "");
                    setModal("createSubnet");
                  }}
                >
                  Create subnet
                </button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Subnet ID</th>
                      <th>VPC ID</th>
                      <th>CIDR</th>
                      <th>AZ</th>
                      <th>Available IPs</th>
                      <th>State</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {catalog?.subnets.map((s) => (
                      <tr key={s.subnetId}>
                        <td>
                          <button
                            className="link"
                            onClick={() => copy(s.subnetId)}
                          >
                            <code>{s.subnetId}</code>
                          </button>
                        </td>
                        <td>
                          <code>{s.vpcId}</code>
                        </td>
                        <td>{s.cidrBlock}</td>
                        <td>{s.availabilityZone}</td>
                        <td>{s.availableIps}</td>
                        <td>{s.state}</td>
                        <td>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("ec2:deleteSubnet", {
                                    Arg: s.subnetId,
                                  }).then(() => {}),
                                `Deleted ${s.subnetId}.`,
                              )
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {netTab === "Security Groups" && (
            <>
              <div className="row">
                <h2>Security Groups</h2>
                <button
                  className="primary"
                  onClick={() => {
                    setSgVpc(catalog?.vpcs[0]?.vpcId || "");
                    setModal("createSG");
                  }}
                >
                  Create security group
                </button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Group ID</th>
                      <th>Name</th>
                      <th>VPC ID</th>
                      <th>Inbound rules</th>
                      <th>Description</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {(sgs.length ? sgs : catalog?.securityGroups || []).map(
                      (g) => {
                        const rules =
                          "ingress" in g ? (g as SGDetail).ingress : [];
                        return (
                          <tr key={g.groupId}>
                            <td>
                              <button
                                className="link"
                                onClick={() => copy(g.groupId)}
                              >
                                <code>{g.groupId}</code>
                              </button>
                            </td>
                            <td>
                              <b>{g.groupName}</b>
                            </td>
                            <td>
                              <code>{g.vpcId}</code>
                            </td>
                            <td>
                              {rules.length ? (
                                <div className="sgRuleList">
                                  {rules.map((r, idx) => (
                                    <span
                                      className="sgRuleChip"
                                      key={`${r.protocol}-${r.fromPort}-${r.toPort}-${r.cidr}-${idx}`}
                                    >
                                      <span>
                                        {formatRulePort(r)}{" "}
                                        <code>{r.cidr || "any"}</code>
                                      </span>
                                      <button
                                        className="plain"
                                        title="Revoke inbound rule"
                                        aria-label={`Revoke ${formatRulePort(r)} from ${r.cidr || "any"}`}
                                        disabled={busy}
                                        onClick={() =>
                                          void run(
                                            () =>
                                              api("ec2:sgIngress", {
                                                Arg: JSON.stringify({
                                                  groupId: g.groupId,
                                                  protocol: r.protocol,
                                                  fromPort: r.fromPort,
                                                  toPort: r.toPort,
                                                  cidr: r.cidr,
                                                  revoke: true,
                                                }),
                                              }).then(() => {}),
                                            `Revoked ${formatRulePort(r)} (${r.cidr || "any"}) from ${g.groupName}.`,
                                          )
                                        }
                                      >
                                        ×
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                "None"
                              )}
                            </td>
                            <td>{g.description}</td>
                            <td>
                              <button
                                onClick={() => {
                                  setTargetId(g.groupId);
                                  setModal("addRule");
                                }}
                              >
                                + Rule
                              </button>{" "}
                              {g.groupName !== "default" && (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    void run(
                                      () =>
                                        api("ec2:deleteSG", {
                                          Arg: g.groupId,
                                        }).then(() => {}),
                                      `Deleted ${g.groupId}.`,
                                    )
                                  }
                                >
                                  Delete
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      },
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {netTab === "Key Pairs" && (
            <>
              <div className="row">
                <h2>Key Pairs</h2>
                <button
                  className="primary"
                  onClick={() => {
                    setKpName("");
                    setModal("createKP");
                  }}
                >
                  Create key pair
                </button>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Key name</th>
                      <th>Key pair ID</th>
                      <th>Fingerprint</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {catalog?.keyPairs.length ? (
                      catalog.keyPairs.map((k) => (
                        <tr key={k.keyName}>
                          <td>
                            <b>{k.keyName}</b>
                          </td>
                          <td>
                            <code>{k.keyPairId}</code>
                          </td>
                          <td>
                            <code>{k.keyFingerprint}</code>
                          </td>
                          <td>
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api("ec2:deleteKeyPair", {
                                      Arg: k.keyName,
                                    }).then(() => {}),
                                  `Deleted key pair "${k.keyName}".`,
                                )
                              }
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4}>No key pairs created.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        {modal === "createVpc" && (
          <Modal title="Create VPC" close={() => setModal("")}>
            <label>
              IPv4 CIDR block
              <input
                value={vpcCidr}
                onChange={(e) => setVpcCidr(e.target.value)}
              />
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api("ec2:createVpc", { Arg: vpcCidr }).then(() => {}),
                    `Created VPC ${vpcCidr}.`,
                  )
                }
              >
                Create
              </button>
            </div>
          </Modal>
        )}
        {modal === "createSubnet" && (
          <Modal title="Create subnet" close={() => setModal("")}>
            <div className="s3TabStack">
              <label>
                VPC
                <select
                  value={subVpc}
                  onChange={(e) => setSubVpc(e.target.value)}
                >
                  {catalog?.vpcs.map((v) => (
                    <option key={v.vpcId} value={v.vpcId}>
                      {v.vpcId} ({v.cidrBlock})
                    </option>
                  ))}
                </select>
              </label>
              <div className="formGrid2">
                <label>
                  CIDR block
                  <input
                    value={subCidr}
                    onChange={(e) => setSubCidr(e.target.value)}
                  />
                </label>
                <label>
                  Availability Zone
                  <select
                    value={subAz}
                    onChange={(e) => setSubAz(e.target.value)}
                  >
                    {catalog?.zones.map((z) => (
                      <option key={z.zoneName}>{z.zoneName}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:createSubnet", {
                          Arg: JSON.stringify({
                            vpcId: subVpc,
                            cidr: subCidr,
                            az: subAz,
                          }),
                        }).then(() => {}),
                      `Created subnet ${subCidr}.`,
                    )
                  }
                >
                  Create
                </button>
              </div>
            </div>
          </Modal>
        )}
        {modal === "createSG" && (
          <Modal title="Create security group" close={() => setModal("")}>
            <div className="s3TabStack">
              <label>
                Name
                <input
                  value={sgName}
                  onChange={(e) => setSgName(e.target.value)}
                />
              </label>
              <label>
                Description
                <input
                  value={sgDesc}
                  onChange={(e) => setSgDesc(e.target.value)}
                />
              </label>
              <label>
                VPC
                <select
                  value={sgVpc}
                  onChange={(e) => setSgVpc(e.target.value)}
                >
                  {catalog?.vpcs.map((v) => (
                    <option key={v.vpcId} value={v.vpcId}>
                      {v.vpcId}
                    </option>
                  ))}
                </select>
              </label>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy || !sgName.trim()}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:createSG", {
                          Arg: JSON.stringify({
                            name: sgName,
                            description: sgDesc,
                            vpcId: sgVpc,
                          }),
                        }).then(() => {}),
                      `Created security group "${sgName}".`,
                    )
                  }
                >
                  Create
                </button>
              </div>
            </div>
          </Modal>
        )}
        {modal === "addRule" && (
          <Modal
            title={`Add inbound rule (${targetId})`}
            close={() => setModal("")}
          >
            <div className="s3TabStack">
              <div className="formGrid3">
                <label>
                  Protocol
                  <select
                    value={ruleProto}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRuleProto(next);
                      if (next === "icmp" || next === "-1") setRulePort(-1);
                      else if (rulePort < 0) setRulePort(22);
                    }}
                  >
                    <option value="tcp">tcp</option>
                    <option value="udp">udp</option>
                    <option value="icmp">icmp</option>
                    <option value="-1">all (-1)</option>
                  </select>
                </label>
                <label>
                  Port
                  <input
                    type="number"
                    disabled={ruleProto === "icmp" || ruleProto === "-1"}
                    value={
                      ruleProto === "icmp" || ruleProto === "-1" ? -1 : rulePort
                    }
                    onChange={(e) => setRulePort(Number(e.target.value) || 0)}
                  />
                </label>
                <label>
                  Source CIDR
                  <input
                    value={ruleCidr}
                    onChange={(e) => setRuleCidr(e.target.value)}
                  />
                </label>
              </div>
              <div className="tools end">
                <button onClick={() => setModal("")}>Cancel</button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () =>
                        api("ec2:sgIngress", {
                          Arg: JSON.stringify({
                            groupId: targetId,
                            protocol: ruleProto,
                            fromPort: rulePort,
                            toPort: rulePort,
                            cidr: ruleCidr,
                          }),
                        }).then(() => {}),
                      `Added inbound ${ruleProto}:${rulePort} rule.`,
                    )
                  }
                >
                  Add rule
                </button>
              </div>
            </div>
          </Modal>
        )}
        {modal === "createKP" && (
          <Modal title="Create key pair" close={() => setModal("")}>
            <label>
              Key pair name
              <input
                value={kpName}
                onChange={(e) => setKpName(e.target.value)}
                placeholder="my-ec2-key"
              />
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={busy || !kpName.trim()}
                onClick={() =>
                  void run(
                    () =>
                      api("ec2:createKeyPair", { Arg: kpName.trim() }).then(
                        () => {},
                      ),
                    `Created key pair "${kpName.trim()}" (saved via native dialog).`,
                  )
                }
              >
                Create
              </button>
            </div>
          </Modal>
        )}
      </div>
    );
  }

  // Extras section: Launch Templates, Elastic IPs, Network Interfaces, Snapshots
  return (
    <div className="s3TabStack">
      {banners}
      <div className="row">
        <h1>Templates, Elastic IPs, ENIs &amp; Snapshots</h1>
        <button onClick={onReload} disabled={busy}>
          Refresh
        </button>
      </div>
      <div className="tabs">
        {(
          [
            "Network Interfaces",
            "Elastic IPs",
            "Snapshots",
            "Launch Templates",
          ] as const
        ).map((t) => (
          <button
            key={t}
            aria-pressed={extTab === t}
            onClick={() => setExtTab(t)}
          >
            {t} (
            {t === "Network Interfaces"
              ? extras?.networkInterfaces?.length || 0
              : t === "Elastic IPs"
                ? extras?.addresses?.length || 0
                : t === "Snapshots"
                  ? extras?.snapshots?.length || 0
                  : extras?.launchTemplates?.length || 0}
            )
          </button>
        ))}
      </div>

      <section className="box">
        {extTab === "Network Interfaces" && (
          <>
            <div className="row">
              <h2>Network interfaces (ENIs)</h2>
              <button
                className="primary"
                onClick={() => {
                  setEniSub(catalog?.subnets[0]?.subnetId || "");
                  setModal("createENI");
                }}
              >
                Create ENI
              </button>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>ENI ID</th>
                    <th>Subnet ID</th>
                    <th>Private IP</th>
                    <th>Status</th>
                    <th>Attached instance</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {extras?.networkInterfaces?.length ? (
                    extras.networkInterfaces.map((n) => (
                      <tr key={n.ID}>
                        <td>
                          <button className="link" onClick={() => copy(n.ID)}>
                            <code>{n.ID}</code>
                          </button>
                        </td>
                        <td>
                          <code>{n.SubnetID}</code>
                        </td>
                        <td>{n.PrivateIP}</td>
                        <td>
                          <span
                            className="statusDot"
                            data-s={
                              n.Status === "in-use" ? "running" : "stopped"
                            }
                          />{" "}
                          {n.Status}
                        </td>
                        <td>{n.InstanceID || "–"}</td>
                        <td>
                          {n.Status !== "in-use" && (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api("ec2:deleteENI", { Arg: n.ID }).then(
                                      () => {},
                                    ),
                                  `Deleted ${n.ID}.`,
                                )
                              }
                            >
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6}>No network interfaces.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {extTab === "Elastic IPs" && (
          <>
            <div className="row">
              <h2>Elastic IPs</h2>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  void run(
                    () => api("ec2:allocateEIP").then(() => {}),
                    "Allocated Elastic IP.",
                  )
                }
              >
                Allocate Elastic IP
              </button>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Public IP</th>
                    <th>Allocation ID</th>
                    <th>Associated instance</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {extras?.addresses?.length ? (
                    extras.addresses.map((ip) => (
                      <tr key={ip.AllocationID || ip.PublicIP}>
                        <td>
                          <b>{ip.PublicIP}</b>
                        </td>
                        <td>
                          <code>{ip.AllocationID}</code>
                        </td>
                        <td>{ip.InstanceID || "–"}</td>
                        <td>
                          {ip.InstanceID ? (
                            <button
                              disabled={busy}
                              onClick={() =>
                                void run(
                                  () =>
                                    api("ec2:disassociateEIP", {
                                      Arg: ip.PublicIP,
                                    }).then(() => {}),
                                  `Disassociated ${ip.PublicIP}.`,
                                )
                              }
                            >
                              Disassociate
                            </button>
                          ) : (
                            <button
                              disabled={!activeInstances.length}
                              title={
                                !activeInstances.length
                                  ? "No active instances to associate with."
                                  : undefined
                              }
                              onClick={() => {
                                setTargetId(ip.AllocationID);
                                setAttachInst(
                                  activeInstances[0]?.instanceId || "",
                                );
                                setModal("assocEIP");
                              }}
                            >
                              Associate
                            </button>
                          )}{" "}
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("ec2:releaseEIP", {
                                    Arg: ip.AllocationID,
                                  }).then(() => {}),
                                `Released ${ip.PublicIP}.`,
                              )
                            }
                          >
                            Release
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>No Elastic IPs allocated.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {extTab === "Snapshots" && (
          <>
            <div className="row">
              <h2>EBS Snapshots</h2>
              <button
                className="primary"
                disabled={!catalog?.volumes.length}
                title={
                  !catalog?.volumes.length
                    ? "Create an EBS volume first."
                    : undefined
                }
                onClick={() => {
                  setTargetId(catalog?.volumes[0]?.volumeId || "");
                  setSnapDesc("");
                  setModal("createSnap");
                }}
              >
                Create snapshot
              </button>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Snapshot ID</th>
                    <th>Volume ID</th>
                    <th>Size</th>
                    <th>State</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {extras?.snapshots?.length ? (
                    extras.snapshots.map((s) => (
                      <tr key={s.ID}>
                        <td>
                          <button className="link" onClick={() => copy(s.ID)}>
                            <code>{s.ID}</code>
                          </button>
                        </td>
                        <td>
                          <code>{s.VolumeID}</code>
                        </td>
                        <td>{s.Size} GiB</td>
                        <td>{s.State}</td>
                        <td>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("ec2:deleteSnapshot", {
                                    Arg: s.ID,
                                  }).then(() => {}),
                                `Deleted ${s.ID}.`,
                              )
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        No snapshots yet. Create one from the Volumes tab.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {extTab === "Launch Templates" && (
          <>
            <div className="row">
              <h2>Launch templates</h2>
              <button className="primary" onClick={openCreateLT}>
                Create launch template
              </button>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Template ID</th>
                    <th>Name</th>
                    <th>Default version</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {extras?.launchTemplates?.length ? (
                    extras.launchTemplates.map((lt) => (
                      <tr key={lt.ID}>
                        <td>
                          <button className="link" onClick={() => copy(lt.ID)}>
                            <code>{lt.ID}</code>
                          </button>
                        </td>
                        <td>
                          <b>{lt.Name}</b>
                        </td>
                        <td>v{lt.Default}</td>
                        <td>
                          <button
                            disabled={busy}
                            onClick={() =>
                              void run(
                                () =>
                                  api("ec2:deleteLT", { Arg: lt.ID }).then(
                                    () => {},
                                  ),
                                `Deleted template ${lt.Name}.`,
                              )
                            }
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>No launch templates.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {modal === "createENI" && (
        <Modal title="Create network interface" close={() => setModal("")}>
          <label>
            Subnet
            <select value={eniSub} onChange={(e) => setEniSub(e.target.value)}>
              {catalog?.subnets.map((s) => (
                <option key={s.subnetId} value={s.subnetId}>
                  {s.subnetId} ({s.availabilityZone})
                </option>
              ))}
            </select>
          </label>
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(
                  () => api("ec2:createENI", { Arg: eniSub }).then(() => {}),
                  "Created network interface.",
                )
              }
            >
              Create
            </button>
          </div>
        </Modal>
      )}
      {modal === "assocEIP" && (
        <Modal title="Associate Elastic IP" close={() => setModal("")}>
          <label>
            Instance
            <select
              value={attachInst}
              onChange={(e) => setAttachInst(e.target.value)}
            >
              {activeInstances.map((i) => (
                <option key={i.instanceId} value={i.instanceId}>
                  {i.name || i.instanceId} ({i.instanceId})
                </option>
              ))}
            </select>
          </label>
          <div className="tools end">
            <button onClick={() => setModal("")}>Cancel</button>
            <button
              className="primary"
              disabled={busy || !attachInst}
              onClick={() =>
                void run(
                  () =>
                    api("ec2:associateEIP", {
                      Arg: JSON.stringify({
                        allocationId: targetId,
                        instanceId: attachInst,
                      }),
                    }).then(() => {}),
                  `Associated Elastic IP with ${attachInst}.`,
                )
              }
            >
              Associate
            </button>
          </div>
        </Modal>
      )}
      {modal === "createSnap" && (
        <Modal title="Create EBS snapshot" close={() => setModal("")}>
          <div className="s3TabStack">
            <label>
              Volume
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
              >
                {catalog?.volumes.map((v) => (
                  <option key={v.volumeId} value={v.volumeId}>
                    {v.volumeId} ({v.size} GiB {v.volumeType})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Description
              <input
                value={snapDesc}
                onChange={(e) => setSnapDesc(e.target.value)}
                placeholder="Optional snapshot description"
              />
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={busy || !targetId}
                onClick={() =>
                  void run(
                    () =>
                      api("ec2:createSnapshot", {
                        Arg: JSON.stringify({
                          volumeId: targetId,
                          description: snapDesc,
                        }),
                      }).then(() => {}),
                    `Created snapshot of ${targetId}.`,
                  )
                }
              >
                Create snapshot
              </button>
            </div>
          </div>
        </Modal>
      )}
      {modal === "createLT" && (
        <Modal title="Create launch template" close={() => setModal("")}>
          <div className="s3TabStack">
            <label>
              Template name
              <input
                value={ltName}
                onChange={(e) => setLtName(e.target.value)}
                placeholder="web-template"
              />
            </label>
            <label>
              AMI
              <select
                value={ltAmi}
                onChange={(e) => {
                  const nextAmi = e.target.value;
                  setLtAmi(nextAmi);
                  const im = catalog?.images.find((x) => x.imageId === nextAmi);
                  if (im?.architecture && catalog?.instanceTypes.length) {
                    const cur = catalog.instanceTypes.find(
                      (t) => t.instanceType === ltType,
                    );
                    if (!cur || !cur.architectures.includes(im.architecture)) {
                      const match = catalog.instanceTypes.find((t) =>
                        t.architectures.includes(im.architecture),
                      );
                      if (match) setLtType(match.instanceType);
                    }
                  }
                }}
              >
                {catalog?.images.map((im) => (
                  <option key={im.imageId} value={im.imageId}>
                    {im.name} ({im.imageId})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Instance type
              {catalog?.instanceTypes.length ? (
                <select
                  value={ltType}
                  onChange={(e) => setLtType(e.target.value)}
                >
                  {catalog.instanceTypes
                    .filter((t) => {
                      const im = catalog.images.find(
                        (x) => x.imageId === ltAmi,
                      );
                      return (
                        !im?.architecture ||
                        t.architectures.includes(im.architecture)
                      );
                    })
                    .map((t) => (
                      <option key={t.instanceType} value={t.instanceType}>
                        {t.instanceType} ({t.vCpus} vCPU,{" "}
                        {Math.round((t.memoryMiB / 1024) * 10) / 10} GiB)
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  value={ltType}
                  onChange={(e) => setLtType(e.target.value)}
                />
              )}
            </label>
            <div className="tools end">
              <button onClick={() => setModal("")}>Cancel</button>
              <button
                className="primary"
                disabled={busy || !ltName.trim()}
                onClick={() =>
                  void run(
                    () =>
                      api("ec2:createLT", {
                        Arg: JSON.stringify({
                          name: ltName,
                          imageId: ltAmi,
                          instanceType: ltType,
                        }),
                      }).then(() => {}),
                    `Created launch template "${ltName}".`,
                  )
                }
              >
                Create
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
