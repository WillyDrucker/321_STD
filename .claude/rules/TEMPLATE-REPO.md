# This repo is the template

Purpose: What's different here, since every project copies its files from 321_STD.

- AGENTS.md and the PROJECTNAME files stay blank, because an install copies them. What AGENTS.md says under Start is meant for a project, not for this repo. So don't run /321-Update here. /321-AutoPush means the steps under How a version goes out in WDDOCS/SESSION_HANDOFF.md, in place of its own.
- The scripts in AIDOCS/tools need a project around them. Here, npm test does their checks.
- A shared skill is the same in every project. It names no project, product or PC, and takes no switch but -AUTO and -FULL.
- Where things stand is in WDDOCS/SESSION_HANDOFF.md, which git ignores. Read it first, and update it by hand.
- Every install and update reads the main branch, and the repo is public. Run npm test before a push, and keep private things out.
