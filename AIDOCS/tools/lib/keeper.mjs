// keeper.mjs - runs the project's dev server, in VS Code's terminal when the project opens, and takes orders on a
// local pipe named after the port. It goes on for days, and an error in here would leave the server without it. So
// whatever can fail or takes time is for the command that asks.

import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, createWriteStream, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { endTree, latePorts, openPorts, until } from "./listeners.mjs";
import { fromRoot, isSamePlace, pathAsName, PC_FOLDER, ROOT, TOOLS } from "./paths.mjs";
import { localTime, plural } from "./text.mjs";

const READY_MS = 60_000;
const SLOW_MS = 600_000;
const LAST_WORD_MS = 1_000;
// A terminal that closes leaves five seconds for everything in it.
const BEFORE_STOP_MS = 4_000;
const TERMINAL_MS = 1_000;
const SESSION_MS = 5_000;
export const FREE_MS = 10_000;
export const LOOK_MS = 2_000;

const WINDOWS = process.platform === "win32";
const PIPES = WINDOWS ? "\\\\.\\pipe\\" : `${PC_FOLDER}/`;
const PIPE = "321-server-";
const pipeOf = (port) => `${PIPES}${PIPE}${port}`;
// Outside the project, since a server that watches all of it would start over at every line. Named after the
// folder, so two copies of a project never share one.
const logNamed = (end) => join(PC_FOLDER, `server-${pathAsName(ROOT)}${end}.log`);
export const LOG = logNamed("");
export const LOG_BEFORE = logNamed(".before");

// Set for a keeper that goes on by itself, without the command that started it.
const ASIDE = "SERVER_KEEPER_ASIDE";
export const isAside = process.env[ASIDE] === "1";

// What a project that never leaves this PC is called in the sessions of all others.
export const NAMELESS = "a local project";

export const portsOf = ({ port, secondPort }) => (secondPort ? [port, secondPort] : [port]);
export const inWords = (ports) => `${plural(ports.length, "port", "ports")} ${ports.join(" and ")}`;

// Which session it was, too, since more than one can work in a project.
const session = process.env.CLAUDE_CODE_SESSION_ID ? ` in session ${process.env.CLAUDE_CODE_SESSION_ID.slice(0, 8)}` : "";
export const who = () => (process.env.CLAUDECODE ? `by Claude${session}` : "from a terminal");
const isAlive = (pid) => { try { return process.kill(pid, 0); } catch (e) { return e.code === "EPERM"; } };
const thisScript = () => { try { return readFileSync(fileURLToPath(import.meta.url), "utf8"); } catch { return ""; } };

// What the keeper on a port says to an order, or null when there's none. It takes orders only from its own
// project, and `look` from any.
export const ask = (port, order, ms = 2 * READY_MS) => new Promise((done) => {
  let said = "";
  const pipe = connect(pipeOf(port), () => pipe.write(`${JSON.stringify({ order, from: who(), root: ROOT })}\n`));
  pipe.setTimeout(ms, () => pipe.destroy()).setEncoding("utf8").on("data", (text) => { said += text; }).on("error", () => done(null)).on("close", () => done(said.trim() || null));
});

// Starts a keeper that goes on after this command, and gives what it says once the server is up or has failed. `wait`
// is no order, so it changes nothing and only gets its answer in turn.
export async function keepAside(port) {
  spawn(process.execPath, [fromRoot(`${TOOLS}/engine.mjs`), "server", "start"], { cwd: ROOT, env: { ...process.env, [ASIDE]: "1" }, detached: true, stdio: "ignore", windowsHide: true }).unref();
  let said = null;
  await until(async () => { said = await ask(port, "wait"); return said !== null; }, FREE_MS);
  return said;
}

// The ports of all keepers on this PC. Outside Windows, their folder comes with the first one.
export function keepers() {
  try { return readdirSync(PIPES).filter((pipe) => pipe.startsWith(PIPE)).map((pipe) => Number(pipe.slice(PIPE.length))); } catch { return []; }
}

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
export async function keep({ project_name: name, privacy, server }) {
  const { run, port, secondPort, beforeStop } = server;
  const ports = portsOf(server);
  const local = privacy === "local";
  const nameElsewhere = local ? NAMELESS : name;
  let watched = process.stdout.isTTY === true;
  const orders = await openPipe(port);
  // The server goes on without a log that can't be written, and without a terminal that's gone.
  try { copyFileSync(LOG, LOG_BEFORE); } catch { /* there was none before */ }
  const log = createWriteStream(LOG).on("error", () => {});
  process.stdout.on("error", () => { watched = false; });
  const show = (text) => { process.stdout.write(text); log.write(stripVTControlCharacters(text)); };
  const startedAs = thisScript();
  let child = null;
  let toFinish = false;
  let state = "starting";
  const now = (text) => { state = `${text}, ${localTime(Date.now())}`; show(`[server] ${state}\n`); };

  function kill() {
    const pid = child?.pid;
    child = null;
    if (pid) endTree(pid);
  }
  // Once for each start. A terminal that closes takes the server down at the same moment, so whether that's still
  // there says nothing.
  function finish() {
    if (!toFinish) return;
    toFinish = false;
    const { stdout, stderr, error } = spawnSync(process.execPath, [fromRoot(beforeStop)], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: BEFORE_STOP_MS });
    show(`${stdout ?? ""}${stderr ?? ""}${error ? `[server] ${beforeStop}: ${error.message}\n` : ""}`);
  }
  const end = (code) => { kill(); log.end(() => process.exit(code)); };

  async function start(from) {
    const others = await openPorts(ports);
    if (others.length > 0) { now(`not started ${from}, since something else answers on ${inWords(others)}`); return; }
    // It runs the same whoever starts it, since some servers act differently under an AI.
    const env = { ...process.env, CLAUDECODE: undefined, [ASIDE]: undefined, ...(watched ? { FORCE_COLOR: "1" } : {}) };
    const mine = spawn(run, { cwd: ROOT, env, shell: true, stdio: [watched ? "inherit" : "ignore", "pipe", "pipe"], windowsHide: !watched, detached: !WINDOWS });
    child = mine;
    toFinish = typeof beforeStop === "string";
    for (const stream of [mine.stdout, mine.stderr]) stream.setEncoding("utf8").on("data", show);
    mine.on("close", (code) => {
      if (child !== mine) return;
      child = null;
      now(`ended by itself with code ${code}`);
      if (watched) return;
      // Whoever ordered this start hears of it first, and an order that comes in meanwhile keeps the keeper.
      const last = turn;
      last.then(() => setTimeout(() => { if (turn === last) end(code ?? 1); }, LAST_WORD_MS));
    });
    now(`starting ${from}`);
    const gone = () => child !== mine;
    const running = () => now(`running at http://localhost:${port}${secondPort ? `, with ${secondPort} behind it` : ""}, started ${from}`);
    const late = await latePorts(ports, true, READY_MS, gone);
    if (gone()) return;
    if (late.length === 0) { running(); return; }
    now(`started ${from}, and nothing answers on ${inWords(late)} yet`);
    // Whoever ordered it hears that much now, and a slow one still gets there.
    latePorts(ports, true, SLOW_MS, gone).then((still) => { if (!gone() && still.length === 0) running(); });
  }
  async function stop(from) {
    finish();
    kill();
    const late = await latePorts(ports, false, FREE_MS);
    now(`stopped ${from}${late.length === 0 ? "" : `, but something still answers on ${inWords(late)}`}`);
  }

  // Only a line in it shows that a terminal is gone, as after a crash of VS Code.
  const lookAtTerminal = () => Promise.race([
    new Promise((done) => { process.stdout.write("[server] a start came from another terminal\n", done); }),
    new Promise((done) => { setTimeout(done, TERMINAL_MS); }),
  ]);

  // One after the other, except a look at how things are.
  const does = {
    start: (from) => (child ? undefined : start(from)),
    stop: (from) => (child ? stop(from) : undefined),
    restart: async (from) => { if (child) await stop(from); await start(from); },
    move: async (from) => { if (watched && await lookAtTerminal()) watched = false; await (watched ? does.start(from) : does.stop(from)); },
  };
  const answerTo = (order) => {
    if (order === "look") return `${nameElsewhere}: ${state}\n`;
    const old = order === "status" && thisScript() !== startedAs;
    return `${name}: ${state}\n${old ? `An update brought newer scripts since this one started. ${watched ? "Ctrl+C in its terminal" : "`server stop`"} ends it, and a start after that takes them\n` : ""}`;
  };
  const orderIn = (line) => { try { return JSON.parse(line); } catch { return {}; } };
  let turn = Promise.resolve();
  orders.on("connection", (pipe) => pipe.setEncoding("utf8").on("error", () => {}).once("data", (line) => {
    const { order = "", from, root } = orderIn(line);
    if (order !== "look" && !(root && isSamePlace(root, ROOT))) { pipe.end(`Port ${port} belongs to ${nameElsewhere}${local ? "" : `, in ${ROOT}`}. Give this project one of its own\n`); return; }
    if (Object.hasOwn(does, order)) turn = turn.then(() => does[order](from));
    (["status", "look"].includes(order) ? Promise.resolve() : turn).then(() => {
      // Without a terminal it goes with its server. An empty answer to a move lets the terminal that asked take over.
      const leaves = !watched && ["stop", "move"].includes(order);
      pipe.end(order === "move" && leaves ? "" : answerTo(order), () => { if (leaves) end(0); });
    });
  }));
  const endWith = (what) => { now(`ended with ${what}`); finish(); end(0); };
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"]) process.on(signal, () => endWith("its terminal"));
  // A server without a terminal ends with the session that started it, where Claude Code says which process that is.
  const starter = Number(process.env.CLAUDE_PID);
  if (starter && isAlive(starter)) setInterval(() => { if (!watched && !isAlive(starter)) endWith("the session that started it"); }, SESSION_MS).unref();
  turn = start(who());
}
