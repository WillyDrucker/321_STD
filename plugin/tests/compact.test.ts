import { expect, mock, test } from 'claude-code/testing'

test('/321 -Compact compacts by itself and passes the extra words on', async ($, on) => {
  const clock = mock.clock(on)
  const ran: string[][] = []
  on('command.run', (_$, e) => {
    ran.push([e.command, e.args])
    return { text: 'done' }
  })
  const answer = await $.command.run({ command: '321', args: '-Compact keep the login work' })
  expect(answer.text).toBe('Compacting this session.')
  expect(ran).toEqual([])
  await clock.advance(1)
  expect(ran).toEqual([['compact', 'keep the login work']])
  await $.command.run({ command: '321', args: '-compact' })
  await clock.advance(1)
  expect(ran[1]).toEqual(['compact', ''])
})

test('every other /321 command goes on to its runbook', async ($, on) => {
  const seen: string[] = []
  on('command.run', (_$, e) => {
    seen.push(`${e.command} ${e.args}`)
    return { text: 'the runbook' }
  })
  for (const args of ['', '-Update', '-Update -FULL', '-Compactor', '-Compact-Notes']) {
    expect((await $.command.run({ command: '321', args })).text).toBe('the runbook')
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
