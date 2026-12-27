// server.test.mjs - the dev server's keeper: what anyone can see of it and do to it from outside, and that
// nothing it started is left behind.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { describe, test } from "node:test";

import { pathAsName } from "../AIDOCS/tools/lib/paths.mjs";
import { project } from "./lib/project.mjs";

// A port nobody has right now.
const freePort = () => new Promise((done) => { const s = createServer().listen(0, "localhost", () => { const { port } = s.address(); s.close(() => done(port)); }); });
const get = async (port, path = "") => { try { return await (await fetch(`http://localhost:${port}/${path}`)).text(); } catch { return null; } };

// A project whose server says how often it was asked, and goes down on /crash.
async function served(t, name) {
  // Named before the project's own cleanup, since Windows can't delete a folder a server runs in.
  t.after(() => p.engine("server", "stop"));
  const port = await freePort();
  const p = await project(name);
  p.write("web.mjs", `import { createServer } from "node:http";\nlet n = 0;\ncreateServer((q, r) => { if (q.url === "/crash") process.exit(7); n += 1; console.log("\\u001b[32masked\\u001b[39m"); r.end(String(n)); }).listen(${port}, "localhost");\n`);
  p.registry((index) => { index.server = { run: "node web.mjs", port }; });
  // Runs the keeper and gives its exit code, once it has ended.
  const start = () => {
    const keeper = spawn(process.execPath, [p.at("AIDOCS/tools/engine.mjs"), "server", "start"], { cwd: p.root, env: { ...process.env, ...p.env, CLAUDECODE: "" }, stdio: "ignore" });
    return { ended: new Promise((done) => keeper.on("close", done)) };
  };
  const order = async (word) => (await p.engine("server", word)).out;
  // How things are, once the keeper has seen the server answer. The status names other projects' servers too.
  const up = async () => {
    for (let i = 0; i < 50; i += 1) {
      const said = await order("status");
      if (said.startsWith(`${name}: running at`)) return said;
      await new Promise((next) => setTimeout(next, 100));
    }
    return "it never ran";
  };
  return { p, port, start, order, up };
}

// They mostly wait, so they wait together.
describe("the dev server", { concurrency: true }, () => {
  test("the server can be seen, restarted and stopped from another process, and leaves nothing behind", { timeout: 30_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Served");
    p.env.CLAUDECODE = "1";
    assert.match(await order("status"), /^Served: not running\n/);
    const { ended } = start();
    assert.match(await up(), new RegExp(`^Served: running at http://localhost:${port}, started from a terminal, \\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d\\n`));
    assert.match(await order("start"), /started from a terminal/, "a second start changes nothing");
    assert.deepEqual([await get(port), await get(port)], ["1", "2"]);
    assert.match(await order("restart"), /^Served: running at \S+, started by Claude, /);
    assert.equal(await get(port), "1", "it's a new one");
    // A second copy of the project, on the same port, can look and nothing more.
    const twin = await project("Served");
    twin.registry((index) => { index.server = { run: "node web.mjs", port }; });
    Object.assign(twin.env, { HOME: p.env.HOME, USERPROFILE: p.env.USERPROFILE });
    assert.match((await twin.engine("server", "log")).out, /^Served: there's no log yet\n$/);
    for (const word of ["start", "stop", "restart", "status"]) {
      const { code, out } = await twin.engine("server", word);
      assert.equal(code, 1, word);
      assert.match(out, new RegExp(`^Port ${port} belongs to Served, in `), word);
    }
    assert.equal(await get(port), "2");
    // VS Code writes the drive as c:, and another shell may say C:.
    if (process.platform === "win32") {
      const other = p.root.replace(/^[A-Za-z]/, (drive) => (drive === drive.toLowerCase() ? drive.toUpperCase() : drive.toLowerCase()));
      assert.match(execFileSync(process.execPath, [join(other, "AIDOCS/tools/engine.mjs"), "server", "status"], { cwd: other, env: { ...process.env, ...p.env }, encoding: "utf8" }), /^Served: running at /);
    }
    assert.match(await order("log"), /\[server\] running at [^\n]* from a terminal, [^\n]*\n(asked\n)+\[server\] stopped by Claude, [\s\S]*\nasked\n$/);
    assert.match(await order("stop"), /^Served: stopped by Claude, /);
    assert.deepEqual([await ended, await get(port)], [0, null]);
    assert.match(await order("status"), /^Served: not running\n/);
    const { code, out } = await p.engine("server", "restart");
    assert.deepEqual([code, out], [1, "Served: not running, so there's nothing to restart. `server start` starts it, and keeps its terminal\n"]);
    assert.ok(!p.has("TEMP"), "a server that watches the project would start over at every line of a log in it");
  });

  test("two starts at the same moment make one server", { timeout: 30_000 }, async (t) => {
    const { port, start, order, up } = await served(t, "Both");
    const ended = [start(), start()].map((one) => one.ended);
    assert.match(await up(), /^Both: running at/);
    assert.equal(await get(port), "1");
    await Promise.race(ended);
    assert.match(await order("log"), /^\[server\] starting from a terminal, /, "the one that came second leaves the log alone");
    assert.match(await order("stop"), /^Both: stopped /);
    await Promise.all(ended);
    assert.equal(await get(port), null);
  });

  test("a log that can't be written stops nothing", { timeout: 30_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Mute");
    mkdirSync(join(p.base, ".321", `server-${pathAsName(p.root)}.log`), { recursive: true });
    const { ended } = start();
    assert.match(await up(), /^Mute: running at/);
    assert.match(await order("log"), /^Mute: there's no log yet\n$/);
    await order("stop");
    assert.deepEqual([await ended, await get(port)], [0, null]);
  });

  test("a stop that didn't free the port says so, and a restart doesn't pass for one", { timeout: 40_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Stubborn");
    const wellBehaved = p.read("web.mjs");
    t.after(() => get(port, "crash"));
    // What answers was started by something that's gone by then, so ending what the keeper started doesn't reach it.
    p.write("web.mjs", `import { spawn } from "node:child_process";
  import { createServer } from "node:http";
  const next = { first: "middle", middle: "last" }[process.argv[2] ?? "first"];
  if (next) spawn(process.execPath, ["web.mjs", next], { detached: true, stdio: "ignore" }).unref();
  if (next === "middle") setInterval(() => {}, 1000);
  if (!next) createServer((q, r) => { if (q.url === "/crash") process.exit(); r.end("1"); }).listen(${port}, "localhost");
  `);
    p.env.CLAUDECODE = "1";
    const { ended } = start();
    assert.match(await up(), /^Stubborn: running at/);
    const { code, out } = await p.engine("server", "restart");
    assert.equal(code, 1);
    assert.match(out, new RegExp(`^Stubborn: not started by Claude, since something else answers on port ${port}, `));
    assert.match(await order("log"), new RegExp(`\n\\[server\\] stopped by Claude, but something still answers on port ${port}, `));
    await get(port, "crash");
    p.write("web.mjs", wellBehaved);
    assert.match(await order("start"), /^Stubborn: running at \S+, started by Claude, /);
    await order("stop");
    assert.deepEqual([await ended, await get(port)], [0, null]);
  });

  test("a server that goes down by itself ends its keeper with the same code, and the log says so", { timeout: 30_000 }, async (t) => {
    const { port, start, order, up } = await served(t, "Crashes");
    const { ended } = start();
    await up();
    await get(port, "crash");
    assert.equal(await ended, 7);
    assert.match(await order("log"), /\[server\] ended by itself with code 7, /);
  });

  test("another program on the port is named and left alone, and a project without a server learns what to add", { timeout: 30_000 }, async (t) => {
    const { p, port, order } = await served(t, "Taken");
    const other = createServer((_, r) => r.end("mine")).listen(port, "localhost");
    try {
      for (const word of ["start", "stop", "restart", "status"]) assert.match(await order(word), /^Taken: something else answers on port \d+\./, word);
      assert.equal(await get(port), "mine");
    } finally { other.closeAllConnections(); other.close(); }
    p.registry((index) => { delete index.server; });
    const { code, out } = await p.engine("server", "start");
    assert.equal(code, 1);
    assert.match(out, /No dev server is set up here[\s\S]*"server": \{ "run": [\s\S]*"runOn": "folderOpen"/);
    assert.match((await p.engine("server", "status", "now")).out, /^server takes one of start, stop, restart, status, log, so nothing ran: status now/);
  });
});
