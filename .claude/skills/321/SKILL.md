---
description: The earlier way to type a command. /321 -Update is /321-Update now.
disable-model-invocation: true
---

# /321

**Purpose:** Keep the earlier way of typing a command working.

Every command has a name of its own now, the same one without the space: `/321 -Update` is `/321-Update`.

1. If `.claude/skills/321-Update` isn't there, 321_STD's last update stopped halfway. Run `node AIDOCS/tools/engine.mjs fetch-engine`, then `node AIDOCS/tools/engine.mjs upgrade`.
2. Find the folder in `.claude/skills` that fits what was typed, whatever its capitals and hyphens. Open the `SKILL.md` in it and follow that. Anything after the name, such as `-FULL`, goes with it.
3. If nothing was typed, or nothing fits, list the commands in `.claude/skills` with a line on each, and stop.

`-Compact` belongs to the 321 plugin and only gets here when that isn't loaded. Tell the user to type `/compact`.

Typed: $ARGUMENTS
