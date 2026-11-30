// scanText.mjs - the scan's measures over any authored text: sizes, crowded folders, doc
// references that resolve nowhere, encoding damage, byte-identical files, the registry's
// pattern rows, and house-voice findings. They count and list, never judge.

import { readFileSync } from "node:fs";
import { relative } from "node:path";

import { filesMatching, ignoredPaths } from "./git.mjs";
import { authoredTargets, scanBanned } from "./houseVoice.mjs";

const SIZE_LIMIT = 300;
const SIZE_LOOK = 200;
const FOLDER_FILES = 12;
const FILE_NAME = /^[A-Za-z0-9_][^/]*\.(md|mjs|cjs|js|ts|tsx|jsx|json|sh|ps1|py|ya?ml|toml|txt|log|html|css)$/;
const ch = (...codes) => String.fromCharCode(...codes);
// UTF-8 read as latin-1 and written back, and the replacement character.
const MOJIBAKE = new RegExp(`${ch(0xC3)}[${ch(0x80)}-${ch(0xBF)}]|${ch(0xE2, 0x20AC)}|${ch(0xC2)}[${ch(0xA0)}-${ch(0xBF)}]|${ch(0xFFFD)}`);
const BOM = ch(0xFEFF);

export function sizes(files, ctx) {
  const rows = files.filter((f) => !ctx.exempt.has(f.rel) && f.count >= SIZE_LOOK).sort((a, b) => b.count - a.count);
  const over = rows.filter((f) => f.count >= SIZE_LIMIT).length;
  return { head: `${over} at ${SIZE_LIMIT} lines or more, ${rows.length - over} more at ${SIZE_LOOK} or more`, lines: rows.map((f) => `${String(f.count).padStart(4)} ${f.rel}`) };
}

export function folders(files) {
  const counts = new Map();
  for (const f of files) {
    const dir = f.rel.includes("/") ? f.rel.slice(0, f.rel.lastIndexOf("/")) : ".";
    counts.set(dir, (counts.get(dir) || 0) + 1);
  }
  const rows = [...counts].filter(([, n]) => n > FOLDER_FILES).sort((a, b) => b[1] - a[1]);
  return { head: `${rows.length} folder(s) past ${FOLDER_FILES} files, a smell to look at, not a rule`, lines: rows.map(([d, n]) => `${String(n).padStart(4)} ${d}/`) };
}

// A backticked path a markdown file names that no listed file, folder, or ignored runtime path
// carries, the engine's own included. A folder path counts when its first segment is in this
// tree, from the root or the doc's folder. A bare file name counts when no file has it,
// PROJECTNAME-prefixed or not.
export function references(files, ctx) {
  const known = new Set(ctx.listed);
  for (const rel of [...known]) for (let d = rel; d.includes("/");) { d = d.slice(0, d.lastIndexOf("/")); known.add(d); }
  const names = ctx.listed.map((rel) => rel.slice(rel.lastIndexOf("/") + 1));
  const misses = [];
  for (const f of files.filter((x) => x.rel.endsWith(".md"))) {
    const here = f.rel.includes("/") ? f.rel.slice(0, f.rel.lastIndexOf("/") + 1) : "";
    let fence = false;
    f.lines.forEach((line, i) => {
      if (/^\s*```/.test(line)) { fence = !fence; return; }
      if (fence) return;
      for (const m of line.matchAll(/`([^`\s]+)`/g)) {
        const tok = m[1].replace(/^\.\//, "").replace(/\/$/, "");
        if (!/^\.?[A-Za-z0-9_][A-Za-z0-9_.\-/]*$/.test(tok) || tok.startsWith("TEMP/")) continue;
        if (tok.includes("/")) {
          const top = tok.slice(0, tok.indexOf("/"));
          if (known.has(tok) || known.has(here + tok) || !(known.has(top) || known.has(here + top))) continue;
        } else if (!FILE_NAME.test(tok) || names.some((n) => n === tok || n.endsWith(`_${tok}`))) continue;
        misses.push([`${f.rel}:${i + 1}`, tok]);
      }
    });
  }
  const ignored = ignoredPaths(ctx.root, misses.flatMap(([, tok]) => [tok, `${tok}/.probe`]));
  const rows = misses.filter(([, tok]) => !ignored.has(tok) && !ignored.has(`${tok}/.probe`)).map(([at, tok]) => `${at} ${tok}`);
  return { head: `${rows.length} doc reference(s) to a path that resolves nowhere, candidates`, lines: rows };
}

export function encoding(files) {
  const rows = files.filter((f) => f.text.startsWith(BOM) || MOJIBAKE.test(f.text))
    .map((f) => `${f.rel}: ${f.text.startsWith(BOM) ? "a byte-order mark" : "damaged characters"}`);
  return { head: `${rows.length} file(s) with encoding damage`, lines: rows };
}

export function duplicates(files) {
  const bySize = new Map();
  for (const f of files) {
    if (!f.text || f.rel.endsWith(".gitkeep")) continue;
    if (!bySize.has(f.text.length)) bySize.set(f.text.length, []);
    bySize.get(f.text.length).push(f);
  }
  const rows = [];
  for (const group of bySize.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) if (group[i].text === group[j].text) rows.push(`${group[i].rel} = ${group[j].rel}`);
    }
  }
  return { head: `${rows.length} byte-identical pair(s)`, lines: rows };
}

// The project's own rows from audit.scan.patterns: { name, pattern, flags, files }, the
// files a path glob. Every row should read 0, so each lists its first few hits.
export function patterns(files, ctx) {
  const rows = Array.isArray(ctx.config.patterns) ? ctx.config.patterns : [];
  const lines = [];
  let total = 0;
  for (const row of rows) {
    let re;
    try { re = new RegExp(row.pattern, (row.flags || "").replace(/g/g, "")); } catch { lines.push(`${row.name}: not a valid pattern`); continue; }
    const scope = row.files ? filesMatching(ctx.root, [row.files]) : null;
    const hits = [];
    for (const f of files) if (!scope || scope.has(f.rel)) f.lines.forEach((l, i) => { if (re.test(l)) hits.push(`${f.rel}:${i + 1}`); });
    total += hits.length;
    lines.push(`${String(hits.length).padStart(4)} ${row.name}${hits.length ? ` (${hits.slice(0, 5).join(", ")}${hits.length > 5 ? ", ..." : ""})` : ""}`);
  }
  return { head: rows.length ? `${total} hit(s) across ${rows.length} pattern row(s)` : "no pattern rows (audit.scan.patterns in the registry)", lines };
}

export function voice(_files, ctx) {
  const lines = [];
  let total = 0;
  for (const abs of authoredTargets(ctx.index)) {
    const hits = scanBanned(readFileSync(abs, "utf8")).length;
    if (hits) { total += hits; lines.push(`${relative(ctx.root, abs).replace(/\\/g, "/")}: ${hits}`); }
  }
  return { head: `${total} house-voice finding(s), \`scrub --check\` names each`, lines };
}
