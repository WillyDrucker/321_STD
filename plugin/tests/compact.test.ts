// compact.test.ts - that `/321-Compact` compacts by itself, and what every compaction is told to keep.

import { expect, mock, test } from 'claude-code/testing'

// A command as the person types it.
const typed = (command: string, args = '') => ({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }) as const

test('/321-Compact compacts by itself and passes the extra words on', async ($, on) => {
  const clock = mock.clock(on)
  const ran: string[][] = []
  on('command.run', (_$, e) => {
    ran.push([e.command, e.args])
    return { text: 'done' }
  })
  for (const words of ['keep the login work', '']) {
    ran.length = 0
    expect((await $.command.run(typed('321-Compact', words))).text).toBe('Compacting this session.')
    expect(ran).toEqual([])
    await clock.advance(1)
    expect(ran).toEqual([['compact', words]])
  }
})

test("a compaction is told what to keep, ahead of what the user typed, and a subagent's is left as it was", async ($, on) => {
  const told: (string | undefined)[] = []
  on('session.compact', (_$, e) => {
    told.push(e.instructions)
    return { skip: 'only a test' }
  })
  const messages = [{ role: 'user' as const, text: 'hello', toolUses: [] }]
  await $.session.compact({ trigger: 'auto', messages })
  await $.session.compact({ trigger: 'manual', instructions: 'keep the login work', messages })
  await $.session.compact({ trigger: 'auto', agentId: 'helper', instructions: 'its own', messages })
  expect(told.length).toBe(3)
  expect(told[0]).toContain('what comes next')
  expect(told[1]).toContain('what comes next')
  expect(told[1]?.endsWith('\n\nkeep the login work')).toBe(true)
  expect(told[2]).toBe('its own')
})
