// compact.ts - compacting with nothing to paste. `/321-Compact` compacts the session by itself, and
// every compaction of the main conversation, typed or automatic, is told what to keep. If a hook
// fails, Claude Code skips it and goes on as it would without the plugin.

import type { EngineInterface, Register } from 'claude-code'

const NAME = '321-Compact'
const KEEP = `Write the summary for someone who never saw this conversation. Besides the usual, keep:
- what comes next, which files to open first, and what waits on the user
- what was raised but not decided, ideas set aside for later, and any offer still open
- anything with a date or a time limit
- rules and decisions the user confirmed that no file holds yet, in their own words
- what is easy to break, what has to happen in a certain order, and any file, folder or process still in use`

function compactSoon($: EngineInterface, args: string) {
  // The compaction waits for the session to be idle, so awaiting it in a hook would never end.
  $.clock.after(0, () => {
    $.command.run({ command: 'compact', args }).catch((err) => $.ui.toast(`Compacting failed: ${err.message}`))
  })
  return { text: 'Compacting this session.' }
}

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: NAME, description: 'Compact this session now, and keep what the work still needs.', argumentHint: '[what else to keep]' })
    return next(e)
  })

  on('command.run', { command: NAME }, ($, e) => compactSoon($, e.args))

  // The earlier way to type it, `/321 -Compact`, runs the command 321.
  on('command.run', { command: '321' }, ($, e, next) => {
    const typed = /^-compact(?:\s+([\s\S]*))?$/i.exec(e.args.trim())
    return typed ? compactSoon($, typed[1] ?? '') : next(e)
  })

  // A subagent's own compaction is left alone, since none of this is about its work.
  on('session.compact', (_$, e, next) =>
    e.agentId ? next(e) : next({ ...e, instructions: [KEEP, e.instructions].filter(Boolean).join('\n\n') }),
  )
}
