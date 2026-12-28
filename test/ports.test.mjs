// ports.test.mjs - whose port is whose: the list all projects on a PC share, what a session in one project sees of
// the others, and what a stop may end.

import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { join } from "node:path";
import { describe, test } from "node:test";

import { project } from "./lib/project.mjs";
import { get, served } from "./lib/served.mjs";

const slashed = (path) => path.replaceAll("\\", "/");

// The list on the scratch PC of a project, which is a file in its home folder.
const listOf = (p) => ({
  read: () => JSON.parse(p.read(join("..", ".321", "ports.json"))),
  text: () => p.read(join("..", ".321", "ports.json")),
  write: (list) => p.write(join("..", ".321", "ports.json"), typeof list === "string" ? list : JSON.stringify(list)),
});

describe("the ports of all projects", { concurrency: true }, () => {
  test("a project gets its line at the first start, with the second port that goes with its first", { timeout: 30_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "First");
    const list = listOf(p);
    const starts = { [`${slashed(p.base)}/*`]: { port: port - 3, secondPort: port + 997 }, "/elsewhere/*": { port: 1, secondPort: 2 } };
    list.write({ "/gone": { port, secondPort: port + 1000 }, ...starts });
    assert.doesNotMatch(await order("status"), /list of ports/);
    assert.equal(Object.keys(list.read()).length, 3, "a look adds nothing");
    start();
    assert.doesNotMatch(await up(), /list of ports/, "a folder that's gone holds no port");
    assert.deepEqual(list.read(), { [slashed(p.root)]: { port, secondPort: port + 1000 }, ...starts });
    assert.equal(list.text().split("\n").length, 6, "a line for each");
  });

  test("a project without a server learns the next two numbers nobody has, or the ones kept for it", async () => {
    const p = await project("Plain");
    const list = listOf(p);
    const numbers = async () => (await p.engine("server")).out.match(/"port": (\d+) \}[\s\S]*"secondPort": (\d+),/).slice(1).map(Number);
    assert.deepEqual(await numbers(), [3211, 4321]);
    const other = (name) => { p.write(join("..", name, "README.md"), ""); return slashed(join(p.base, name)); };
    list.write({ [other("one")]: { port: 5321, secondPort: 6321 }, [other("two")]: { port: 5322 }, [other("three")]: { port: 9, secondPort: 6323 }, "/gone": { port: 5324, secondPort: 6324 }, [`${slashed(p.base)}/*`]: { port: 5321, secondPort: 6321 }, "/*": { port: 7000, secondPort: 8000 } });
    assert.deepEqual(await numbers(), [5324, 6324]);
    list.write({ ...list.read(), [slashed(p.root)]: { port: 3217, secondPort: 4327 } });
    assert.deepEqual(await numbers(), [3217, 4327]);
  });

  test("a port that isn't the one on the list is said, and stops nothing", { timeout: 30_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Differs");
    const list = listOf(p);
    list.write({ [slashed(p.root)]: { port: 3214, secondPort: 4324 } });
    const { ended } = start();
    assert.match(await up(), new RegExp(`^Differs: running at [^\\n]*\\nThis PC's list of ports has 3214 and 4324 for this project, and AIDOCS/_index.json has ${port}\\. `));
    list.write({ [slashed(p.base)]: { port: 1, secondPort: port } });
    assert.match(await order("status"), new RegExp(`\\nThis PC's list of ports has ${port} for another project\\. The next two nobody has are 3211 and 4321\\n`));
    list.write("{ damaged");
    assert.match(await order("status"), /^Differs: running at [^\n]*\n[^\n]*ports\.json is damaged, /);
    assert.match(await order("stop"), /^Differs: stopped /);
    assert.equal(await ended, 0);
    start();
    await up();
    assert.equal(list.text(), "{ damaged", "nobody writes over it");
  });

  test("`ports` shows every project with its server, and a local one without its name", { timeout: 30_000 }, async (t) => {
    const site = await served(t, "Site", { behind: true });
    const hidden = await served(t, "Hidden", { with: site.p });
    hidden.p.registry((index) => { index.privacy = "local"; });
    const plain = await project("Plain");
    const list = listOf(site.p);
    list.write({ "/gone": { port: 10 }, [slashed(plain.root)]: { port: 9 }, [slashed(site.p.root)]: { port: 7, secondPort: 8 }, [slashed(hidden.p.root)]: { port: hidden.port }, "/new/*": { port: 5321, secondPort: 6321 } });
    hidden.start();
    await hidden.up();
    const { code, out } = await site.p.engine("server", "ports");
    assert.equal(code, 0);
    assert.match(out, new RegExp(`^7  8  Site +not running\\. It's still set up on ${site.port}\\n9 +Plain +no server in its registry\\n${hidden.port} +a local project +running at http://localhost:${hidden.port}, started from a terminal, [^\\n]*\\n\\nThe list is \\S+ports\\.json\\. [^\\n]*\\nNew ones in /new start at 5321 and 6321\\.\\n$`));
    assert.match((await hidden.p.engine("server", "ports")).out, new RegExp(`\\n${hidden.port} +Hidden +running at `), "at home it has one");
    // Whatever a session in another project can ask, the name stays out of it.
    site.p.registry((index) => { index.server = { run: "node web.mjs", port: hidden.port }; });
    const seen = [];
    for (const word of ["status", "start", "stop", "restart"]) seen.push((await site.p.engine("server", word)).out);
    assert.match(seen[0], new RegExp(`^Port ${hidden.port} belongs to a local project\\. Give this project one of its own\\n`));
    await hidden.order("stop");
    const stray = spawn(process.execPath, [hidden.p.at("web.mjs")], { cwd: hidden.p.root, stdio: "ignore" });
    const strayEnded = new Promise((done) => stray.on("close", done));
    try {
      while (await get(hidden.port) === null) await new Promise((next) => setTimeout(next, 100));
      for (const word of ["status", "start", "stop", "restart"]) seen.push((await site.p.engine("server", word)).out);
    } finally { stray.kill(); await strayEnded; }
    assert.match(seen.at(-1), new RegExp(`^Site: port ${hidden.port} is taken by something else: process ${stray.pid}, node(\\.exe)?\\n`));
    hidden.p.write("AIDOCS/_index.json", "<<<<<<< a merge");
    seen.push((await site.p.engine("server", "ports")).out);
    assert.match(seen.at(-1), new RegExp(`\\n${hidden.port} +a local project +`));
    assert.doesNotMatch(seen.join(""), /Hidden/);
  });

  test("a server somebody started on the side is named, and a stop ends it with the watcher above it", { timeout: 40_000 }, async (t) => {
    const { p, port, order } = await served(t, "Side");
    const watcher = spawn(process.execPath, ["--watch", p.at("web.mjs")], { cwd: p.root, stdio: "ignore" });
    t.after(() => watcher.kill());
    const ended = new Promise((done) => watcher.on("close", done));
    while (await get(port) === null) await new Promise((next) => setTimeout(next, 100));
    for (const word of ["status", "start", "restart"]) {
      const { code, out } = await p.engine("server", word);
      assert.equal(code, 1, word);
      assert.match(out, new RegExp(`^Side: port ${port} is taken by a server of this project that nobody keeps: process \\d+, .*web\\.mjs.*\\. \`server stop\` ends it\\n`), word);
    }
    const { code, out } = await p.engine("server", "stop");
    assert.equal(code, 0);
    assert.match(out, /^Side: ended what nobody kept, process \d+, .*web\.mjs/);
    await ended;
    assert.equal(await get(port), null);
    assert.match(await order("stop"), /^Side: not running\n$/);
  });

  test("a server started by a short path is this project's when the script is, and the log says who ended it", { timeout: 40_000 }, async (t) => {
    const { p, port, start, order, up } = await served(t, "Short");
    Object.assign(p.env, { CLAUDECODE: "1", CLAUDE_CODE_SESSION_ID: "0123abcd-4567-89ab-cdef-0123456789ab" });
    const answers = async () => { while (await get(port) === null) await new Promise((next) => setTimeout(next, 100)); };
    const aside = (folder, ...args) => { const it = spawn(process.execPath, args, { cwd: folder, stdio: "ignore" }); return { it, ended: new Promise((done) => it.on("close", done)) }; };
    const watcher = aside(p.root, "--watch", "web.mjs");
    t.after(() => watcher.it.kill());
    await answers();
    assert.match(await order("stop"), /^Short: ended what nobody kept, process \d+, .*web\.mjs/);
    await watcher.ended;
    assert.equal(await get(port), null);
    assert.match(await order("status"), /^Short: not running\. Last in its log: ended what nobody kept by Claude in session 0123abcd, \d{4}-[^\n]*\n$/);
    start();
    await up();
    assert.match(await order("stop"), /^Short: stopped by Claude in session 0123abcd, /);
    // Another project's, which is none of this one's scripts.
    const elsewhere = await project("Elsewhere");
    elsewhere.write("other.mjs", p.read("web.mjs"));
    const other = aside(elsewhere.root, "other.mjs");
    try {
      await answers();
      assert.match(await order("stop"), new RegExp(`^Short: port ${port} is taken by something else: process \\d+, node(\\.exe)?\\. It stays\\n$`));
    } finally { other.it.kill(); await other.ended; }
  });

  test("a script that started the server on the side outlives the stop it asks for", { timeout: 30_000 }, async (t) => {
    const { p, port } = await served(t, "Script");
    p.write("try.mjs", `import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";
spawn(process.execPath, [join(import.meta.dirname, "web.mjs")], { stdio: "ignore" });
while (!await fetch("http://localhost:${port}").catch(() => null)) await new Promise((next) => setTimeout(next, 100));
const { stdout } = spawnSync(process.execPath, [join(import.meta.dirname, "AIDOCS/tools/engine.mjs"), "server", "stop"], { encoding: "utf8" });
console.log("still here:", stdout);
`);
    const out = await new Promise((done) => execFile(process.execPath, [p.at("try.mjs")], { cwd: p.root, env: { ...process.env, ...p.env } }, (_, text) => done(text)));
    assert.match(out, /^still here: Script: ended what nobody kept, process \d+, .*web\.mjs/);
    assert.equal(await get(port), null);
  });

  test("a program that only names this project's folder is left alone", { timeout: 30_000 }, async (t) => {
    const { p, port } = await served(t, "Named");
    const elsewhere = await project("Elsewhere");
    elsewhere.write("web.mjs", p.read("web.mjs"));
    const other = spawn(process.execPath, [elsewhere.at("web.mjs"), p.root, p.at("web.mjs")], { cwd: p.root, stdio: "ignore" });
    const ended = new Promise((done) => other.on("close", done));
    try {
      while (await get(port) === null) await new Promise((next) => setTimeout(next, 100));
      const { code, out } = await p.engine("server", "stop");
      assert.equal(code, 1);
      assert.match(out, new RegExp(`^Named: port ${port} is taken by something else: process ${other.pid}, .*\\. It stays\\n$`));
      assert.notEqual(await get(port), null);
    } finally { other.kill(); await ended; }
  });
});
