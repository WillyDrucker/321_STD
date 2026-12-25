---
description: Find what's really wrong with the code and the docs, and report it worst first. -AUTO reports only what the tools find. -FULL covers everything and fixes the clear findings.
argument-hint: "[-AUTO | -FULL]"
---

# /321-DevAudit

**Purpose:** Find what's really wrong with the code and the docs.

1. Read the project's audit file, `AIDOCS/<PROJECT>_DEV-AUDIT.md`: what it promises, its checks and the exceptions already settled.
2. Run `node AIDOCS/tools/engine.mjs scan` and the project's own checks. In a JavaScript or TypeScript project, run `npx knip` too, for code and packages nobody uses. Its first run needs a short `knip.json` that leaves out `AIDOCS` and names the scripts people start by hand.
3. Do your own pass along with them. Read for what a tool can't judge: correctness, one rule living in two places, docs that no longer match. Look for the unused things knip can't see too: code only a test uses, and settings, styles, images and tables nobody needs. Cover what changed since the last audit.
4. Check each finding at its source before you report it.
5. Report the worst first: the file, the problem and the fix. Note the commit you audited in the audit file, so the next audit starts there.

**Limits**

- Hold the code and the docs to the rules in `.claude/rules`, the shared ones and the project's own. Look hardest at names, at comments, and at code of our own where the framework has a way.
- A nudge isn't a finding, except that a file of 300 lines or more always is. Split it where it divides naturally, or write down in the audit file why it stays whole.
- A finding the user declines goes in the audit file as settled, so it doesn't come back.

`-AUTO` leaves out step 3. The tools go over everything, and only what they find is checked and reported. The audited commit stays as it was, since nobody has read the code.
`-FULL` covers everything, fixes the clear findings and asks about the rest.
A second reader through `wat321_ask` is welcome. Its findings get the same check.
