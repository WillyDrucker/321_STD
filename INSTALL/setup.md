# Setup

**Purpose:** Put a project on 321_STD, new or old, without losing anything. The installer has added the files that were missing and left the rest alone. This finishes the job.

1. Look at what was there before. Copy old notes, rules and handoffs into `AIDOCS/<PROJECT>_SETUP_ARCHIVE` before you change them.
2. Fill in `AGENTS.md`, MEMORY and SESSION from the code and the old notes: what the project is, how it's built and where things stand. A rule of the project's own becomes a short file in `.claude/rules`, beside the shared ones in `321_STD`.
3. Write the project's own half of `/321-AutoPush` and `/321-DevAudit`. The push file says how it ships, the audit file what it promises. Give each step as the exact command and what a good result looks like, and run it once to be sure, unless it would publish, deploy or delete something. Leave out what the shared commands already say.
4. Ask the user only what the code can't tell you, such as whether the repo is public, or which rule holds where an old one and a shared one differ. For a public one, run `node AIDOCS/tools/engine.mjs privacy --set public`.
5. Run `/321-Update`, then `node AIDOCS/tools/engine.mjs doctor`. Fix what it names before you commit or go on. A project that had its own `.gitignore` learns here which rules it lacks.
6. Run `node AIDOCS/tools/engine.mjs graduate`. It removes this folder and marks the setup as done.

**Limits**

- In a public repo, the notes stay out of git.
- An ENV doc (`AIDOCS/ENV/<PROJECT>_ENV_<TOPIC>.md`) says where a password or key is kept, never what it is.
- A project's own command is a folder in `.claude/skills` with a `SKILL.md` in it, in the same shape as the shared ones. The folder `321-DbBackup` makes `/321-DbBackup`.
