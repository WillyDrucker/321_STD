# PROJECTNAME - Setup

**Purpose:** The second half of putting this project on 321_STD, whether it's new or old. The files it didn't have are there now, and its own are as they were. This fills them in, and goes once that's done.

1. Copy old notes, rules and handoffs into `TEMP/BEFORE-SETUP` before you change them. Give an `AGENTS.md` or a `CLAUDE.md` the ending `.txt` there and call a `.claude` folder `claude`, or Claude follows them again.
2. Fill in `AGENTS.md`, MEMORY and SESSION from the code and the old notes: what the project is, how it's built and where things stand. An old to-do list goes to BACKLOG and IDEAS, as far as it fits their opening lines. A rule of the project's own becomes a short file in `.claude/rules`, beside the shared ones in `321_STD`. A `CLAUDE.md` that was there gets the line `@AGENTS.md`, or Claude never sees that file. Offer to delete an old file once all that still counts in it has its place.
3. Write the project's own part of `/321-AutoPush` and `/321-DevAudit`. `AIDOCS/PROJECTNAME_AUTO-PUSH.md` says how it ships: types, lint, tests and build as its checks, then the release. `AIDOCS/PROJECTNAME_DEV-AUDIT.md` says what an audit holds it to, with the usual tools of its language for unused and doubled code. Give each step as the exact command and what a good result looks like, and run it once to be sure, unless it would publish, deploy or delete something. Leave out what the skills already say.
4. If the project has a dev server, run `node AIDOCS/tools/engine.mjs server`, and do what it says.
5. Ask the user only what the code can't tell you, such as which rule holds where an old one and a shared one differ. If the home folder has a `code-page.json` in `.321`, the user has a code page, where they talk with their AI while they're away from the PC. Then also ask whether this project should be on it, and on a yes run `npx --yes --allow-git=root git+https://321done.ai/std --with code-page`. Without that file, leave the question out.
6. Run `/321-Update`, then delete this file.
7. Run `node AIDOCS/tools/engine.mjs doctor`, and fix what it names before you commit or go on.
