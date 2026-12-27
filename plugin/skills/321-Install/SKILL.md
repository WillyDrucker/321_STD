---
name: 321-Install
description: Put 321_STD on this project, whether it's new or old.
argument-hint: "[NAME]"
---

# /321-Install

**Purpose:** Give this project the notes, rules and skills of 321_STD, filled in, so the next session can take over from them.

1. If the project's `AIDOCS` has an `_index.json`, it's on 321_STD already. Run `/321-UpdateSync` there. If `AIDOCS/<NAME>_SETUP.md` is there too, an install was never finished, so go on with step 3. Otherwise you're done.
2. Otherwise run `npx --yes --allow-git=root github:WillyDrucker/321_STD` in the project's folder, with `--name` and the name if the user gave one. It adds what's missing, and the project's own files stay as they are, but for what's in the place of a shared one. If it names something it replaced, tell the user where the old text is. If it stops, tell the user what it says and leave it there.
3. Follow `AIDOCS/<NAME>_SETUP.md` to its end. It's the second half of the install.
