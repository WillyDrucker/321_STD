# PROJECTNAME - Setup

**Purpose:** The second half of putting this project on 321_STD, whether it's new or old. The files it didn't have are there now, and its own are as they were. This fills them in, and goes once that's done.

1. Look at what was there before. Copy old notes, rules and handoffs into `TEMP/before-setup` before you change them.
2. Fill in `AGENTS.md`, MEMORY and SESSION from the code and the old notes: what the project is, how it's built and where things stand. An old to-do list goes to BACKLOG and IDEAS, as far as it fits their opening lines. A rule of the project's own becomes a short file in `.claude/rules`, beside the shared ones in `321_STD`. A `CLAUDE.md` that was there gets the line `@AGENTS.md`, or Claude never sees that file.
3. Write the project's own steps for `/321-AutoPush` and `/321-DevAudit`. `AIDOCS/PROJECTNAME_AUTO-PUSH.md` says how it ships, `AIDOCS/PROJECTNAME_DEV-AUDIT.md` what it promises. Give each step as the exact command and what a good result looks like, and run it once to be sure, unless it would publish, deploy or delete something. Leave out what the skills already say.
4. Ask the user only what the code can't tell you, such as whether the repo is public, or which rule holds where an old one and a shared one differ. For a public one, run `npx --yes --allow-git=root github:WillyDrucker/321_STD --public`.
5. Run `/321-Update`, then delete this file.
6. Run `node AIDOCS/tools/engine.mjs doctor`, and fix what it names before you commit or go on. A project that had its own `.gitignore` learns here which lines it lacks.

**Limits**

- In a public repo, the notes stay out of git.
- An ENV doc (`AIDOCS/ENV/PROJECTNAME_ENV_<TOPIC>.md`) says where a password or key is kept, never what it is.
- A skill of the project's own is a folder in `.claude/skills` with a `SKILL.md` in it, in the same shape as the shared ones. The folder `321-DbBackup` makes `/321-DbBackup`.
