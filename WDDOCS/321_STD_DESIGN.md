# 321_STD - Design

**Purpose:** Why 321_STD is built the way it is, and what that rests on. Read it before you change a rule, a skill or a script, so a reason isn't lost by accident. How to use it is in the README.

## What it's for

A person builds with an AI. The AI is quick, thorough and forgets everything when a session ends. 321_STD gives the next session what the last one knew, and gives every session the same few habits and tools. It serves one person with many projects first. Everything in it has to earn its place there.

## What it holds to

- **The AI is in charge.** A skill names the goal and the tools. How to get there is the AI's decision, so a skill has steps and no list of limits.
- **Light beats complete.** A session reads everything it's told to read, so every line costs something in every session. A rule has a purpose and a few bullets. Each note has a length.
- **Standards first.** Rules, skills and plugins are Claude Code's own formats, and Node and git do what they can do. Our own code starts where those end.
- **Shared and own are apart.** What's shared is the same in every project, and an update replaces it. A project adds its own next to it, and no update touches that.
- **Nothing runs on the side.** No hook records a session while it works. An update reads the conversation Claude Code keeps anyway.
- **Scripts count, the AI judges.** A script finds in seconds what nobody should have to read for. Whether it matters is not the script's call.
- **It never publishes by accident.** The install finds out whether everyone can see a repository. If it can't tell, git leaves the notes out. A repository that's on no host yet counts as private, and the install says so.

## The parts

| Part | What it does | Why it's like this |
|---|---|---|
| `AGENTS.md` | Where a session starts | Every AI reads it. `CLAUDE.md` only points there, so there is one text and not two |
| Five notes | Carry the state over | SESSION and MEMORY are read each time, so they stay short. The other three are opened when needed |
| Shared rules | The same habits everywhere | One short file each. A project has them by having the folder, and can go without |
| Skills | What the user types | One folder each. The two switches mean the same wherever they exist |
| `engine.mjs` | The bookkeeping | Plain Node with no packages, so it runs anywhere and nothing in it goes out of date |
| `setup.mjs` | Install and update | One line for both. The newest version does the work from outside the project, so an old one never has to update itself |
| The plugin | Compaction, and an install from any folder | Only what a project's own folder can't do |

## What it rests on

It was measured in December 2026, on real projects and with tests in fresh sessions.

**Most rules had outlived their reason.** Opus 5.6 did six typical tasks four times each with no rules at all. It wrote no em dashes in 7,400 words, no long comments, and left no old names behind. An older model, as a control, wrote 84 em dashes in 5,300 words. So 28 rules became 11 short ones, and the small habits are only nudges.

**Patterns still spread, but in text.** A version stamp planted in the code was never copied. In a running log full of stock phrases, three of four new entries repeated them. What a session reads shapes what it writes, so the notes say what holds today and not how it came about.

**The notes work.** Fresh sessions had to take over a large project and name 15 facts. With the notes they found 14 to 15. One good page found 13, in half the time. With only the repository it was 10 to 13, and took the longest.

**The old weight was in the machinery.** Of 11,000 lines, 39 percent was for syncing and 14 percent for the notes. Now an install and an update are one script, and no project carries it.

**300 lines is a sign, not a limit.** A current model edits a longer file as well as a short one. But a file that grew past it has usually taken on a second purpose. So it's a nudge while building, and the audit cuts it where each part has a purpose of its own.

**An audit that compares finds what tools don't.** On a copy of a small website, a fresh session with `/321-DevAudit -AUTO` took 11 minutes. From its pictures it found two pages that looked broken, and no tool had named either. From reading it found a script that could have published an internal note. On a made-up shop, without a switch, it took 84 seconds, and found every planted fault and a worse one that nobody had planted.

**A second AI is worth its time.** Another one went over the overhaul of a whole website in three rounds and named 79 points. Nine in ten held up, some of them in code that had passed every test.

## What broke, and what it taught

- **An old rule in a copy gets followed.** Claude Code loads a `CLAUDE.md` or a `.claude` folder beside any file a session reads, also in a scratch folder. So old texts are kept under names it doesn't look for.
- **A wish isn't a rule.** A skill that turned every wish into a rule file had 28 of them within months. Now it goes in MEMORY, and a rule needs a reason.
- **A setting in a skill outlasts the skill.** Four of them asked for an effort of their own. In a session set higher that turned the work down, for the rest of the turn and for every skill they started. So no skill sets an effort or a model. The text says what has to be true at the end, and the model decides how much work that takes.
- **A backlog fills by itself.** It takes only work the user said yes to, that can start as it stands and says when it's done. Everything else is an idea.
- **Tools miss what matters most.** A project came out of its audit without a finding while its packages had 104 known holes, two of them critical, and its site showed the framework's logo in the browser tab. So the audit starts with the packages and the framework, not with counting lines.
- **Compare before you believe.** In that same project a new framework version dropped the space between two words in a few places. The types, the build and the tests were fine. Only the text of every page, before against after, showed it.
- **Try the lock, don't only read it.** Later that project's new build answered a guarded page at a second address, without asking who's there. Every test and three reviews had passed it. Other spellings of the address, sent to the running site, showed it in seconds, before it went live.
