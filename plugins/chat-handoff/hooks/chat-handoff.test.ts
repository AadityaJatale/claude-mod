import { expect, mock, test } from 'claude-code/testing'

import { digest, filesTouched, noteFrom } from './note'

const NOTE = '## Goal\n- Ship the login page\n## Next steps\n- Add the tests for the form'

test('digest, files and the note are built from the rows', async () => {
  const rows = [
    { role: 'user' as const, text: 'Build the login page', toolUses: [] },
    {
      role: 'assistant' as const,
      text: 'Done.',
      toolUses: [
        { tool: 'Write', input: { file_path: 'src/login.tsx' } },
        { tool: 'Edit', input: { file_path: 'src/app.tsx' } },
        { tool: 'Read', input: { file_path: 'src/login.tsx' } },
      ],
    },
  ]
  expect(filesTouched(rows)).toEqual(['src/app.tsx', 'src/login.tsx'])
  expect(digest(rows)).toBe('USER: Build the login page\nASSISTANT: Done. [tools: Write, Edit, Read]')
  expect(noteFrom('too short', [])).toBeUndefined()
  const note = noteFrom(NOTE, ['src/login.tsx'])
  expect(note).toContain('Handoff note from the previous chat')
  expect(note).toContain('- src/login.tsx')
})

test('the command asks to move to a fresh chat, and leaves the note for /clear when refused', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'chat-handoff-refresh' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: string }).text ?? JSON.stringify(e)))
    return { value: undefined }
  })
  on('session.messages', () => ({
    value: [
      { role: 'user', text: 'Build the login page', toolUses: [] },
      { role: 'assistant', text: 'Working on it.', toolUses: [] },
    ],
  }))
  on('model.complete', () => ({
    value: {
      isAnswered: true,
      text: NOTE,
      model: 'sonnet',
      usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    },
  }))
  // The kit cannot stand for a swap that binds a new chat, so the host here refuses it, as the desktop app may.
  const loaded: unknown[] = []
  on('session.load', (_, e) => {
    loaded.push(e)
    return { skip: 'not in this host' }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const moved = await $.command.run({ command: 'chat-handoff-refresh', args: '' } as never)
  expect(moved.text).toContain('Moving to a fresh chat')
  await clock.advance(500)
  expect(JSON.stringify(loaded[0])).toContain('Ship the login page')
  expect(toasts.at(-1)).toContain('run /clear')
})
