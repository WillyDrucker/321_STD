// scanCode.mjs - the scan's measures that read code: exported names no other file uses,
// imports and module-local names nothing in their own file uses, and comment blocks past the
// four-line default. A name only a comment mentions reads as unused. Each row is a candidate.

const SOURCE = /\.(m?[jt]s|c[jt]s|[jt]sx)$/;
// Component files import source without exporting any, so they count only as users.
const CONSUMER = /\.(astro|vue|svelte|mdx)$/;
const SCRIPT = /\.(sh|ps1|py)$/;
const COMMENT_LINES = 4;
const IMPORT = /^import\s+([\s\S]*?)\s+from\s*["'][^"']+["'];?/gm;
const LOCAL = /^(?:async\s+)?function\*?\s+([A-Za-z0-9_$]+)|^(?:const|let|var|class)\s+([A-Za-z0-9_$]+)/gm;

const asPattern = (name) => name.replace(/\$/g, "\\$");
const sources = (files) => files.filter((f) => SOURCE.test(f.rel)).map((f) => ({ rel: f.rel, code: codeOf(f.text) }));

function codeOf(text) {
  return text.split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join("\n");
}

// A TypeScript `type` modifier marks a name, it is not one: `{ a, type B }` binds a and B.
function namesIn(list) {
  return list.split(",").map((p) => p.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()).filter(Boolean);
}

function exportedNames(code) {
  const names = [...code.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)].map((m) => m[1]);
  for (const m of code.matchAll(/^export\s*\{([^}]*)\}/gm)) names.push(...namesIn(m[1]));
  return names;
}

// The local names an import clause binds: `a`, `{ b, c as d }`, `* as ns`, `type { e }`.
function importedNames(clause) {
  const bare = clause.replace(/^type\s+/, "");
  const braces = bare.match(/\{([^}]*)\}/);
  const rest = bare.replace(/\{[^}]*\}/, "").replace(/\*\s+as\s+/, "").split(/[\s,]+/).filter(Boolean);
  return [...(braces ? namesIn(braces[1]) : []), ...rest];
}

// A name a framework calls, or one the audit file sanctions, reads the same as dead code here.
export function unusedExports(files) {
  const src = sources(files);
  const users = [...src, ...files.filter((f) => CONSUMER.test(f.rel)).map((f) => ({ rel: f.rel, code: f.text }))];
  const rows = [];
  for (const f of src) {
    for (const name of exportedNames(f.code)) {
      const use = new RegExp(`(^|[^A-Za-z0-9_$])${asPattern(name)}(?![A-Za-z0-9_$])`, "m");
      if (!users.some((o) => o.rel !== f.rel && use.test(o.code))) rows.push(`${f.rel}: ${name}`);
    }
  }
  return { head: `${rows.length} exported name(s) no other source file uses, candidates`, lines: rows };
}

// An import no line reads, or a top-level function or binding named only where it is
// declared. A property read (obj.name) is not a use of the local name, a spread is.
export function unusedLocals(files) {
  const rows = [];
  for (const f of sources(files)) {
    const body = f.code.replace(IMPORT, "");
    const uses = (name) => (body.match(new RegExp(`(?<![A-Za-z0-9_$])(?<![^.]\\.)${asPattern(name)}(?![A-Za-z0-9_$])`, "gm")) || []).length;
    for (const m of f.code.matchAll(IMPORT)) for (const name of importedNames(m[1])) if (uses(name) === 0) rows.push(`${f.rel}: import ${name}`);
    for (const m of body.matchAll(LOCAL)) if (uses(m[1] || m[2]) <= 1) rows.push(`${f.rel}: ${m[1] || m[2]}`);
  }
  return { head: `${rows.length} import(s) or module-local name(s) nothing in their file uses`, lines: rows };
}

// Runs of comment-only lines (a block comment counts as one run), as [first index, length].
function commentRuns(lines, marker) {
  const runs = [];
  let start = -1, block = -1;
  lines.forEach((line, i) => {
    const t = line.trim();
    if (block >= 0) { if (t.includes("*/")) { runs.push([block, i - block + 1]); block = -1; } return; }
    if (marker === "//" && t.startsWith("/*") && !t.includes("*/")) { block = i; return; }
    const comment = t.startsWith(marker) && !(i === 0 && t.startsWith("#!"));
    if (comment && start < 0) start = i;
    if (!comment && start >= 0) { runs.push([start, i - start]); start = -1; }
  });
  if (start >= 0) runs.push([start, lines.length - start]);
  return runs;
}

// The FRICTION count shows where kept history sits on purpose.
export function comments(files) {
  const rows = [];
  let friction = 0;
  for (const f of files) {
    const marker = SOURCE.test(f.rel) ? "//" : SCRIPT.test(f.rel) ? "#" : null;
    if (!marker) continue;
    friction += f.lines.filter((l) => l.includes("FRICTION:")).length;
    for (const [at, n] of commentRuns(f.lines, marker)) if (n > COMMENT_LINES) rows.push(`${f.rel}:${at + 1} (${n} lines)`);
  }
  return { head: `${rows.length} comment block(s) past ${COMMENT_LINES} lines, ${friction} FRICTION marker(s)`, lines: rows };
}
