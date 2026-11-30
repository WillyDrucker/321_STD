// args.mjs - the command-line conventions every command shares: a flag's value, a project name
// safe to put in a path, and a noun that agrees with its count.

// The value after the flag, or undefined when the flag is absent or ends the list.
export function flag(args, name) { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; }

// A letter or a digit, then letters, digits, _ and -, so a name never carries a separator
// into a path like AIDOCS/<name>_SETUP_ARCHIVE. A leading digit is real (321DONE-web, 9to5).
export function validName(name) { return typeof name === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name); }

export function plural(n, one, many) { return n === 1 ? one : many; }
