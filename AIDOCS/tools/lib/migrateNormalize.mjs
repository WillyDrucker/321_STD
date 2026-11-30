// migrateNormalize.mjs - the token rewrites archived content takes as it enters the canonical
// structure, shared by migrate-import and migrate-restore so a legacy install and a project
// rename normalize the same way through both.

function escapeRegExp(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

// FRICTION: an older 321 install carries -DevStandards, DEV-STANDARDS, and a plural SKILLS/,
// each mapped to its canonical name as the content lands.
export function normalizeLegacy(content) {
  return content
    .replace(/\/321 -DevStandards/g, "/321 -DevAudit")
    .replace(/DEV-STANDARDS/g, "DEV-AUDIT")
    .replace(/AIDOCS\/SKILLS\//g, "AIDOCS/SKILL/")
    .replace(/SKILLS_([A-Z])/g, "SKILL_$1");
}

// A rename, old to new: doc-file references first (a word boundary misses "<old>_MEMORY"), then
// whole-word mentions only, so an identifier that merely contains the old name stays.
export function normalizeNames(content, oldName, newName) {
  const docRef = new RegExp(`\\b${escapeRegExp(oldName)}_(MEMORY_EXTENDED|SESSION_EXTENDED|MEMORY|SESSION|BACKLOG|DEV-AUDIT|DEV-STANDARDS|AUTO-PUSH)\\.md\\b`, "g");
  content = content.replace(docRef, `${newName}_$1.md`);
  return content.replace(new RegExp(`\\b${escapeRegExp(oldName)}\\b`, "g"), newName);
}
