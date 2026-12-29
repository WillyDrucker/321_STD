---
description: Write down what this session has to keep, for the user to paste after /compact.
---

# /321-Compact

**Purpose:** Take what this session knows across a `/compact`. You write it down, and the user pastes it.

1. Go through the whole session and write down, in this order, leaving out a part that has nothing:
   - **What we did:** the work in a line or two, what's finished, and what changed direction.
   - **Where it stands:** the branch, what's running or half done, decisions made or taken back, and anything with a date or a time limit.
   - **Files:** the paths that were changed or read closely.
   - **Open:** a numbered list, the most important first, each with its file or its next call.
   - **Read first:** what to open right afterwards, the notes included.
   - **Next step:** the very next thing to do, in one line.
   - **Talked about, not decided:** worries the user raised, ideas set aside, and offers that wait for a word.
   - **Don't lose:** what the user confirmed that no file holds yet, in their own words, and what's easy to break.
2. Make it as long as the session deserves. A small fix gets a few lines, a long day a few lines for each part. Name the file, the function or the call, and put in nothing that didn't happen.
3. Show it in one code block that starts with `From this session, keep:`, so it copies with one click. Put the same text on the clipboard, from a file in `TEMP`: `Get-Content -Raw -Encoding utf8 <file> | Set-Clipboard` in PowerShell, `pbcopy < <file>` on a Mac.
4. One sentence goes above the block: type `/compact` and a space, then paste. Nothing goes below it.

The user runs the command, never you. Keep `/compact` out of the block, since a pasted line that starts with it isn't taken as a command. Put a word that starts with @ in backticks there, since a bare `@browser` makes VS Code connect Chrome.
