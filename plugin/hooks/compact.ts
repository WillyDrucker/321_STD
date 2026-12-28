// compact.ts - Claude's own /compact, with our brief on what to keep. `/321-Compact` puts both into the prompt
// box, so a person sees the brief, can add to it, and starts it with Enter. Every other compaction of the main
// conversation gets the brief by itself. If a hook fails, Claude Code goes on as it would without the plugin.

import type { Register } from 'claude-code'

const NAME = '321-Compact'
const OPENING = 'Write the summary for someone who never saw this conversation.'
const BRIEF = `${OPENING} Besides the usual, keep:
- what comes next, which files to open first, and what waits on the user
- what was raised but not decided, ideas set aside for later, and any offer still open
- anything with a date or a time limit
- rules and decisions the user confirmed that no file holds yet, in their own words
- what is easy to break, what has to happen in a certain order, and any file, folder or process still in use`

export const register: Register = (on) => {
  on('session.start', async ($, e, next) => {
    // Typed while Claude works, it fills the box at once, not when the turn is over.
    await $.command.register({ name: NAME, description: 'Compact this session, with a brief on what to keep that you see first.', immediate: true })
    return next(e)
  })

  // The person starts it, not the plugin: VS Code shows no progress for a compaction a plugin runs.
  on('command.run', { command: NAME }, async ($, e) => {
    const { isFilled } = await $.prompt.fill({ text: `/compact ${[BRIEF, e.args.trim()].filter(Boolean).join('\n- ')}` })
    return { text: isFilled ? 'Press Enter to compact with this brief. Add a line first if something else has to stay.' : 'Type /compact here. The brief on what to keep goes along by itself.' }
  })

  // While a session rests, Claude writes a summary ahead of time and puts it in place when the person is back. It only
  // takes that one if nothing is asked of it by then. So the brief goes along when it's written, and the next
  // compaction stays untouched until a turn is over. After a start too, since one can be there from before.
  let isWrittenAhead = true

  // A subagent's own compaction is left alone, and a brief from the box stays the way the person left it.
  on('session.compact', async (_$, e, next) => {
    const isAhead = e.trigger === 'precompute'
    if (e.agentId || e.instructions?.startsWith(OPENING) || (isWrittenAhead && !isAhead && !e.instructions)) return next(e)
    const done = await next({ ...e, instructions: [BRIEF, e.instructions].filter(Boolean).join('\n\n') })
    if (isAhead) isWrittenAhead = !done.skip
    return done
  })

  on('turn.complete', (_$, e, next) => {
    if (!e.agentId) isWrittenAhead = false
    return next(e)
  })
}
