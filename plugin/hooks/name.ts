// name.ts - names a new chat after its project, so every list says where it belongs: on the phone, in VS Code, and
// where sessions write to each other. Without it a chat has the PC's name and two odd words. The first message
// completes it, and one that is a name itself, such as "my-project Session A", becomes the name. Nothing else changes one.

import type { Register } from 'claude-code'

const LONGEST = 50

export const register: Register = (on) => {
  let project = ''

  on('classic.SessionStart', async ($, e, next) => {
    const done = await next(e)
    if (e.source !== 'startup' || e.session_title) return done
    // What the project calls itself, or its folder's name.
    const index = await $.fs.read('AIDOCS/_index.json').then(JSON.parse).catch(() => ({}))
    project = String(index.project_name || e.cwd.split(/[\\/]/).filter(Boolean).at(-1) || '')
    return project ? { ...done, sessionTitle: project } : done
  })

  on('classic.UserPromptSubmit', async (_$, e, next) => {
    const done = await next(e)
    if (!project || e.session_title !== project) return done
    // Without what VS Code sends along on the open file.
    const said = e.prompt.replace(/<([\w-]+)[^>]*>[\s\S]*?<\/\1>/g, '').trim().split('\n')[0]?.trim() ?? ''
    if (!said) return done
    const isName = said.length <= LONGEST && said.toLowerCase().startsWith(project.split('-')[0]!.toLowerCase())
    const short = said.length <= LONGEST ? said : `${said.slice(0, LONGEST).replace(/\s+\S*$/, '')}…`
    return { ...done, sessionTitle: isName ? said : `${project}: ${short}` }
  })
}
