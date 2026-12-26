---
name: 321-Install
description: Put 321_STD on this project, whether it's new or old.
argument-hint: "[NAME]"
---

# /321-Install

**Purpose:** Give this project the notes, rules and skills of 321_STD, filled in, so the next session can take over from them.

1. Run `npx --yes --allow-git=root github:WillyDrucker/321_STD` in the project's folder, with `--name` and the name if the user gave one. It adds what's missing, and the project's own files stay as they are, but for what's in the place of a shared one. If it names something it replaced, tell the user where the old text is. If it stops, tell the user what it says and leave it there.
2. If the project had 321_STD already, it's up to date now. Do what the health check asks for, and you're done.
3. Otherwise follow `AIDOCS/<NAME>_SETUP.md` to its end. It's the second half of the install.
