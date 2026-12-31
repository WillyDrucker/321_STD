# 321_STD - Updates

**Purpose:** What each version brought, the newest on top, for whoever wants to know what an update changes. The details are in git. `CHANGELOG.md` in this repository is the blank one every project gets.

## 1.8.0

- **What was said since the last update goes in a file.** `context` puts it in `TEMP/SAID-SINCE.md` and no longer prints it. A session often saw only the beginning of a long output, and `mark` still counted all of it as read. `mark` takes the file away again. The first line of `context` also says how far the last update had read.
- **The limits of the notes have a tenth to spare.** `mark` turned back one update in three, nearly always for a few words. The skill names the same limits as before.
- **`/321-AutoPush` goes by the exit code of each check.** A pipe behind a check hides it, and that's how two failed steps passed for good ones.
- **`server` says to leave out Claude Code's worktrees, too.** A `tsconfig.json` that changed in one took a project's dev server down.

In a project whose server is set up already, add `"**/.claude/worktrees/**"` beside `"**/TEMP/**"` in its settings.

## 1.7.0

- **The code page is an extra.** `/321-StartWatcher` and `/321-StopWatcher` only come to a project that asks for them, with `--with code-page`. They talk with you on a page you host yourself, so everybody without one had two skills that did nothing. A project that can use them keeps them, since the first update looks whether this PC or the project has a code page. After that the registry remembers it, and `--without code-page` takes them out.
- **An install asks about it only where there's a code page.** On any other PC nobody has to wonder what that is.

## 1.6.1

- **The install line names 321done.ai in place of a GitHub account.** It's `npx --yes --allow-git=root git+https://321done.ai/std`, and `/321-UpdateSync` uses it too. The source is still on GitHub, and the site leads git there. The line before it keeps working.

## 1.6.0

- **A rule keeps a compaction's summary short.** Claude Code asks for everything the user ever wrote, and for files and findings that are in the notes already, so in a long session the summary grows each time. `COMPACTION.md` tells it to leave out what a file holds and to stay under 3,000 words. One summary of 22,400 words came down to 2,900, with what mattered still in it. It's one more file in `.claude/rules/321_STD`, and Claude Code loads it by itself.

## 1.5.1

- **`/321-Compact` puts a word that starts with @ in backticks.** In VS Code a bare `@browser` is an order. Pasted along with `/compact`, it connected Claude to Chrome, though nobody had asked for that.

## 1.5.0

- **The plugin is gone, and `/321-Compact` is a skill again.** It writes down what the session has to keep, shows it in one block and puts it on your clipboard. You type `/compact` and a space, paste it, and press Enter. So Claude Code compacts the way it always does, with nothing of ours in between. The skill comes with every project, and there's nothing to install for it.

If you have the plugin, take it out with `/plugin uninstall 321_STD@321DONE`, and type `/reload-plugins` in a session that's open already. `/321-Install` goes with it. The line in the README does the same. New chats get the name Claude Code gives them.

## 1.4.0

- **A new chat carries its project's name.** Until now it showed up as the PC's name with two odd words, on the phone too. The plugin names it after the project, and the first message completes that, such as `my-project: Where do we stand?`. A first message that is a name, such as `my-project Session A`, becomes the name. A chat that has one keeps it.

It's in the plugin, so a chat that's open already stays as it is.

- **The rule on permissions says where keys and private data go:** into `AIDOCS/ENV` or the framework's own `.env`, which git leaves out. It only said where they don't belong.

## 1.3.1

- **A session that rests for an hour compacts by itself again.** Claude writes the summary while the session rests, and puts it in place when you're back. It only does that if nothing more is asked of it then, and the plugin added its brief there too. So the summary was thrown away, and the whole conversation went out again at full price. The brief goes along when the summary is written now.

It's in the plugin, so type `/reload-plugins` once in a session that's open already.

## 1.3.0

- **`/321-Compact` shows you the brief first.** It puts Claude's own `/compact` in the prompt box, with a brief on what to keep. Add a line if you like, and press Enter. That works while Claude is busy, too. Before, the session was compacted at once, and VS Code showed nothing while it ran.
- **`hold` keeps the project as it is, for work in sections.** `node AIDOCS/tools/engine.mjs hold <name>` keeps the whole state under a name, with nothing staged or committed, and puts what changed since the last one in a patch in `TEMP/DEV-AUDIT`. `hold end` takes the states away again, but not while the first one has something that's in no commit.
- **`/321-DevAudit` knows what six full audits taught.** It works with `hold`. It asks who still reads what the code deletes, even the last one there is, looks for names the code builds from parts, and puts a test on a name users hold before it changes. It tries real data and only counts it. With `-FULL` it reads all of the code again at the end, in one go.
- **`/321-AutoPush` dates the changelog first and checks after that,** so the checks run on exactly what goes out.
- **`doctor` names a file that git leaves out by accident.** On Windows, `DB/` in `.gitignore` also takes `server/db`, so a new file there got into no commit, and nobody heard of it.
- **`doctor` no longer takes a text the code looks for as a password.**
- **`scan` reads the commands in documents too,** and names a script that isn't there any more.
- **One settled exception can hold several files and several names from `scan`,** over as many lines as it needs.
- **`status` can ask a lighter address.** `healthPath` in the registry names it, such as `/status` for Expo, which builds a whole website for `/`.
- **A script can run before the server ends.** `beforeStop` in the registry names it, and it gets up to four seconds. With Ctrl+C or a closed terminal it runs too, but the server itself is mostly gone by then.
- **`server stop` also ends a forgotten server that was started by a short path,** such as `node scripts/dev.mjs`, with the watcher above it.
- **The log says which session of Claude started or stopped the server.**

After this update, end a running dev server and start it again. In VS Code that's Ctrl+C in its terminal, then the task "Dev server".

## 1.2.0

- **All projects on a PC are on one list of ports,** so no two take the same one. `server ports` shows it with what runs right now. A project gets its line at its first start, and in one without a server, `server` names the next port nobody has. The list is `ports.json` in `.321` in the home folder. A line for a folder that ends in `/*` says where the projects in it start to count.
- **A site can have a second port,** `secondPort` in the registry, for a server of its own behind it, such as an API. A start needs both free, and the server counts as running once both are open.
- **`server` says what's in the way.** When something else has the port, it names the process. When a start fails, it shows the end of the log. `status` says when a server gives no answer, when it's still on a port from before a change, and when it runs on scripts from before an update.
- **`server start` comes back once the server answers.** An AI can run it like any other command. In Claude Code, the server also ends with that session. In a terminal it stays there, as before. `restart` also starts a server that isn't running.
- **`server stop` ends a forgotten server too,** one that was started on the side or outlived its terminal, with the watcher above it. It only takes a program out of the project's own folder, and names everything else.
- **The log of the start before is kept,** and `server log` says where both are.
- **A local project has no name in the sessions of other projects,** since what's read there can end up in their notes.
- **`server` says to leave `TEMP` out of what a dev server watches.** Vite and Astro watch the whole project. So every page put there reloaded the site, and while the server ran, Windows couldn't move a folder there that had others in it.

A project with scripts of its own that start, stop and watch its server can let them go now. In one that has a server already, add `server: { watch: { ignored: ["**/TEMP/**"] } }` to Vite's settings, or under `vite` in Astro's.

After this update, end a running dev server and start it again. In VS Code that's Ctrl+C in its terminal, then the task "Dev server".

## 1.1.0

- **A project can be local.** `--local` on the install line is for one that never leaves the PC. Git keeps all of it and refuses every push but one to a folder or a drive, and `/321-AutoPush` only commits there.
- **`doctor` looks at more before a push.** The commits no remote has yet count, even where a later one took something out again. So do files up to 100 MB, and keys of npm and Stripe. Somebody's home folder is only named where others would see it.
- **The install is more careful.** It asks every host the project is pushed to. When one doesn't say, the notes stay off git. It never takes the place of a hook or a link that's there.
- **An update keeps a project's `.gitignore` complete.** It gets the lines for what git would still take there, such as `.env.production`, and only those. They go to the top, so the project's own have the last word.
- **`/321-AutoPush` reads the push file first and runs `doctor` last,** right before the commit. A project can name a skill of its own for closing the work.
- **`/321-DevAudit` holds the state before its first change,** and puts right what went stale in the push and audit files before it goes by them. Its notes and patches are in `TEMP/DEV-AUDIT`.
- **`/321-Update` leaves out what a project doesn't keep,** such as a changelog. `mark` stops at text under a heading of its own, since that got past every limit.
- **The dev server's log is in `.321` in the home folder,** because a server that watches its project started over at every line. A stop or a restart that didn't work says so.

After this update, end a running dev server and start it again, so its log is found. In VS Code that's Ctrl+C in its terminal. `server restart` isn't enough, since the old script goes on.

## 1.0.3

`/321-Update` says where a fact about a tool goes and where a long list of open questions goes. The channel on the code page is registered once, and not at every start.

## 1.0.2

No skill sets an effort any more. What the user picked for the session holds.

## 1.0.1

- `/321-DevAudit` tries to get past what's guarded, looks for what fails without a word, and keeps the tests it writes.
- When a project turns public, the install says how its notes get through the next merge. Git takes them off the disk there, together with everything written since.
- `/321` shows every skill's line whole.

## 1.0.0

- `/321-DevAudit` starts with the packages and the framework, then goes to the code, the docs and the leftovers. Its work can be looked at and undone.
- Its switches mean something else. Alone it takes what changed since the last audit, `-AUTO` goes over the whole project, and `-FULL` overhauls it file by file. The quick list that `-AUTO` used to print comes from `node AIDOCS/tools/engine.mjs scan`.

## Before 1.0

- **0.6** `/321-DevAudit` fixes what it finds. One dev server per project. The install asks the host whether everyone can see the repository.
- **0.5** Shorter skills, `--public` and `--private`, and the MIT license.
- **0.4** One line installs and updates, straight from GitHub. The skills are the same in every project. BACKLOG takes only work that's agreed and ready.
- **0.3** Each skill became a command of its own.
- **0.2** The rebuild. 28 rules became 11, 32,000 words of instructions became 2,300, and half of the code went.
