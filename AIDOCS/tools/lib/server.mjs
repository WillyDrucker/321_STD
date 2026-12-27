// server.mjs - the project's dev server, backing the `server` command. A keeper runs it in the terminal that
// started it, which is VS Code's when the project opens, and takes orders on a local pipe named after the
// port. So anyone can look at it, stop it or restart it, and that terminal shows who did what.

import { Buffer } from "node:buffer";
import { spawn, spawnSync } from "node:child_process";
import { closeSync, createWriteStream, fstatSync, mkdirSync, openSync, readdirSync, readSync, rmSync } from "node:fs";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";

import { isFile, isSamePlace, pathAsName, PC_FOLDER, REGISTRY, ROOT } from "./paths.mjs";
import { localTime } from "./text.mjs";

export const ORDERS = ["start", "stop", "restart", "status", "log"];

const LOG_LINES = 50;
const LOG_BYTES = 1 << 16;
const READY_MS = 60_000;
const FREE_MS = 10_000;
const LOOK_MS = 2_000;

const WINDOWS = process.platform === "win32";
const PIPES = WINDOWS ? "\\\\.\\pipe\\" : `${PC_FOLDER}/`;
const PIPE = "321-server-";
const pipeOf = (port) => `${PIPES}${PIPE}${port}`;
// Outside the project, since a server that watches all of it would start over at every line. Named after the
// folder, so two copies of a project never share one.
const LOG = join(PC_FOLDER, `server-${pathAsName(ROOT)}.log`);

const HOW = `No dev server is set up here, and a project without one is fine as it is. If this one has a server, add these
two, and then start it with this command, so nobody loses sight of it. Whatever else starts one here, such as an
old .vscode/launch.json, goes.

In ${REGISTRY}, what runs it, and a port no other project has:

  "server": { "run": "pnpm dev", "port": 3211 }

In .vscode/tasks.json, a task that starts it when the project opens. It belongs in git, so where .gitignore has
.vscode/, make that .vscode/* with !.vscode/tasks.json below it:

  { "label": "Dev server", "type": "shell", "command": "node AIDOCS/tools/engine.mjs server start",
    "isBackground": true, "problemMatcher": [], "presentation": { "reveal": "always", "panel": "dedicated" },
    "runOptions": { "runOn": "folderOpen" } }`;

const who = () => (process.env.CLAUDECODE ? "by Claude" : "from a terminal");

// Whether anything takes a connection on the port.
const answers = (port) => new Promise((done) => {
  const socket = connect({ port, host: "localhost" });
  const say = (yes) => { socket.destroy(); done(yes); };
  socket.setTimeout(1000, () => say(false)).on("connect", () => say(true)).on("error", () => say(false));
});

async function until(met, ms) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await met()) return true;
    await new Promise((next) => setTimeout(next, 200));
  }
  return false;
}

// What the keeper on a port says to an order, or null when there's none. It takes orders only from its own
// project, and `look` from any.
const ask = (port, order, ms = 2 * READY_MS) => new Promise((done) => {
  let said = "";
  const pipe = connect(pipeOf(port), () => pipe.write(`${JSON.stringify({ order, from: who(), root: ROOT })}\n`));
  pipe.setTimeout(ms, () => pipe.destroy()).setEncoding("utf8").on("data", (text) => { said += text; }).on("error", () => done(null)).on("close", () => done(said.trim() || null));
});

// The pipe a keeper takes orders on. There's one for each port, so of two that start at once, one fails here.
async function openPipe(port) {
  const pipe = createServer();
  const listen = () => new Promise((ready, failed) => pipe.once("error", failed).listen(pipeOf(port), ready));
  mkdirSync(PC_FOLDER, { recursive: true });
  try { await listen(); } catch (e) {
    // Outside Windows, a keeper that was killed leaves its pipe behind.
    if (WINDOWS || e.code !== "EADDRINUSE" || await ask(port, "look", LOOK_MS) !== null) throw e;
    rmSync(pipeOf(port), { force: true });
    await listen();
  }
  return pipe;
}

// Runs the server until it's told to end. In a terminal it outlives a stop, so the next start is there too.
async function keep(name, { run, port }) {
  const watched = process.stdout.isTTY === true;
  const orders = await openPipe(port);
  // The server goes on without a log that can't be written.
  const log = createWriteStream(LOG).on("error", () => {});
  const show = (text) => { process.stdout.write(text); log.write(stripVTControlCharacters(text)); };
  let child = null;
  let state = "starting";
  const now = (text) => { state = `${text}, ${localTime(Date.now())}`; show(`[server] ${state}\n`); };

  function kill() {
    const pid = child?.pid;
    child = null;
    if (!pid) return;
    if (WINDOWS) spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
    else try { process.kill(-pid, "SIGTERM"); } catch { /* it's gone already */ }
  }
  const end = (code) => { kill(); log.end(() => process.exit(code)); };

  async function start(from) {
    if (await answers(port)) { now(`not started ${from}, since something else answers on port ${port}`); return; }
    // It runs the same whoever starts it, since some servers act differently under an AI.
    const env = { ...process.env, CLAUDECODE: undefined, ...(watched ? { FORCE_COLOR: "1" } : {}) };
    const mine = spawn(run, { cwd: ROOT, env, shell: true, stdio: [watched ? "inherit" : "ignore", "pipe", "pipe"], windowsHide: !watched, detached: !WINDOWS });
    child = mine;
    for (const stream of [mine.stdout, mine.stderr]) stream.setEncoding("utf8").on("data", show);
    mine.on("close", (code) => {
      if (child !== mine) return;
      child = null;
      now(`ended by itself with code ${code}`);
      if (!watched) end(code ?? 1);
    });
    now(`starting ${from}`);
    const up = await until(async () => child !== mine || await answers(port), READY_MS);
    if (child === mine) now(up ? `running at http://localhost:${port}, started ${from}` : `started ${from}, and nothing answers on port ${port} yet`);
  }
  async function stop(from) {
    kill();
    const free = await until(async () => !await answers(port), FREE_MS);
    now(`stopped ${from}${free ? "" : `, but something still answers on port ${port}`}`);
  }

  // One after the other, except a look at how things are.
  const does = {
    start: (from) => (child ? undefined : start(from)),
    stop: (from) => (child ? stop(from) : undefined),
    restart: async (from) => { if (child) await stop(from); await start(from); },
    move: (from) => (watched ? does.start(from) : does.stop(from)),
  };
  const orderIn = (line) => { try { return JSON.parse(line); } catch { return {}; } };
  let turn = Promise.resolve();
  orders.on("connection", (pipe) => pipe.setEncoding("utf8").on("error", () => {}).once("data", (line) => {
    const { order = "", from, root } = orderIn(line);
    if (order !== "look" && !(root && isSamePlace(root, ROOT))) { pipe.end(`Port ${port} belongs to ${name}, in ${ROOT}. Give this project one of its own\n`); return; }
    if (Object.hasOwn(does, order)) turn = turn.then(() => does[order](from));
    const leaves = !watched && ["stop", "move"].includes(order);
    (["status", "look"].includes(order) ? Promise.resolve() : turn).then(() => pipe.end(order === "move" && leaves ? "" : `${name}: ${state}\n`, () => { if (leaves) end(0); }));
  }));
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(signal, () => end(0));
  turn = start(who());
}

// The ports of all keepers on this PC. Outside Windows, their folder comes with the first one.
function keepers() {
  try { return readdirSync(PIPES).filter((pipe) => pipe.startsWith(PIPE)).map((pipe) => pipe.slice(PIPE.length)); } catch { return []; }
}

function lastLines(path) {
  const file = openSync(path, "r");
  try {
    const { size } = fstatSync(file);
    const bytes = Buffer.alloc(Math.min(size, LOG_BYTES));
    readSync(file, bytes, 0, bytes.length, size - bytes.length);
    return bytes.toString("utf8").trimEnd().split(/\r?\n/).slice(-LOG_LINES).join("\n");
  } finally { closeSync(file); }
}

export async function cmdServer({ project_name: name, server }, order = "status") {
  if (typeof server?.run !== "string" || !Number.isInteger(server.port)) { console.log(HOW); process.exitCode = 1; return; }
  const { port } = server;
  if (order === "log") { console.log(isFile(LOG) ? lastLines(LOG) : `${name}: there's no log yet`); return; }

  // Started in a terminal, it moves there from a keeper that has none, so it's where people look for it.
  const moves = order === "start" && process.stdout.isTTY === true;
  const said = await ask(port, moves ? "move" : order);
  if (moves) await until(async () => said !== null || await ask(port, "status", LOOK_MS) === null, FREE_MS);
  if (said !== null) {
    console.log(said);
    // Another project's keeper only says whose port it is, and a server that was started has to run.
    if (!said.startsWith(`${name}: ${["start", "restart"].includes(order) ? "running at " : ""}`)) process.exitCode = 1;
  } else if (await answers(port)) { console.log(`${name}: something else answers on port ${port}. This command didn't start it, so it can't stop it either`); process.exitCode = 1; }
  else if (order === "start") { await keep(name, server); return; }
  else if (order === "restart") { console.log(`${name}: not running, so there's nothing to restart. \`server start\` starts it, and keeps its terminal`); process.exitCode = 1; }
  else console.log(`${name}: not running`);

  if (order !== "status") return;
  const others = keepers().filter((other) => other !== String(port)).map((other) => ask(other, "look", LOOK_MS));
  for (const other of await Promise.all(others)) if (other !== null) console.log(`Also on this PC, ${other}`);
}
