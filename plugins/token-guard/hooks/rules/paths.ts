export const norm = (p: string): string => p.replace(/\\/g, '/').toLowerCase()

export const splitPath = (p: string): string[] => norm(p).split('/').filter(Boolean)

export const extOf = (name: string): string => {
  const i = name.lastIndexOf('.')
  return i > 0 ? name.slice(i + 1) : ''
}
