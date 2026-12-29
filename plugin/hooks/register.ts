// register.ts - what the plugin adds to Claude Code: /321-Compact with its brief, and names for new chats. Claude Code
// takes one module from a plugin, so this one passes on to both.

import type { Register } from 'claude-code'
import { register as compact } from './compact.ts'
import { register as name } from './name.ts'

export const register: Register = (on, options) => {
  compact(on, options)
  name(on, options)
}
