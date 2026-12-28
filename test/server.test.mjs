// server.test.mjs - the dev server's keeper: what anyone can see of it and do to it from outside, and that
// nothing it started is left behind.

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { describe, test } from "node:test";

import { pathAsName } from "../AIDOCS/tools/lib/paths.mjs";
import { project } from "./lib/project.mjs";
import { freePort, get, served } from "./lib/served.mjs";

const isAlive = (pid) => { try { return process.kill(pid, 0); } catch { return false; } };
const powershell = (script, env = process.env) => execFileSync("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", windowsHide: true, env });
// Starts the server in a terminal of its own that nobody sees, and gives its process.
const terminal = (p) => Number(powershell(`(Start-Process -PassThru -WindowStyle Hidden -WorkingDirectory '${p.root}' -FilePath '${process.execPath}' -ArgumentList 'AIDOCS/tools/engine.mjs','server','start').Id`, { ...process.env, ...p.env, CLAUDECODE: "" }));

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
    assert.match(await order("log"), /\[server\] running at [^\n]* from a terminal, [^\n]*\n(asked\n)+\[server\] stopped by Claude, [\s\S]*\nasked\n\nAll of it is in \S+\.log\n$/);
    assert.match(await order("stop"), /^Served: stopped by Claude, /);
    assert.deepEqual([await ended, await get(port)], [0, null]);
    assert.match(await order("status"), /^Served: not running\. Last in its log: stopped by Claude, [^\n]*\n$/);
    assert.ok(!p.has("TEMP"), "a server that watches the project would start over at every line of a log in it");
  });

  test("without a terminal a start comes back once the server answers, and the server ends with the session that started it", { timeout: 40_000 }, async (t) => {
    const { p, port, order, down } = await served(t, "Aside");
    const session = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    t.after(() => session.kill());
    Object.assign(p.env, { CLAUDECODE: "1", CLAUDE_PID: String(session.pid) });
    for (const word of ["start", "restart"]) {
      const { code, out } = await p.engine("server", word);
      assert.equal(code, 0, word);
      assert.match(out, /^Aside: running at \S+, started by Claude, [^\n]*\n$/, word);
      assert.equal(await get(port), "1", word);
      assert.match(await order(word === "start" ? "stop" : "status"), /^Aside: (stopped|running)/, word);
    }
    session.kill();
    assert.match(await down(), /^Aside: not running\. Last in its log: ended with the session that started it, /);
    p.write("web.mjs", 'throw new Error("no such setting");\n');
    const { code, out } = await p.engine("server", "start");
    assert.equal(code, 1);
    assert.match(out, /^Aside: ended by itself with code 1, [^\n]*\nThe log ends with:\n[\s\S]*no such setting/);
  });

  test("a restart right after a crash lasts, and so does a server whose session was over before it started", { timeout: 40_000 }, async (t) => {
    const { p, port, order } = await served(t, "Lasts");
    const gone = spawn(process.execPath, ["-e", ""], { stdio: "ignore" });
    await new Promise((done) => gone.on("close", done));
    p.env.CLAUDE_PID = String(gone.pid);
    assert.match(await order("start"), /^Lasts: running at /);
    await get(port, "crash");
    assert.match(await order("restart"), /^Lasts: running at /);
    await new Promise((next) => setTimeout(next, 6000));
    assert.notEqual(await get(port), null);
    assert.match(await order("status"), /^Lasts: running at /);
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

  test("a restart that fails shows what the server said last, and the log of the start before is kept", { timeout: 30_000 }, async (t) => {
    const { p, start, order, up } = await served(t, "Broken");
    const { ended } = start();
    await up();
    p.write("web.mjs", 'throw new Error("no such setting");\n');
    const { code, out } = await p.engine("server", "restart");
    assert.equal(code, 1);
    assert.match(out, /^Broken: ended by itself with code 1, [^\n]*\nThe log ends with:\n[\s\S]*no such setting/);
    await ended;
    assert.equal(await start().ended, 1);
    const [, folder, before] = (await order("log")).match(/^\[server\] starting [\s\S]*\n\nAll of it is in (.+)[\\/][^\\/]+\.log, and the log of the start before in \1[\\/]([^\\/]+\.before\.log)\n$/);
    assert.match(readFileSync(join(folder, before), "utf8"), /^\[server\] starting [^\n]*\n\[server\] running at /);
  });

  test("what runs behind the site has a port of its own, and both have to be free, open and closed again", { timeout: 30_000 }, async (t) => {
    const { port, secondPort, start, order, up } = await served(t, "Pair", { behind: true });
    const other = createServer((_, r) => r.end("mine"));
    await new Promise((ready) => other.listen(secondPort, "localhost", ready));
    assert.match(await order("start"), new RegExp(`^Pair: port ${secondPort} is taken by something else: process ${process.pid}, `));
    other.closeAllConnections();
    await new Promise((closed) => other.close(closed));
    const { ended } = start();
    assert.match(await up(), new RegExp(`^Pair: running at http://localhost:${port}, with ${secondPort} behind it, started `));
    assert.deepEqual([await get(port), await get(secondPort)], ["1", "2"]);
    // As when a watcher is still there and the server under it went down.
    await get(secondPort, "close");
    assert.match(await order("status"), new RegExp(`^Pair: running at [^\\n]*\\nNo answer on port ${secondPort} within 5 seconds, `));
    assert.match(await order("stop"), /^Pair: stopped /);
    assert.deepEqual([await ended, await get(port), await get(secondPort)], [0, null, null]);
  });

  test("a server that takes a connection and says nothing isn't taken for one that works", { timeout: 40_000 }, async (t) => {
    const { p, port, start, up } = await served(t, "Silent");
    p.write("web.mjs", `import { createServer } from "node:net";\ncreateServer(() => {}).listen(${port}, "localhost");\n`);
    start();
    await up();
    const { code, out } = await p.engine("server", "status");
    assert.equal(code, 1);
    assert.match(out, new RegExp(`^Silent: running at [^\n]*\nNo answer on port ${port} within 5 seconds, `));
  });

  test("a project can name the address that says its server is alive, where asking for a page is heavy", { timeout: 40_000 }, async (t) => {
    const { p, port, start, up } = await served(t, "Heavy");
    p.write("web.mjs", `import { createServer } from "node:http";\ncreateServer((q, r) => { if (q.url === "/status") r.end("fine"); }).listen(${port}, "localhost");\n`);
    p.registry((index) => { index.server.healthPath = "/status"; });
    start();
    await up();
    const { code, out } = await p.engine("server", "status");
    assert.equal(code, 0, out);
    assert.match(out, /^Heavy: running at [^\n]*\n$/);
  });

  test("a script of the project runs before each end of its server, and never holds it up for long", { timeout: 40_000 }, async (t) => {
    const { p, port, order, down } = await served(t, "Finishes");
    const session = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
    t.after(() => session.kill());
    Object.assign(p.env, { CLAUDECODE: "1", CLAUDE_PID: String(session.pid) });
    // It says whether the server was still there.
    p.write("finish.mjs", `import { appendFileSync } from "node:fs";\nappendFileSync("ends.txt", await fetch("http://localhost:${port}/last").then(() => "up\\n", () => "down\\n"));\nconsole.log("the last word");\n`);
    p.write("hang.mjs", "setTimeout(() => {}, 60_000);\n");
    p.registry((index) => { index.server.beforeStop = "finish.mjs"; });
    const ends = () => (p.has("ends.txt") ? p.read("ends.txt") : "");
    await order("start");
    assert.match(await order("restart"), /^Finishes: running at /);
    assert.equal(ends(), "up\n");
    assert.match(await order("log"), /\nthe last word\n(asked\n)?\[server\] stopped by Claude, /);
    await order("stop");
    assert.equal(ends(), "up\nup\n");
    await order("start");
    session.kill();
    await down();
    assert.equal(ends(), "up\nup\nup\n");
    p.env.CLAUDE_PID = "";
    p.registry((index) => { index.server.beforeStop = "hang.mjs"; });
    await order("start");
    const began = Date.now();
    assert.match(await order("stop"), /^Finishes: stopped /);
    assert.ok(Date.now() - began < 9000, `it took ${Date.now() - began} ms`);
    assert.equal(await get(port), null);
    assert.match(await order("log"), /\[server\] hang\.mjs: [^\n]*ETIMEDOUT\n/);
  });

  test("after its port changed in the registry, a server that still runs on the old one is found and stopped", { timeout: 30_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Changed");
    const { ended } = start();
    await up();
    const next = await freePort();
    p.registry((index) => { index.server.port = next; });
    for (const word of ["status", "start", "restart"]) {
      const { code, out } = await p.engine("server", word);
      assert.equal(code, 1, word);
      assert.match(out, new RegExp(`^Changed: running at http://localhost:${port}, [^\n]*\nThat's port ${port}, and AIDOCS/_index.json has ${next} now\\. `), word);
    }
    assert.match(await order("stop"), /^Changed: stopped /);
    assert.deepEqual([await ended, await get(port)], [0, null]);
  });

  test("a keeper from before an update says so", { timeout: 30_000 }, async (t) => {
    const { p, start, order, up } = await served(t, "Older");
    start();
    assert.doesNotMatch(await up(), /newer scripts/);
    p.write("AIDOCS/tools/lib/keeper.mjs", `${p.read("AIDOCS/tools/lib/keeper.mjs")}// newer\n`);
    assert.match(await order("status"), /^Older: running at [^\n]*\nAn update brought newer scripts since this one started\. `server stop` ends it, /);
  });

  const noWindow = process.platform === "win32" ? false : "only Windows opens a terminal for a test without showing a window";
  test("a start in a terminal takes over from a keeper that has none, or whose terminal is gone, and waits there after a stop", { timeout: 60_000, skip: noWindow }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Moves");
    const { ended } = start();
    await up();
    assert.equal(await get(port), "1");
    const terminals = [terminal(p)];
    try {
      assert.equal(await ended, 0, "the one without a terminal leaves");
      assert.match(await up(), /^Moves: running at \S+, started from a terminal, /);
      assert.equal(await get(port), "1", "it's a new server");
      assert.match(await order("stop"), /^Moves: stopped /);
      assert.match(await order("status"), /^Moves: stopped /, "the keeper is still there");
      assert.match(await order("start"), /^Moves: running at /);
      assert.equal(await get(port), "1");
      // As after a crash of VS Code: the console is gone, and what ran in it isn't.
      powershell(`Get-CimInstance Win32_Process -Filter "ParentProcessId=${terminals[0]} AND Name='conhost.exe'" | ForEach-Object { Stop-Process -Force -Id $_.ProcessId }`);
      assert.equal(await get(port), "2");
      terminals.push(terminal(p));
      for (let i = 0; i < 50 && isAlive(terminals[0]); i += 1) await new Promise((next) => setTimeout(next, 100));
      assert.match(await up(), /^Moves: running at \S+, started from a terminal, /);
      assert.deepEqual([await get(port), terminals.map(isAlive)], ["1", [false, true]], "the next terminal has it");
      assert.match(await order("stop"), /^Moves: stopped [^\n]*\d\n$/);
    } finally { for (const one of terminals) if (isAlive(one)) process.kill(one); }
  });

  test("another program on the port is named and left alone, and a project without a server learns what to add", { timeout: 30_000 }, async (t) => {
    const { p, port, order } = await served(t, "Taken");
    const other = createServer((_, r) => r.end("mine")).listen(port, "localhost");
    try {
      for (const word of ["start", "stop", "restart", "status"]) assert.match(await order(word), /^Taken: port \d+ is taken by something else: process \d+, .*node/, word);
      assert.equal(await get(port), "mine");
    } finally { other.closeAllConnections(); other.close(); }
    p.registry((index) => { delete index.server; });
    const { code, out } = await p.engine("server", "start");
    assert.equal(code, 1);
    assert.match(out, /No dev server is set up here[\s\S]*"server": \{ "run": [\s\S]*"runOn": "folderOpen"[\s\S]*ignored: \["\*\*\/TEMP\/\*\*"\]/);
    assert.match((await p.engine("server", "status", "now")).out, /^server takes one of start, stop, restart, status, log, ports, so nothing ran: status now/);
  });
});
