// listeners.mjs - what's on a port: whether it's open, whether it answers, which process has it and whether that's
// a program of this project. So a stop can end a server somebody started on the side, and leaves the rest alone.

import { spawnSync } from "node:child_process";
import { request } from "node:http";
import { connect } from "node:net";
import { basename, isAbsolute, join } from "node:path";

import { isBelow, isFile, ROOT } from "./paths.mjs";
import { clip } from "./text.mjs";

const OPEN_MS = 1_000;
export const ANSWER_MS = 5_000;
const COMMAND_LENGTH = 200;
const STEPS_UP = 16;
const WINDOWS = process.platform === "win32";

// Whether anything takes a connection on the port.
const isOpen = (port) => new Promise((done) => {
  const socket = connect({ port, host: "localhost" });
  const say = (yes) => { socket.destroy(); done(yes); };
  socket.setTimeout(OPEN_MS, () => say(false)).on("connect", () => say(true)).on("error", () => say(false));
});

// Whether nothing comes back when a port is asked for a page, because it hangs or because it's closed. Any answer
// will do, an error or a sign-in too.
const isSilent = (port, path) => new Promise((done) => {
  const ask = request({ port, path, host: "localhost", method: "HEAD", timeout: ANSWER_MS }, (answer) => { answer.destroy(); done(false); });
  ask.on("timeout", () => { done(true); ask.destroy(); }).on("error", (e) => done(e.code === "ECONNREFUSED")).end();
});

async function those(ports, are) {
  const found = await Promise.all(ports.map(are));
  return ports.filter((_, i) => found[i]);
}
export const openPorts = (ports) => those(ports, isOpen);
// Asks the first port for `path`, and what's behind it for a page.
export const silentPorts = (ports, path = "/") => those(ports, (port) => isSilent(port, port === ports[0] ? path : "/"));

export async function until(met, ms) {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await met()) return true;
    await new Promise((next) => setTimeout(next, 200));
  }
  return false;
}

// Waits for all ports to be open, or for all to be closed, and gives the ones that aren't when the time is up.
export async function latePorts(ports, open, ms, gaveUp = () => false) {
  let late = ports;
  await until(async () => {
    const found = await openPorts(ports);
    late = ports.filter((port) => found.includes(port) !== open);
    return late.length === 0 || gaveUp();
  }, ms);
  return late;
}

const output = (program, args) => spawnSync(program, args, { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 }).stdout ?? "";

// Every process with its parent and its command, and the ones that listen on these ports. On Windows it's one call
// for both, since each takes half a second.
function processes(ports) {
  if (WINDOWS) {
    const look = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; @{ on = @(Get-NetTCPConnection -State Listen -LocalPort ${ports.join()} -ErrorAction SilentlyContinue | ForEach-Object OwningProcess); all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, CommandLine) } | ConvertTo-Json -Compress -Depth 4`;
    const { on = [], all = [] } = JSON.parse(output("powershell", ["-NoProfile", "-NonInteractive", "-Command", look]) || "{}");
    return { on, all: new Map(all.map((one) => [one.ProcessId, { parent: one.ParentProcessId, command: one.CommandLine ?? "" }])) };
  }
  const on = output("lsof", ["-nP", "-t", "-sTCP:LISTEN", ...ports.map((port) => `-iTCP:${port}`)]).split("\n").filter(Boolean).map(Number);
  const all = [...output("ps", ["-axo", "pid=,ppid=,args="]).matchAll(/^\s*(\d+)\s+(\d+)\s+(.*)$/gm)];
  return { on, all: new Map(all.map(([, pid, parent, command]) => [Number(pid), { parent: Number(parent), command }])) };
}

const partsOf = (command) => [...command.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, bare]) => quoted ?? bare);

// Whether a command runs a program of this project: the program, or the script Node runs, is in its folder. No
// system says where a short path starts, so that counts when this project has such a script. The folder anywhere else
// in a command proves nothing. VS Code's has it, and ending that would take every session along.
function isOurs(command) {
  const [program = "", ...rest] = partsOf(command);
  const script = /(^|[\\/])node(\.exe)?$/i.test(program) ? rest.find((part) => !part.startsWith("-")) ?? "" : "";
  return [program, script].some((path) => isAbsolute(path) && isBelow(ROOT, path)) || (script !== "" && !isAbsolute(script) && isFile(join(ROOT, script)));
}

// Who has these ports, as far as the system says. For one of ours, `top` is the process to end: the furthest up
// that's still ours, since a watcher above the server would only start it again. Nothing that runs this very command
// goes along. Of anything else, only the program is named, since the rest can hold a key or another project's folder.
export function holders(ports) {
  let on = [];
  let all = new Map();
  try { ({ on, all } = processes(ports)); } catch { /* a server starts without it */ }
  const above = new Set();
  for (let at = process.pid; at && !above.has(at); at = all.get(at)?.parent) above.add(at);
  return [...new Set(on)].map((pid) => {
    let top = null;
    for (let at = pid, steps = 0; steps < STEPS_UP && !above.has(at) && isOurs(all.get(at)?.command ?? ""); steps += 1) { top = at; at = all.get(at).parent; }
    const command = all.get(pid)?.command ?? "";
    const shown = top === null ? basename(partsOf(command)[0] ?? "") : clip(command, COMMAND_LENGTH);
    return { top, all, inWords: `process ${pid}${shown && `, ${shown}`}` };
  });
}

// Ends a process and all it started. Outside Windows, what a keeper started is a group of its own, and for
// anything else `all` says what's below it. FRICTION: without windowsHide, taskkill doesn't even start for a keeper
// whose terminal is gone.
export function endTree(pid, all) {
  if (WINDOWS) { spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true }); return; }
  const below = (one) => [...all].filter(([, { parent }]) => parent === one).flatMap(([child]) => [child, ...below(child)]);
  for (const one of all ? [pid, ...below(pid)] : [-pid]) try { process.kill(one, "SIGTERM"); } catch { /* it's gone already */ }
}
