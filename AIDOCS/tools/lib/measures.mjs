// measures.mjs - what `scan` looks for, one measure each. A measure gets the files somebody wrote and gives
// a row for each find: the file it's in, what to print, and its size where the biggest comes first.

import { posix } from "node:path";

import { ignoredPaths } from "./git.mjs";
import { outsideCode } from "./markdown.mjs";
import { ROOT } from "./paths.mjs";

const LONG_FILE = 300;
const LONG_COMMENT = 4;

const isDoc = (rel) => rel.endsWith(".md");
const inOrder = (rows) => rows.sort((a, b) => b.size - a.size);

// A changelog or an archive tells how things were, so it may be long and name files that are gone.
const HISTORY = /(^|\/)(?:CHANGELOG\.md$|(?:[^/]+_)?ARCHIVE(?:\/|\.md$))/;
// Data has no parts to divide it by, and a migration that ran can't change any more.
const DATA = /\.(?:json|jsonl|geojson|csv|tsv|txt|xml|svg|sql|ya?ml|toml|snap|po)$/i;
const written = (files) => files.filter((f) => !HISTORY.test(f.rel) && !DATA.test(f.rel));

function longFiles(files) {
  const length = (f) => f.lines.length - (f.text.endsWith("\n") ? 1 : 0);
  return inOrder(written(files).map((f) => ({ rel: f.rel, size: length(f), text: `${length(f)} lines` })).filter((row) => row.size >= LONG_FILE));
}

const markerOf = (rel) => (/\.(?:[mc]?[jt]sx?|css|scss|astro|vue|svelte)$/.test(rel) ? "//" : /\.(?:sh|ps1|py)$/.test(rel) ? "#" : null);

// The comments that have lines to themselves, each as its first line's number and its text. A block
// comment is one, and so is a run of lines with the marker.
function commentsIn({ rel, lines }) {
  const marker = markerOf(rel);
  const found = [];
  let run = null, block = false;
  const close = () => { if (run) found.push(run); run = null; };
  if (marker) lines.forEach((line, i) => {
    const t = line.trim();
    const opens = !block && marker === "//" && t.startsWith("/*");
    if (opens) close();
    if (!block && !opens && (!t.startsWith(marker) || (i === 0 && t.startsWith("#!")))) return close();
    run ??= { at: i + 1, text: [] };
    run.text.push(t.replace(/^(?:\/\*+|\*+\/|\*|\/\/+|#+)\s?/, "").replace(/\s*\*+\/$/, ""));
    if (opens || block) { block = !t.includes("*/", opens ? 2 : 0); if (!block) close(); }
  });
  close();
  return found;
}

// Lines of text are what counts, not the marks around them. A tag line such as @param is a type.
const lengthOf = ({ text }) => text.filter((line) => line !== "" && !line.startsWith("@")).length;
const isLicense = ({ text }) => /\b(?:licen[cs]e|copyright)\b/i.test(text.join(" "));

function longComments(files) {
  return inOrder(files.flatMap((f) => {
    const long = commentsIn(f).filter((comment) => lengthOf(comment) > LONG_COMMENT && !isLicense(comment));
    return long.length === 0 ? [] : [{ rel: f.rel, size: long.length, text: `line ${long.map((comment) => `${comment.at} (${lengthOf(comment)})`).join(", ")}` }];
  }));
}

// The files a line of a doc in the folder `here` names, each as the places it could be in. A path in
// backticks counts when its first folder is in this tree. A bare name there never does, since nearly all
// of them are examples or files a program writes.
function namedIn(line, here, known) {
  const paths = [...line.matchAll(/`([^`\s]+)`/g)].map(([, code]) => code.replace(/^\.\//, "").replace(/\/$/, ""));
  const inTree = (path) => { const top = path.slice(0, path.indexOf("/")); return top !== "TEMP" && (known.has(top) || known.has(here + top)); };
  // A link goes from the doc's own folder. An address, a heading, a page of a site and what's outside the
  // project are no files here.
  const links = [...line.replace(/`[^`]*`/g, "").matchAll(/\]\((?![a-z][a-z\d+.-]*:|[#/<])([^)\s#?]+)/gi)].map(([, to]) => posix.join(here, to.replaceAll("%20", " ")).replace(/\/$/, ""));
  return [
    ...paths.filter((path) => /^\.?[A-Za-z0-9_][A-Za-z0-9_.-]*\/[A-Za-z0-9_.\-/]*$/.test(path) && inTree(path)).map((path) => [path, here + path]),
    ...links.filter((path) => !/^\.\.?(?:\/|$)/.test(path)).map((path) => [path]),
  ];
}

// The scripts a command in a doc runs, by path or by the name a package gives them. They count wherever they stand,
// since a command is only there to be run.
const RUNS = /(?:^|[\s`;&|(])(?:node|bun|tsx|python3?|py|bash|sh|pwsh)\s+(?:-\S+\s+)*(?:\.[\\/]+)?([\w@-][\w.@-]*(?:[\\/]+[\w.@-]+)+\.\w+)(?=[\s`"';&|)]|$)/g;
const PACKAGE_RUNS = /\b(?:npm|pnpm|yarn|bun) run ([\w:.-]+)/g;

function scriptNames(files) {
  const scripts = ({ text }) => { try { return Object.keys(JSON.parse(text).scripts ?? {}); } catch { return []; } };
  return new Set(files.filter(({ rel }) => /(^|\/)package\.json$/.test(rel)).flatMap(scripts));
}

// What a doc names, links to or runs that no listed file, folder or ignored path carries.
function deadLinks(files, listed) {
  const known = new Set(listed);
  for (const rel of listed) for (let d = rel; d.includes("/");) { d = d.slice(0, d.lastIndexOf("/")); known.add(d); }
  const [names, misses] = [scriptNames(files), []];
  for (const f of files.filter((x) => isDoc(x.rel) && !HISTORY.test(x.rel))) {
    const here = f.rel.slice(0, f.rel.lastIndexOf("/") + 1);
    const prose = outsideCode(f.lines);
    f.lines.forEach((line, i) => {
      const miss = (what, places) => misses.push({ rel: f.rel, text: `line ${i + 1}: ${what}`, places });
      for (const places of namedIn(prose[i], here, known)) if (!places.some((path) => known.has(path))) miss(places[0], places);
      // A command can start in any folder, so a script further down counts as well.
      for (const path of [...line.matchAll(RUNS)].map(([, run]) => run.replace(/[\\/]+/g, "/"))) if (!listed.some((rel) => `/${rel}`.endsWith(`/${path}`))) miss(path, [path, here + path]);
      for (const [run, name] of line.matchAll(PACKAGE_RUNS)) if (names.size > 0 && !names.has(name)) miss(run, []);
    });
  }
  // An ignored file is a runtime one, there or not, so a probe of each place settles it.
  const ignored = ignoredPaths(ROOT, [...new Set(misses.flatMap(({ places }) => places.flatMap((path) => [path, `${path}/.probe`])))]);
  return misses.filter(({ places }) => !places.some((path) => ignored.has(path) || ignored.has(`${path}/.probe`)));
}

const ch = (...codes) => String.fromCharCode(...codes);
// UTF-8 read as latin-1 and written back, and the replacement character.
const DAMAGED = new RegExp(`${ch(0xC3)}[${ch(0x80)}-${ch(0xBF)}]|${ch(0xE2, 0x20AC)}|${ch(0xC2)}[${ch(0xA0)}-${ch(0xBF)}]|${ch(0xFFFD)}`);
const BOM = ch(0xFEFF);

const damagedText = (files) => files.filter((f) => f.text.startsWith(BOM) || DAMAGED.test(f.text)).map((f) => ({ rel: f.rel, text: f.text.startsWith(BOM) ? "a byte-order mark" : "damaged characters" }));

function identicalFiles(files) {
  const first = new Map();
  const rows = [];
  for (const f of files) {
    if (!f.text.trim()) continue;
    if (first.has(f.text)) rows.push({ rel: f.rel, text: `the same as ${first.get(f.text)}` });
    else first.set(f.text, f.rel);
  }
  return rows;
}

// A folder counts once, however much is in it.
function vagueNames(files) {
  const vague = files.flatMap((f) => f.rel.match(/^(?:.*\/)?(?:utils?|helpers?|misc|common|stuff)(?:\/|\.[^/]+$)/i)?.[0] ?? []);
  return [...new Set(vague)].map((rel) => ({ rel, text: "" }));
}

// Three numbers with dots, and not four, which is an address on a network.
const VERSION = /(?<![\d.])v?\d+\.\d+\.\d+(?![\d.])/;

function versionNumbers(files) {
  return files.flatMap((f) => {
    const lines = commentsIn(f).filter(({ text }) => VERSION.test(text.join(" "))).map(({ at }) => at);
    return [...(VERSION.test(f.rel) ? [{ rel: f.rel, text: "in its name" }] : []), ...(lines.length > 0 ? [{ rel: f.rel, text: `line ${lines.join(", ")}` }] : [])];
  });
}

function emDashes(files) {
  const count = (f) => f.text.split(ch(0x2014)).length - 1;
  return inOrder(written(files).map((f) => ({ rel: f.rel, size: count(f), text: String(count(f)) })).filter((row) => row.size > 0));
}

// Files with a form of their own, that anybody knows on sight.
const KNOWN_FORM = /(^|\/)(?:README|CHANGELOG|LICENSE|CONTRIBUTING|SECURITY|CODE_OF_CONDUCT|CLAUDE|SKILL)[^/]*\.md$|^\.github\//i;
const noPurpose = (files) => files.filter((f) => isDoc(f.rel) && !KNOWN_FORM.test(f.rel) && !HISTORY.test(f.rel) && !/\bpurpose\b/i.test(f.lines.slice(0, 15).join(" "))).map((f) => ({ rel: f.rel, text: "" }));

// Each by the name the audit file uses for it, in the order they're printed.
export const TO_SETTLE = {
  "long file": [`${LONG_FILE} lines or more`, longFiles],
  "long comment": [`more than ${LONG_COMMENT} lines of text, by file`, longComments],
  "dead link": ["a document names a file or runs a script that isn't there", deadLinks],
  "damaged text": ["characters that got lost in a conversion", damagedText],
  "identical file": ["two files with the same text", identicalFiles],
  "vague name": ["utils, helpers, misc or common says nothing", vagueNames],
};
export const TO_LOOK_AT = {
  "version number": ["in a comment or a file's name", versionNumbers],
  "em dash": ["how many, by file", emDashes],
  "no purpose": ["a document without a Purpose line on top", noPurpose],
};
