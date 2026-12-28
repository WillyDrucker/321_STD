# PROJECTNAME - Dev Audit

**Purpose:** What this project holds itself to. `/321-DevAudit` works from it, so correct it as soon as a check or a promise changes.

## Checks

What always has to be true, each as a command. An audit runs the ones in the push file too, so they aren't repeated here.

- **Nothing is left unused.** (fill in - the command and what a good result is. For JavaScript and TypeScript the usual tool is `knip`, run the way the project's package manager does it, with `AIDOCS/tools/**` under `ignore` in its settings)
- **Nothing is written twice.** (fill in - such as `jscpd -r ai -k 100 --similarity src`)
- **No package has a known hole that reaches a user.** (fill in - the package manager's `audit`, and which ones are settled)
- (fill in - a promise of this project's own, the same way)

## What the code has to hold to

(fill in - what an audit looks for here beyond the rules and MEMORY, such as which part may use which)

## Settled exceptions

What stays as it is, with the reason, so no audit raises it again. A bullet with files or folders in backticks and names from `scan`, such as long file, keeps them off those lists. One bullet can hold several of both.

(none yet)

## Open findings

Last audited commit: none yet.

(none yet)
