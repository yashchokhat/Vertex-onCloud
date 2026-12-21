import test from "node:test";
import assert from "node:assert/strict";
import { fadeDuration, gate, newer } from "../desktop/frontend/src/gate.ts";
import { readFileSync } from "node:fs";

for (const elapsed of [0, 500, 1800]) {
  test("minimum visible time, checks taking " + elapsed + "ms", (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    t.mock.method(performance, "now", () => elapsed);
    let opened = 0;
    const handle = gate(
      0,
      false,
      () => opened++,
      () => assert.fail(),
      assert.fail,
    );
    handle.ready();
    handle.ready();
    if (elapsed < 1200) {
      t.mock.timers.tick(1199 - elapsed);
      assert.equal(opened, 0);
    }
    t.mock.timers.tick(1);
    assert.equal(opened, 1);
    t.mock.timers.tick(15000);
  });
}
test("preview stays ready until Continue", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let visible = false,
    waiting = false;
  let resume: (() => void) | undefined;
  const show = () => {
    visible = true;
  };
  const handle = gate(
    performance.now(),
    true,
    show,
    (next) => {
      resume = next;
      waiting = true;
    },
    assert.fail,
  );
  handle.ready();
  t.mock.timers.tick(30000);
  assert.equal(waiting, true);
  assert.equal(visible, false);
  assert.ok(resume);
  resume();
  assert.equal(visible, true);
});
test("timeout ignores late completion", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let errors = 0;
  const handle = gate(
    0,
    false,
    assert.fail,
    () => assert.fail(),
    () => errors++,
  );
  t.mock.timers.tick(10000);
  handle.ready();
  t.mock.timers.tick(20000);
  assert.equal(errors, 1);
});
test("ignore stale progress on retry", () => {
  const current = { attempt: 2, step: 2, error: "" };
  assert.ok(!newer({ ...current, attempt: 1, step: 3 }, current));
  assert.ok(!newer({ ...current, step: 1 }, current));
  assert.ok(newer({ ...current, step: 3 }, current));
});
test("reduced motion disables animation and fade", () => {
  assert.equal(fadeDuration(true), 0);
  assert.equal(fadeDuration(false), 180);
  assert.match(
    readFileSync("desktop/frontend/index.html", "utf8"),
    /prefers-reduced-motion:\s*reduce[^@]+animation:\s*none/,
  );
});
test("splash uses original vertex logo and neon loading gif", async () => {
  const { createHash } = await import("node:crypto");
  const logoBytes = readFileSync("desktop/frontend/public/vertex.png");
  assert.equal(
    createHash("sha256").update(logoBytes).digest("hex"),
    "6dce93c5f56f614b642fbae57f9494f045afbc9e6535b04d66067ccddab682b6",
  );
  const html = readFileSync("desktop/frontend/index.html", "utf8");
  assert.match(html, /src="\.\/vertex-loading\.gif"/);
  assert.match(html, /src="\.\/vertex\.png"/);
  assert.match(html, /contextmenu/);
  assert.match(html, /dragstart/);
});
