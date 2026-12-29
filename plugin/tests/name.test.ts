// name.test.ts - that a new chat is called after its project, that the first message completes the name or becomes it,
// and that a chat with a name keeps it.

import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

const cwd = '/work/my-project'
/** Claude Code beneath the plugin, in a folder with this registry or with none. */
const inFolder = (on: On, index?: object) => {
  on('classic.SessionStart', () => ({}))
  on('classic.UserPromptSubmit', () => ({}))
  on('fs.read', () => {
    if (!index) throw new Error('There is no such file.')
    return { value: JSON.stringify(index) }
  })
}

test('a new chat is called after its project', async ($, on) => {
  inFolder(on, { project_name: 'my-project' })
  expect((await $.classic.SessionStart({ source: 'startup', cwd: `${cwd}/.claude/worktrees/audit` })).sessionTitle).toBe('my-project')
})

test('a folder without a project gives its own name', async ($, on) => {
  inFolder(on)
  expect((await $.classic.SessionStart({ source: 'startup', cwd: '/work/some-tool/' })).sessionTitle).toBe('some-tool')
})

test('a chat with a name keeps it, and so does one that goes on', async ($, on) => {
  inFolder(on, { project_name: 'my-project' })
  expect((await $.classic.SessionStart({ source: 'startup', cwd, session_title: 'The login' })).sessionTitle).toBe(undefined)
  for (const source of ['resume', 'clear', 'compact', 'fork'] as const) expect((await $.classic.SessionStart({ source, cwd })).sessionTitle).toBe(undefined)
  expect((await $.classic.UserPromptSubmit({ prompt: 'Where do we stand?', session_title: 'my-project' })).sessionTitle).toBe(undefined)
})

test('the first message completes the name, or becomes it', async ($, on) => {
  inFolder(on, { project_name: 'my-project' })
  await $.classic.SessionStart({ source: 'startup', cwd })
  const after = async (prompt: string, session_title = 'my-project') => (await $.classic.UserPromptSubmit({ prompt, session_title })).sessionTitle
  expect(await after('Where do we stand?')).toBe('my-project: Where do we stand?')
  expect(await after('my-project Session A')).toBe('my-project Session A')
  expect(await after('my scraper')).toBe('my scraper')
  expect(await after('<ide_opened_file>The user opened a.md</ide_opened_file>\nFix the prices\nand the pharmacies')).toBe('my-project: Fix the prices')
  expect(await after('Read every provider once more and then look at what changed since')).toBe('my-project: Read every provider once more and then look at…')
  expect(await after('  ')).toBe(undefined)
  expect(await after('Where do we stand?', 'my-project: Where do we stand?')).toBe(undefined)
})
