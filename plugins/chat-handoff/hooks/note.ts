// Pure parts of Chat Handoff: a compact digest of the conversation, the instruction for the note,
// and the note's final form.

export type Row = {
  role: 'user' | 'assistant'
  text: string
  toolUses: readonly { tool: string; input: Record<string, unknown> }[]
}

const MAX_DIGEST = 60_000
const MAX_ROW = 1_500

const PATH_KEYS = ['file_path', 'path', 'notebook_path']

/** Files the conversation's tools wrote or read, most recent last, without repeats. */
export function filesTouched(rows: readonly Row[]): string[] {
  const seen = new Set<string>()
  for (const row of rows) {
    for (const use of row.toolUses) {
      for (const key of PATH_KEYS) {
        const v = use.input[key]
        if (typeof v === 'string' && v) {
          seen.delete(v)
          seen.add(v)
        }
      }
    }
  }
  return [...seen].slice(-40)
}

/** The conversation as plain lines, newest kept when it is too long. */
export function digest(rows: readonly Row[]): string {
  const lines = rows.map(row => {
    const tools = row.toolUses.length ? ` [tools: ${[...new Set(row.toolUses.map(u => u.tool))].join(', ')}]` : ''
    const text = row.text.length > MAX_ROW ? `${row.text.slice(0, MAX_ROW)} …` : row.text
    return `${row.role === 'user' ? 'USER' : 'ASSISTANT'}: ${text.trim()}${tools}`
  })
  const out: string[] = []
  let size = 0
  for (const line of [...lines].reverse()) {
    size += line.length + 1
    if (size > MAX_DIGEST) break
    out.unshift(line)
  }
  return out.join('\n')
}

export function promptFor(rows: readonly Row[], focus: string): string {
  return [
    'Below is a conversation between a person and their coding assistant. It is being moved to a fresh chat.',
    'Write the handoff note the fresh chat starts from, so the work can go on without the old conversation.',
    'Use these headings, leaving out any with nothing under it: Goal, Done so far, Current state, Decisions and',
    'preferences, Next steps, Open questions. Short bullet points. Keep exact file paths, commands, names, numbers',
    'and error messages. Do not invent anything the conversation does not say. Reply with the note alone.',
    focus ? `The person wants the fresh chat to focus on: ${focus}` : '',
    '',
    '<conversation>',
    digest(rows),
    '</conversation>',
  ]
    .filter(line => line !== '')
    .join('\n')
}

/** The first message of the fresh chat, or undefined when the model's answer is unusable. */
export function noteFrom(answer: string, files: readonly string[]): string | undefined {
  const body = answer.trim().replace(/^```(?:markdown)?\n([\s\S]*)\n```$/, '$1').trim()
  if (body.length < 40) return undefined
  const fileList = files.length ? `\n\n## Files touched\n${files.map(f => `- ${f}`).join('\n')}` : ''
  return `This chat continues earlier work. Handoff note from the previous chat:\n\n${body}${fileList}\n\nRead it, then carry on with the next steps. Ask if anything is unclear.`
}
