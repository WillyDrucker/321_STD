# 321_STD - Design

**Purpose:** Why 321_STD is built the way it is, where it's going, and how to decide about something new. Read it before you add or change a rule, a skill or a script, so a reason isn't lost by accident. How to use it is in the README.

## What it's for

A person builds with an AI. The AI is quick, thorough and forgets everything when a session ends. 321_STD gives the next session what the last one knew, and gives every session the same few habits and tools. It serves one person with many projects first.

## What it holds to

- **The AI is in charge.** A skill names the goal and the tools, and how to get there is the AI's decision. So a skill has steps and no list of limits.
- **Light beats complete.** Every line a session reads costs something in every session. So a rule has a purpose and a few bullets, and each note has a length.
- **Standards first.** Rules and skills are Claude Code's own formats, and Node and git do what they can do. Our own code starts where those end.
- **Shared and own are apart.** What's shared is the same in every project, and an update replaces it. What a project adds sits next to it, and no update touches that.
- **What only some can use is an extra.** It comes to a project when somebody asks for it, and the registry remembers that. Everybody else never has to wonder what it is.
- **The newest version does the work.** An install and an update run from outside the project, so an old copy never has to update itself.
- **Nothing runs on the side.** No hook records a session while it works. An update reads the conversation Claude Code keeps anyway.
- **Scripts count, the AI judges.** A script finds in seconds what nobody should have to read for. Whether it matters isn't the script's call.
- **Nothing gets out by mistake.** The install finds out whether everyone can see a repository. Where it can't tell, the notes stay off git. A project that must never leave the PC gets a lock on top. All of it guards against a mistake, not against somebody who means to.

## Where it's going

- **Less over time.** Each new model needs fewer rules, and Claude Code takes over more of the work. When it does something itself, our part goes.
- **Reachable from anywhere.** The same project from the editor, the desktop app, the phone and the cloud. What a session needs is in the project's folder, so any of them can pick it up.

It won't become a framework that tells an AI how to think, a recorder that runs while you work, a collection of skills for every occasion, or a tool that needs packages, a server or an account.

## Before something new goes in

1. Does Claude Code, git or Node do it already?
2. Has it been missing in more than one project?
3. What does every session pay for it, in words to read?
4. What can go in its place?

A change to a skill is tried in fresh sessions first, on a copy of a real project. What a session does with a text is often not what the text meant.

## What it rests on

Measured in December 2026, on real projects and in fresh sessions.

- **Most rules had outlived their reason.** Opus 5.6 did six typical tasks four times each with no rules at all. It wrote no em dash and no long comment, and left no old name behind. So 28 rules became 11 short ones, and the small habits are only nudges.
- **What a session reads shapes what it writes.** In a log full of stock phrases, three of four new entries repeated them. So the notes say what holds today, and not how it came about.
- **The notes work.** Fresh sessions had to name 15 facts about a large project. With the notes they found 14 to 15. One good page gave 13 in half the time. The repository alone gave 10 to 13 and took the longest.
- **A summary repeats what the notes hold, and grows.** Claude Code's own order asks for every message of the user, those of the summary before included. One long session came to 22,400 words that way. With the rule it was 2,900, and what mattered was still in it. A rule is there in every compaction, also in one that starts by itself, where nobody can paste anything.
- **Five projects had written the same scripts for their server.** Each had 200 to 600 lines, and each had learned alone that an open port isn't a server that works, that a stop has to take the watcher along, and that the log from before a crash is the one you want. Two of them also needed a second port. So that's in `server` now, once.
- **A second AI is worth its time.** It read the overhaul of a website, and later 321_STD itself. Most of what it named held up, some of it in code that had passed every test.

## What broke, and what it taught

- **An old rule in a copy gets followed.** Claude Code loads the instructions and rules beside any file a session reads, in a scratch folder too. So old texts are kept under names it doesn't look for.
- **A session belongs in the project's own folder.** Started in a subfolder, it gets the rules and not `AGENTS.md`. Claude Code takes the line in `CLAUDE.md` for an import from outside that folder, and leaves it out until somebody allows it.
- **Lists fill by themselves.** A skill that turned every wish into a rule had 28 of them within months, and a backlog took in everything anybody thought of. So a rule needs a reason, and an entry in the backlog needs the user's yes.
- **A setting in a skill outlasts the skill.** Four skills asked for an effort of their own, and turned down everything that came after them in a session set higher. So no skill sets an effort or a model.
- **Green checks prove little.** One project passed its audit with 104 known holes in its packages. In its next one, a new framework version had dropped the space between two words here and there, and a guarded page answered at a second address. Types, build, tests and reviews had passed both. So an audit starts with the packages, compares what people see before and after, and tries to get past what's guarded.
- **A plugin between the user and Claude Code hides whose fault it is.** One did the compacting, told every compaction what to keep and named new chats. For four days its brief made Claude Code throw away the summaries it writes for chats that rest. After that was put right, one still stayed away now and then, and nobody could say from the outside whether it was the plugin. It's gone, and `/321-Compact` is a skill that only writes text.
- **A review finds more than anybody needs.** In two rounds here, a second AI named 124 points, and most were true. Acting on them made the scripts a seventh longer, with guards for cases no project ever had. So a finding counts when a project can run into it, or when missing it would let something private out.

## Ideas, not decided

- **The tests on Linux and macOS,** run by GitHub at every push, once more people use this. So far they only ran on Windows.
- **Keys kept from the AI.** A project's `.claude/settings.json` can keep Claude from opening `.env` and the like. An install could bring that to every project, and an update would have to merge it with what the project has there.
- **"Log" in place of "LIFO"** in the notes, since that says what it is. Every project's notes would change with the scripts, so only with a bigger version.
- **A shorter install line,** through a package on npm. It would have to be published with every version.
- **A way to bring back the notes** in a fresh clone of a public project. They're only on the machine they were written on.
- **Recording a session through a hook,** if one ever costs nothing while you work. Until then nothing runs on the side.
