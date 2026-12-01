// review.mjs - the script half of /321 -UpdateReview. In a project it lists what changed in
// the 321 system files inside the window (since the last sync or the last send), keeps the
// session's notes, and sends one report into the upstream checkout's gitignored REVIEW/
// queue. In the upstream it lists that queue and files a read report under REVIEW/DONE/.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { flag } from "./args.mjs";
import { gitExit, gitOutput } from "./git.mjs";
import { AUTOMEMORY_SEED, autoMemoryRuntime, autoMemorySeed, ENGINE_CLASS, fileStamp, fromRoot, RULE_FILE, readJSON, repoRoot, stagingDir } from "./paths.mjs";
import { loadState, saveState } from "./state.mjs";
import { frontmatterField } from "./syncSkills.mjs";

// Machine-local files, and the seed's rules, which the auto-memory pass reads per rule.
const NOT_ENGINE = [/^AIDOCS\/tools\/state\.json$/, /^AIDOCS\/tools\/staging\//, new RegExp(`^${AUTOMEMORY_SEED}/`), /(^|\/)node_modules(\/|$)/];
const DIFF_LINES = 150;
const KINDS = [
  ["edited upstream file", "Edited upstream files"],
  ["edited shipped rule", "Edited shipped rules"],
  ["project rule", "Project rules, new or changed"],
  ["project doc", "Project docs with canonical parts"],
  ["project file", "Project files in the engine folders"],
];

const notesPath = () => join(stagingDir(), "review-notes.md");
const pad = (n) => String(n).padStart(2, "0");
const when = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const since = (win) => (win.at ? `since ${when(win.at)} (${win.label})` : win.label);
const queued = (root) => { const d = join(root, "REVIEW"); return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".md")).sort() : []; };

// The project's last commit that moved engine.version: the base its own diffs read from,
// and where the window opens for a project that synced before the stamp existed.
function syncCommit(root) {
  const out = gitOutput(root, ["log", "-1", "--format=%H %cI", "-G", "\"version\":", "--", "AIDOCS/_index.json"]).trim();
  if (!out) return null;
  const [rev, at] = out.split(" ");
  return { rev, at: Date.parse(at) };
}

const atBase = (root, base, rel) => Boolean(base) && gitExit(root, ["cat-file", "-e", `${base.rev}:./${rel}`]) === 0;

// A unified diff cut to DIFF_LINES, or null when the sides match. The project's own git
// base when the file was tracked at the last sync, else the given file to compare against.
function diff(root, base, rel, against, abs) {
  let out = "", sides = [];
  if (atBase(root, base, rel)) {
    out = gitOutput(root, ["diff", "--no-color", "-U2", base.rev, "--", `./${rel}`]);
    sides = ["--- at the last sync", "+++ now"];
  } else if (against && existsSync(against)) {
    out = gitOutput(root, ["diff", "--no-color", "--no-index", "-U2", "--", against, abs]);
    sides = ["--- upstream", "+++ this project"];
  }
  if (!out.trim()) return null;
  const lines = out.trimEnd().split("\n").filter((l) => !/^(diff --git|index |new file mode|deleted file mode)/.test(l))
    .map((l) => (l.startsWith("--- ") ? sides[0] : l.startsWith("+++ ") ? sides[1] : l));
  if (lines.length <= DIFF_LINES) return lines.join("\n");
  return [...lines.slice(0, DIFF_LINES), `... ${lines.length - DIFF_LINES} more line(s), read the file in place`].join("\n");
}

// The window opens at the later of the last sync and the last send. With neither stamp it
// opens at the last engine.version commit, and --all opens it fully.
function openWindow(root, all) {
  if (all) return { at: 0, label: "everything that differs (--all)" };
  const s = loadState();
  const stamps = [[s.updatesync?.last_synced_at, "the last -UpdateSync"], [s.updatereview?.last_sent_at, "the last send"]]
    .map(([t, label]) => ({ at: Date.parse(t), label })).filter((w) => !Number.isNaN(w.at));
  if (stamps.length) return stamps.reduce((a, b) => (b.at > a.at ? b : a));
  const commit = syncCommit(root);
  return commit ? { at: commit.at, label: "the last engine.version commit" } : { at: 0, label: "everything that differs (no sync on record)" };
}

// The upstream checkout: --to, else the folder beside this project named after
// engine.upstream's repo. It must be a 321 template repo (privacy "full").
function findUpstream(index, root, to) {
  const repo = String(index.engine?.upstream || "").replace(/\/+$/, "").replace(/\.git$/, "");
  const dir = to ? resolve(to) : repo ? join(dirname(root), basename(repo)) : null;
  if (!dir || resolve(dir) === resolve(root)) return null;
  try { return readJSON(join(dir, "AIDOCS", "_index.json")).privacy === "full" ? dir : null; }
  catch { return null; }
}

function engineFiles(root) {
  const out = [];
  const visit = (rel) => {
    const abs = join(root, rel);
    if (NOT_ENGINE.some((re) => re.test(rel)) || !existsSync(abs)) return;
    if (statSync(abs).isDirectory()) for (const n of readdirSync(abs)) visit(`${rel}/${n}`);
    else out.push(rel);
  };
  for (const p of ENGINE_CLASS) visit(p);
  return out;
}

const lf = (s) => s.replace(/\r\n/g, "\n");

// True when the file's body, line endings aside, is one upstream shipped at that path in any
// commit of the checkout's history: an older upstream copy a sync wrote, a retired engine
// file, or an edit upstream has since adopted. None of them is the project's to send.
function shippedBefore(upstream, rel, abs) {
  if (!upstream) return false;
  const body = lf(readFileSync(abs, "utf8"));
  return gitOutput(upstream, ["log", "--format=%H", "--", rel]).split("\n").filter(Boolean)
    .some((rev) => lf(gitOutput(upstream, ["show", `${rev}:${rel}`])) === body);
}

// What a project-only file is, from its frontmatter, without attaching its body.
function describe(abs) {
  const d = frontmatterField(readFileSync(abs, "utf8"), "description");
  return d ? `Its description: ${d}` : "Read it in place.";
}

// One entry per changed file: its kind, the name --skip matches, the absolute path, and the
// evidence (a diff against what upstream shipped, or the body of something new). A rule
// counts once across both auto-memory homes, its newer copy standing for it. Profiles and
// the rule index never leave the project.
function collect(index, root, upstream, win) {
  const items = [];
  const base = syncCommit(root);
  const fresh = (abs) => statSync(abs).mtimeMs > win.at;
  for (const rel of engineFiles(root)) {
    const abs = join(root, rel);
    if (!fresh(abs) || shippedBefore(upstream, rel, abs)) continue;
    const up = upstream ? join(upstream, rel) : null;
    if ((up && !existsSync(up)) || (!up && !atBase(root, base, rel))) {
      items.push({ kind: "project file", name: rel, abs, note: describe(abs) });
      continue;
    }
    const d = diff(root, base, rel, up, abs);
    if (d) items.push({ kind: "edited upstream file", name: rel, abs, diff: d });
  }
  const seedDir = fromRoot(autoMemorySeed(index));
  const rtDir = autoMemoryRuntime(index);
  const rules = (d) => (d && existsSync(d) ? readdirSync(d).filter((n) => RULE_FILE.test(n)) : []);
  for (const n of [...new Set([...rules(seedDir), ...rules(rtDir)])].sort()) {
    const abs = [join(seedDir, n), rtDir && join(rtDir, n)].filter((p) => p && existsSync(p))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
    if (!fresh(abs) || shippedBefore(upstream, `${AUTOMEMORY_SEED}/${n}`, abs)) continue;
    const shipped = upstream ? join(upstream, AUTOMEMORY_SEED, n) : null;
    if (!shipped || !existsSync(shipped)) { items.push({ kind: "project rule", name: n, abs, body: readFileSync(abs, "utf8") }); continue; }
    const d = diff(root, null, n, shipped, abs);
    if (d) items.push({ kind: "edited shipped rule", name: n, abs, diff: d });
  }
  const docs = [index.files?.["devaudit.audit"], index.files?.["autopush.config"], index.paths?.agents_md, index.paths?.claude_md];
  for (const rel of docs.filter(Boolean).map((r) => r.replace(/^\.\//, ""))) {
    const abs = join(root, rel);
    if (!existsSync(abs) || !fresh(abs)) continue;
    if (!atBase(root, base, rel)) {
      // With no window either, nothing says this doc changed at all.
      if (win.at) items.push({ kind: "project doc", name: rel, abs, note: "No git base to diff against. Read it in place." });
      continue;
    }
    const d = diff(root, base, rel, null, abs);
    if (d) items.push({ kind: "project doc", name: rel, abs, diff: d });
  }
  return items;
}

function report(index, root, win, items, notes) {
  const name = index.project_name;
  const out = [`# ${name} review`, "", `**Purpose:** What ${name} changed in the 321 system files ${since(win)}, queued for review upstream. Paths are absolute on the machine that sent it, so read anything cut short in place.`, ""];
  out.push(`- **Project:** ${name} at ${root}, engine ${index.engine?.version}, privacy ${index.privacy}`, `- **Sent:** ${when(Date.now())}`, "");
  out.push("## Notes from the session", "", notes || "(none)", "");
  for (const [kind, heading] of KINDS) {
    const group = items.filter((it) => it.kind === kind);
    if (group.length === 0) continue;
    out.push(`## ${heading}`, "");
    for (const it of group) {
      out.push(`### ${it.name}`, "", `\`${it.abs}\``, "");
      if (it.diff) out.push("````diff", it.diff, "````", "");
      if (it.body) out.push("````markdown", it.body.trimEnd(), "````", "");
      if (it.note) out.push(it.note, "");
    }
  }
  return out.join("\n");
}

function summarize(items, notes, win, upstream) {
  if (items.length === 0 && !notes) { console.log(`review: nothing changed in the 321 system files ${since(win)}.`); return; }
  console.log(`review: ${items.length} item(s) ${since(win)}${upstream ? "" : ". No upstream checkout found beside this project, so kinds are a guess (pass --to)"}:`);
  for (const it of items) {
    const lines = it.diff ? it.diff.split("\n") : [];
    const plus = lines.filter((l) => l.startsWith("+") && !l.startsWith("+++")).length;
    const minus = lines.filter((l) => l.startsWith("-") && !l.startsWith("---")).length;
    console.log(`  ${it.kind.padEnd(20)} ${it.name}${it.diff ? ` (+${plus} -${minus})` : ""}`);
  }
  if (notes) console.log(`  ${"notes".padEnd(20)} ${notes.split("\n").filter((l) => l.startsWith("- ")).length} waiting`);
  console.log("review: add the session's why with --note, leave a project-only item out with --skip <name>[,<name>], then --send.");
}

function addNote(text) {
  if (!text?.trim()) { console.log("review: --note needs the text to keep."); process.exit(2); }
  mkdirSync(stagingDir(), { recursive: true });
  appendFileSync(notesPath(), `- ${when(Date.now())}: ${text.trim()}\n`, "utf8");
  const count = readFileSync(notesPath(), "utf8").split("\n").filter((l) => l.startsWith("- ")).length;
  console.log(`review: note kept (${count} waiting for the next send).`);
}

function send(index, root, upstream, win, items, notes) {
  if (!upstream) { console.log("review: no upstream checkout found beside this project. Pass --to <the 321_STD checkout>."); process.exit(2); }
  if (items.length === 0 && !notes) { console.log(`review: nothing to send ${since(win)}.`); return; }
  // A report quotes private project content and the upstream may publish, so the queue
  // must be gitignored there before anything lands in it.
  if (gitExit(upstream, ["check-ignore", "-q", "REVIEW/probe.md"]) === 1) {
    console.log(`review: REVIEW/ is not gitignored in ${upstream}, refusing to write private project content into a tracked path. Add /REVIEW/ to its .gitignore.`);
    process.exit(3);
  }
  const dir = join(upstream, "REVIEW");
  mkdirSync(dir, { recursive: true });
  const stem = `${fileStamp()}_${index.project_name}_REVIEW`;
  let file = join(dir, `${stem}.md`);
  for (let n = 2; existsSync(file); n++) file = join(dir, `${stem}-${n}.md`);
  writeFileSync(file, report(index, root, win, items, notes), "utf8");
  const state = loadState();
  state.updatereview = { ...state.updatereview, last_sent_at: new Date().toISOString() };
  saveState(state);
  rmSync(notesPath(), { force: true });
  console.log(`review: sent ${items.length} item(s)${notes ? " and the session's notes" : ""} to ${file}`);
}

// The upstream side: the reports waiting, or one filed as read under REVIEW/DONE/.
function upstreamSide(root, args) {
  const done = flag(args, "--done");
  if (args.includes("--done")) {
    const file = basename(done || "");
    const from = join(root, "REVIEW", file);
    if (!file || !existsSync(from)) { console.log(`review: no "${file}" waiting in REVIEW/.`); process.exit(2); }
    mkdirSync(join(root, "REVIEW", "DONE"), { recursive: true });
    renameSync(from, join(root, "REVIEW", "DONE", file));
    console.log(`review: ${file} filed under REVIEW/DONE/.`);
    return;
  }
  const waiting = queued(root);
  if (waiting.length === 0) { console.log("review: the queue is empty."); return; }
  console.log(`review: ${waiting.length} report(s) waiting, oldest first:`);
  for (const f of waiting) console.log(`  ${join(root, "REVIEW", f)}`);
}

export function cmdReview(index, args) {
  const root = repoRoot();
  if (index.privacy === "full") return upstreamSide(root, args);
  if (args.includes("--note")) return addNote(flag(args, "--note"));
  const to = flag(args, "--to");
  const upstream = findUpstream(index, root, to);
  if (to && !upstream) { console.log(`review: ${to} is not a 321 upstream checkout (no AIDOCS/_index.json with privacy "full").`); process.exit(2); }
  const win = openWindow(root, args.includes("--all"));
  const skip = new Set((flag(args, "--skip") || "").split(",").map((s) => s.trim()).filter(Boolean));
  const items = collect(index, root, upstream, win).filter((it) => !skip.has(it.name));
  const notes = existsSync(notesPath()) ? readFileSync(notesPath(), "utf8").trim() : "";
  if (args.includes("--send")) send(index, root, upstream, win, items, notes);
  else summarize(items, notes, win, upstream);
}

// Doctor's advisory in the upstream checkout: the reports waiting for a session to read.
export function reviewQueue(index) {
  if (index.privacy !== "full") return [];
  const waiting = queued(repoRoot());
  return waiting.length ? [`${waiting.length} report(s) waiting in REVIEW/, read them with /321 -UpdateReview: ${waiting.join(", ")}`] : [];
}
