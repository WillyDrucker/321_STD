// server.test.mjs - the dev server's keeper: what anyone can see of it and do to it from outside, and that
// nothing it started is left behind.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { test } from "node:test";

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
  // How things are, once the keeper has seen the server answer.
  const up = async () => {
    for (let i = 0; i < 50; i += 1) {
      const said = await order("status");
      if (said.includes("running at")) return said;
      await new Promise((next) => setTimeout(next, 100));
    }
    return "it never ran";
  };
  return { p, port, start, order, up };
}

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
  // A second project on the same port can look, and nothing more.
  const twin = await project("Twin");
  twin.registry((index) => { index.server = { run: "node web.mjs", port }; });
  for (const word of ["start", "stop", "restart", "status"]) assert.match((await twin.engine("server", word)).out, new RegExp(`^Port ${port} belongs to Served, in `), word);
  assert.equal(await get(port), "2");
  assert.match(await order("log"), /\[server\] running at [^\n]* from a terminal, [^\n]*\n(asked\n)+\[server\] stopped by Claude, [\s\S]*\nasked\n$/);
  assert.match(await order("stop"), /^Served: stopped by Claude, /);
  assert.deepEqual([await ended, await get(port)], [0, null]);
  assert.match(await order("status"), /^Served: not running\n/);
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
