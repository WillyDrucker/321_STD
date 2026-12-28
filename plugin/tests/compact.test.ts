// compact.test.ts - that `/321-Compact` puts Claude's own command with our brief in the prompt box, that every
// other compaction is told the same, and that a summary Claude wrote ahead of time still gets used.

import { expect, test } from 'claude-code/testing'

const OPENING = 'Write the summary for someone who never saw this conversation.'
const messages = [{ role: 'user' as const, text: 'hello', toolUses: [] }]
// How a turn ends, the main conversation's or a subagent's.
const over = (agentId?: string) => ({ answer: 'Done.', durationMs: 1, isAborted: false, turnId: 'one', reason: 'answer', agentId }) as const
// A command as the person types it.
const typed = (command: string, args = '') => ({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }) as const

test('/321-Compact puts the command, the brief and the extra words in the box, and says so where there is none', async ($, on) => {
  let box = '', hasBox = true
  on('prompt.fill', (_$, e) => {
    if (hasBox) box = e.text
    return { isFilled: hasBox, text: box, cursor: box.length }
  })
  expect((await $.command.run(typed('321-Compact'))).text).toContain('Press Enter')
  expect(box.startsWith(`/compact ${OPENING}`)).toBe(true)
  await $.command.run(typed('321-Compact', 'the login work'))
  expect(box.endsWith('\n- the login work')).toBe(true)
  hasBox = false
  expect((await $.command.run(typed('321-Compact'))).text).toContain('Type /compact')
})

test('a compaction gets the brief once, a changed one stays as it is, and so does a subagent\'s', async ($, on) => {
  const told: (string | undefined)[] = []
  on('session.compact', (_$, e) => {
    told.push(e.instructions)
    return { skip: 'only a test' }
  })
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  await $.turn.complete(over())
  const fromTheBox = `${OPENING} Besides the usual, keep:\n- the login work`
  await $.session.compact({ trigger: 'auto', messages })
  await $.session.compact({ trigger: 'manual', instructions: 'keep the login work', messages })
  await $.session.compact({ trigger: 'manual', instructions: fromTheBox, messages })
  await $.session.compact({ trigger: 'auto', agentId: 'helper', instructions: 'its own', messages })
  expect(told.length).toBe(4)
  expect(told[0]?.startsWith(OPENING)).toBe(true)
  expect(told[1]?.startsWith(OPENING) && told[1].endsWith('\n\nkeep the login work')).toBe(true)
  expect(told[2]).toBe(fromTheBox)
  expect(told[3]).toBe('its own')
})

test('a summary written ahead gets the brief, and what puts it in place is left alone until a turn is over', async ($, on) => {
  const told: string[] = []
  let isRefused = false
  on('session.compact', (_$, e) => {
    told.push(`${e.trigger}: ${e.instructions === undefined ? 'nothing' : e.instructions.startsWith(OPENING) ? 'the brief' : e.instructions}`)
    return isRefused ? { skip: 'only a test' } : { messages }
  })
  on('turn.complete', (_$, e) => ({ text: e.answer }))
  const compact = async (trigger: 'precompute' | 'auto' | 'manual', instructions?: string) => {
    await $.session.compact({ trigger, instructions, messages })
    return told.at(-1)
  }

  // One can be there from before the start.
  expect(await compact('auto')).toBe('auto: nothing')
  await $.turn.complete(over())
  expect(await compact('auto')).toBe('auto: the brief')

  expect(await compact('precompute')).toBe('precompute: the brief')
  await $.turn.complete(over('helper'))
  expect(await compact('auto')).toBe('auto: nothing')
  expect(await compact('manual')).toBe('manual: nothing')
  expect(await compact('manual', 'keep the login work')).toBe('manual: the brief')
  await $.turn.complete(over())
  expect(await compact('auto')).toBe('auto: the brief')

  isRefused = true
  await compact('precompute')
  expect(await compact('auto')).toBe('auto: the brief')
})
