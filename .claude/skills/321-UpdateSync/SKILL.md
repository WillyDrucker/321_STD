---
description: Bring this project's copy of 321_STD up to date.
---

# /321-UpdateSync

**Purpose:** Bring the shared skills, rules and scripts up to date, and leave everything of the project's own alone.

1. Run `npx --yes --allow-git=root github:WillyDrucker/321_STD --dry-run` in the project's folder. It names what's new, and any shared file this project had changed itself. Stop here if nothing is new.
2. Run it again without `--dry-run`. It ends with the health check. Do what that asks for.
3. If this project had changed a shared file, the new one is in its place now, and the old text is where the update says. Carry over what still counts, to a rule in `.claude/rules`, the project's push or audit file, or a skill of its own. Never back into the shared file.
4. Report what changed, what you carried over, and what needs the user.

**Limits**

- The update replaces only `AIDOCS/tools`, `.claude/rules/321_STD` and the shared skills: `/321` and the ones it lists first.
- If something is wrong in a shared file itself, tell the user. It gets fixed in 321_STD, for every project.
