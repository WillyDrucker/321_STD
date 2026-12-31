// server.mjs - the `server` command: how the project's dev server is, its log, the orders to its keeper, what's in
// the way when one of them fails, and the ports of all projects on this PC.

import { Buffer } from "node:buffer";
import { appendFileSync, closeSync, fstatSync, mkdirSync, openSync, readSync } from "node:fs";

import { ask, FREE_MS, inWords, isAside, keep, keepAside, keepers, LOG, LOG_BEFORE, LOOK_MS, NAMELESS, portsOf, who } from "./keeper.mjs";
import { ANSWER_MS, endTree, holders, latePorts, openPorts, silentPorts, until } from "./listeners.mjs";
import { isFile, PC_FOLDER, REGISTRY } from "./paths.mjs";
import { checkPorts, listedProjects, PORT_LIST, portsHere } from "./ports.mjs";
import { localTime, plural } from "./text.mjs";

export const ORDERS = ["start", "stop", "restart", "status", "log", "ports"];
const STARTS = ["start", "restart"];

const LOG_LINES = 50;
const LAST_LINES = 15;
const LOG_BYTES = 1 << 16;

const howTo = ({ port, secondPort }) => `No dev server is set up here, and a project without one is fine as it is. If this one has a server, add
what's below, and then start it with this command, so nobody loses sight of it. Whatever else starts one here,
such as an old .vscode/launch.json, goes.

In ${REGISTRY}, what runs it, and its port. No other project on this PC has this one, so give it to the server in
its own settings too:

  "server": { "run": "pnpm dev", "port": ${port} }

If a server of its own runs behind the site, such as an API, \`run\` starts both. Then add "secondPort": ${secondPort},
where that one listens. Don't start one with \`node --watch\`. On Windows that also restarts it when a file is only
read.

\`status\` asks for / to see whether the site still answers. Where a page is much work, as in Expo, "healthPath" names
a lighter address, such as "/status". A script in "beforeStop", such as "scripts/finish.mjs", runs before the server
gets ended, for up to four seconds. With Ctrl+C or a closed terminal it runs too, but the server itself is mostly gone
by then.

In .vscode/tasks.json, a task that starts it when the project opens. It belongs in git, so where .gitignore has
.vscode/, make that .vscode/* with !.vscode/tasks.json below it:

  { "label": "Dev server", "type": "shell", "command": "node AIDOCS/tools/engine.mjs server start",
    "isBackground": true, "problemMatcher": [], "presentation": { "reveal": "always", "panel": "dedicated" },
    "runOptions": { "runOn": "folderOpen" } }

In the server's own settings, if it watches the whole project as Vite and Astro do, an exception for TEMP and for the
worktrees of Claude Code. Without it every change there reloads the site or takes it down, and Windows can't move a
folder there that has others in it. In Vite, and in Astro under vite:

  server: { watch: { ignored: ["**/TEMP/**", "**/.claude/worktrees/**"] } }`;

const isSetUp = (server) => typeof server?.run === "string" && portsOf(server).every(Number.isInteger);

function say(text, failed = false) {
  console.log(text);
  if (failed) process.exitCode = 1;
}

function lastLines(path, count) {
  const file = openSync(path, "r");
  try {
    const { size } = fstatSync(file);
    const bytes = Buffer.alloc(Math.min(size, LOG_BYTES));
    readSync(file, bytes, 0, bytes.length, size - bytes.length);
    return bytes.toString("utf8").trimEnd().split(/\r?\n/).slice(-count).join("\n");
  } finally { closeSync(file); }
}

// What the keeper last said about the server, each time with the date and time at the end. When that's still
// "running", something ended both at once.
const KEEPER_LINE = /^\[server\] (.*, \d{4}-\d\d-\d\d \d\d:\d\d)$/;
function lastWord() {
  const said = isFile(LOG) ? lastLines(LOG, LOG_LINES).split("\n").findLast((line) => KEEPER_LINE.test(line)) : undefined;
  return said ? `. Last in its log: ${said.match(KEEPER_LINE)[1]}` : "";
}

function showLog(name) {
  if (!isFile(LOG)) { say(`${name}: there's no log yet`); return; }
  say(`${lastLines(LOG, LOG_LINES)}\n\nAll of it is in ${LOG}${isFile(LOG_BEFORE) ? `, and the log of the start before in ${LOG_BEFORE}` : ""}`);
}

// Who has the ones among these ports that are open, or null. A server of this project that nobody keeps was
// started on the side, or outlived its keeper.
async function whoHas(ports) {
  const open = await openPorts(ports);
  if (open.length === 0) return null;
  const found = holders(open);
  const ours = found.filter(({ top }) => top !== null);
  const names = found.map((one) => one.inWords).join(", and ");
  return { ours, inWords: `${inWords(open)} ${plural(open.length, "is", "are")} taken by ${ours.length > 0 ? "a server of this project that nobody keeps" : "something else"}${names && `: ${names}`}` };
}

// Only while no keeper writes there. Whoever finds the server gone reads why.
function noteInLog(text) {
  try { mkdirSync(PC_FOLDER, { recursive: true }); appendFileSync(LOG, `[server] ${text} ${who()}, ${localTime(Date.now())}\n`); } catch { /* it's only a note */ }
}

// Ends what this project left on its ports and names the rest, which stays. Gives whether there was anything.
async function clear(name, ports, note = () => {}) {
  const { ours = [] } = await whoHas(ports) ?? {};
  for (const { top, all } of ours) endTree(top, all);
  if (ours.length > 0) {
    await latePorts(ports, false, FREE_MS);
    say(`${name}: ended what nobody kept, ${ours.map((one) => one.inWords).join(", and ")}`);
    note("ended what nobody kept");
  }
  const left = await whoHas(ports);
  if (left) say(`${name}: ${left.inWords}. It stays`, true);
  return ours.length > 0 || left !== null;
}

// What the keeper of this project's server said, and whatever it can't say itself.
async function pass({ project_name: name, server }, order, said) {
  const ports = portsOf(server);
  const isHere = said.startsWith(`${name}: `);
  const runs = said.startsWith(`${name}: running at `);
  // Another project's keeper only says whose port it is, and a server that was started has to run.
  say(said, !isHere || (STARTS.includes(order) && !runs));
  if (!isHere) return;
  if (order === "stop") await clear(name, ports);
  else if (order === "status" && runs) {
    const silent = await silentPorts(ports, server.healthPath);
    if (silent.length > 0) say(`No answer on ${inWords(silent)} within ${ANSWER_MS / 1000} seconds, so it's busy, hangs or went down. \`server log\` shows what it said last`, true);
  } else if (order !== "status" && !runs) {
    const others = said.startsWith(`${name}: not started `) ? await whoHas(ports) : null;
    say(others ? `${name}: ${others.inWords}${others.ours.length > 0 ? ". `server stop` ends it" : ""}` : `The log ends with:\n${isFile(LOG) ? lastLines(LOG, LAST_LINES) : ""}`);
  }
}

// A keeper stays on the port it started with, also after somebody changed it in the registry. Only ours tells us
// how its server is.
async function onOldPort(name, port) {
  for (const old of keepers().filter((one) => one !== port)) {
    const said = await ask(old, "status", LOOK_MS);
    if (said?.startsWith(`${name}: `)) return { old, said };
  }
  return null;
}

// Every project on this PC with its ports and how its server is. A local one has no name in other projects'
// sessions, since what's read there can end up in their notes.
async function showPorts({ privacy }) {
  const { projects, starts, fault } = listedProjects();
  if (fault) { say(fault, true); return; }
  const rows = await Promise.all(projects.map(async ({ name, port, secondPort, local, setUp }) => {
    const shown = local && privacy !== "local" ? NAMELESS : name;
    const said = await ask(setUp ?? port, "look", LOOK_MS);
    const how = said?.startsWith(`${local ? NAMELESS : name}: `) ? said.slice(said.indexOf(": ") + 2)
      : !said && (await openPorts([setUp ?? port])).length > 0 ? "something answers there, and nobody keeps it"
      : setUp ? "not running" : "no server in its registry";
    return [`${port}  ${secondPort ?? "    "}`, shown, `${how}${setUp && setUp !== port ? `. It's still set up on ${setUp}` : ""}`];
  }));
  const width = Math.max(0, ...rows.map(([, name]) => name.length));
  for (const [ports, name, how] of rows) say(`${ports}  ${name.padEnd(width)}  ${how}`);
  say(`${rows.length > 0 ? "\n" : ""}The list is ${PORT_LIST}. A project gets its line there when its server first starts.`);
  for (const { folder, ports } of starts) say(`New ones in ${folder} start at ${ports}.`);
}

export async function cmdServer(index, order = "status") {
  const { project_name: name, server } = index;
  if (order === "ports") { await showPorts(index); return; }
  if (!isSetUp(server)) { say(howTo(portsHere()), true); return; }
  if (order === "log") { showLog(name); return; }

  const { port } = server;
  const ports = portsOf(server);
  const inTerminal = process.stdout.isTTY === true;
  // Started in a terminal, it moves there from a keeper that has none, so it's where people look for it.
  const moves = order === "start" && inTerminal;
  const said = await ask(port, moves ? "move" : order);
  if (moves) await until(async () => said !== null || await ask(port, "status", LOOK_MS) === null, FREE_MS);
  const against = ["start", "status"].includes(order) ? checkPorts(server, order === "start") : null;
  const kept = said === null ? await onOldPort(name, port) : null;

  if (said !== null) await pass(index, order, said);
  else if (kept && order === "stop") say(await ask(kept.old, "stop") ?? `${name}: not running`);
  else if (kept) say(`${kept.said}\nThat's port ${kept.old}, and ${REGISTRY} has ${port} now. \`server stop\` ends it, and a start after that takes the new one`, true);
  else if (order === "stop") {
    if (!await clear(name, ports, noteInLog)) say(`${name}: not running`);
  }
  else {
    const others = await whoHas(ports);
    if (others) say(`${name}: ${others.inWords}${others.ours.length > 0 ? ". `server stop` ends it" : ""}`, true);
    else if (order === "status") say(`${name}: not running${lastWord()}`);
    // A terminal keeps the server, even before its port is free, so whoever frees that can start it right there.
    // Anywhere else the command comes back, since an AI would wait for its end.
    if (STARTS.includes(order) && (inTerminal || isAside)) { if (against) say(against); await keep(index); return; }
    if (STARTS.includes(order) && !others) await pass(index, order, await keepAside(port) ?? `${name}: it didn't start`);
  }

  if (against) say(against);
}
