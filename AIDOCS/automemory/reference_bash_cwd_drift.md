---
name: reference-bash-cwd-drift
description: A Bash cd that lands inside any of the session's working directories becomes the working directory for every later call. Name paths instead, or prefix the command with a cd to the repo root.
metadata:
  type: reference
---

The harness carries a successful `cd` into the next Bash call whenever it ends inside one of the session's working directories. That includes the repo, its dependency folders, the auto-memory folder, and any added directory. A `cd` made only to read or list a file therefore moves the session's primary working directory, and relative paths in every call after it point at the wrong tree.

**Why:** it has moved the session more than once in more than one project: into a package folder for a read, into the memory folder to list rules, into a sibling repo to grep. Each time the next relative path missed.

**How to apply:** never `cd` just to read. Name the file by its absolute path, and when a command must run from the repo, start it with `cd <repo root> &&`. When an environment update says the primary working directory changed, `cd` back to the repo root before anything else. Related: [[reference-long-scripts-via-write-tool]].
