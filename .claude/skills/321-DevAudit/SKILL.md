---
description: Audit the code and docs and put them right. -AUTO only reports what the tools find. -FULL goes on until all of it is done.
argument-hint: "[-AUTO | -FULL]"
effort: high
---

# /321-DevAudit

**Purpose:** Bring the code and the docs up to what the rules and the project ask for, while everything keeps working as before.

1. **Let the tools look.** They go through every file in seconds, so don't read one for something they can count. Run `node AIDOCS/tools/engine.mjs scan`, then the checks in the push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`, and in the audit file, `AIDOCS/<PROJECT>_DEV-AUDIT.md`. The audit file also says what the code has to hold to here, and which exceptions are settled. Note what fails already, so you can tell it from what you break.
2. **Split every long file** from that list, one at a time:
   - Cut where a new file gets one purpose, and a name that says it. What changes together stays together. If only a number, "part" or "helpers" comes to mind, cut somewhere else.
   - Move the code as it is. Whatever used it takes it from the new place, and the old file passes nothing on, unless the framework or something outside the project looks for it there.
   - Run the checks after each file. Where none covers it, note the page, the output or the built file before you cut, and compare it after. A split that changed something goes back.
   - Never squeeze lines or drop comments to get under 300. A file that's one thing and can't be divided stays whole, with its reason under the settled exceptions.
3. **Put right what else the tools found.** Look at its source first, since a tool can be wrong. The first group from `scan` has to go or be settled with a reason. The second is only worth a look.
4. **Read what changed** since the last audited commit, or in the last month if there's none. Look for what no tool sees: code that's wrong or breaks on unusual input, one rule kept in two places, our own code where the framework has a way, code that's harder than it has to be, a name or comment that misleads, docs that no longer match, tests that prove nothing, and settings, styles and images nobody needs. Fix what's clear, the worst first. Ask about what would change how something looks or works for the people who use it.
5. **Finish with proof.** Run the tools once more, and go back to step 2 while a long file is left. Then report what they say now, what you fixed and what the user has to decide. What stays open goes in the audit file, together with the commit you audited.

`-AUTO` runs the tools and reports what they find. It changes no code and no document.
`-FULL` goes on until `scan` has nothing left to put right and you've read every file somebody wrote here, a folder at a time. The audit file says how far it got, so another session can go on from there.
