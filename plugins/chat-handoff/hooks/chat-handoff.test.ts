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

test('the command puts the handoff prompt in this chat\'s box and keeps nothing for another session', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'chat-handoff-refresh' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.toast', () => ({ value: undefined }))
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
  const loaded: unknown[] = []
  on('session.load', (_, e) => {
    loaded.push(e)
    return { skip: 'not expected' }
  })
  const filled: string[] = []
  on('prompt.fill', (_, e) => {
    filled.push((e as { text: string }).text)
    return { isFilled: true }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const done = await $.command.run({ command: 'chat-handoff-refresh', args: '' } as never)
  expect(done.text).toContain('put in the prompt box')
  expect(filled.length).toBe(1)
  expect(filled[0]).toContain('Ship the login page')
  expect(loaded.length).toBe(0)

  // another session opening later gets nothing
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.advance(60_000)
  expect(filled.length).toBe(1)
})

test('the bar hides and shows within half a second of the Mod Panel switch', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'chat-handoff-refresh' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('env.get', () => ({ value: 'C:/home' }))
  let switches = '{ "chat-handoff": false }'
  on('fs.read', (_, e) => {
    const path = String((e as { path: string }).path)
    if (path.endsWith('switches.json')) return { value: switches }
    return { value: '{ "modules": ["./register.tsx"] }' }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const hidden = await $.ui.mount({ plugin: 'chat-handoff', component: 'AbovePrompt', props: {}, surface: 'terminal' } as never)
  expect(await hidden.find({ type: 'Button' })).toBeUndefined()
  await hidden.unmount()

  switches = '{}'
  await clock.advance(600)
  const shown = await $.ui.mount({ plugin: 'chat-handoff', component: 'AbovePrompt', props: {}, surface: 'terminal' } as never)
  expect((await shown.find({ type: 'Button' }))?.props.label).toContain('Handoff prompt')
  await shown.unmount()

  switches = '{ "chat-handoff": false }'
  await clock.advance(600)
  const off = await $.command.run({ command: 'chat-handoff-refresh', args: '' } as never)
  expect(off.text).toContain('Chat Handoff is off')
})
