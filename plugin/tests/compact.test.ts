import { expect, mock, test } from 'claude-code/testing'

// A command as the person types it.
const typed = (command: string, args = '') => ({ command, args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } }) as const

test('/321-Compact, and /321 -Compact as before, compact by themselves and pass the extra words on', async ($, on) => {
  const clock = mock.clock(on)
  const ran: string[][] = []
  on('command.run', (_$, e) => {
    ran.push([e.command, e.args])
    return { text: 'done' }
  })
  for (const [command, args, words] of [
    ['321-Compact', 'keep the login work', 'keep the login work'],
    ['321-Compact', '', ''],
    ['321', '-Compact keep the login work', 'keep the login work'],
    ['321', '-compact', ''],
  ] as const) {
    ran.length = 0
    expect((await $.command.run(typed(command, args))).text).toBe('Compacting this session.')
    expect(ran).toEqual([])
    await clock.advance(1)
    expect(ran).toEqual([['compact', words]])
  }
})

test('every other command typed the earlier way goes on to the project', async ($, on) => {
  const seen: string[] = []
  on('command.run', (_$, e) => {
    seen.push(`${e.command} ${e.args}`)
    return { text: 'the project' }
  })
  for (const args of ['', '-Update', '-Update -FULL', '-Compactor', '-Compact-Notes']) {
    expect((await $.command.run(typed('321', args))).text).toBe('the project')
  }
  expect(seen).toEqual(['321 ', '321 -Update', '321 -Update -FULL', '321 -Compactor', '321 -Compact-Notes'])
})

test('a compaction is told what to keep, ahead of what the user typed', async ($, on) => {
  const told: (string | undefined)[] = []
  on('session.compact', (_$, e) => {
    told.push(e.instructions)
    return { skip: 'only a test' }
  })
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hello', toolUses: [] }] })
  await $.session.compact({ trigger: 'manual', instructions: 'keep the login work', messages: [{ role: 'user', text: 'hello', toolUses: [] }] })
  expect(told[0]).toContain('what comes next')
  expect(told[1]).toContain('what comes next')
  expect(told[1]?.endsWith('\n\nkeep the login work')).toBe(true)
})

test("a subagent's compaction is left as it was", async ($, on) => {
  const told: (string | undefined)[] = []
  on('session.compact', (_$, e) => {
    told.push(e.instructions)
    return { skip: 'only a test' }
  })
  await $.session.compact({ trigger: 'auto', agentId: 'helper', messages: [{ role: 'user', text: 'hello', toolUses: [] }] })
  expect(told).toEqual([undefined])
})
