# This repo is the template

Purpose: What's different here, since every project copies its files from 321_STD.

- AGENTS.md and the PROJECTNAME files stay blank, because an install copies them. So don't run /321-Update here, and leave it out of /321-AutoPush.
- A shared command takes no switches but -AUTO and -FULL. A project's own commands can have others.
- Where things stand is in WDDOCS/SESSION_HANDOFF.md, which git ignores. Read it first, and update it by hand.
- Every install and sync reads the main branch, and the repo is public. Run npm test before a push, and keep private things out.
