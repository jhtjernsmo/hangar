// Small pure helpers for skills and agents, kept apart from the components so they can be tested.
import type { Agent, Decision, Effort, Model, Rules, Skill, SkillSource } from './api'

type Robot = 'fable' | 'opus' | 'sonnet' | 'haiku' | 'unknown' | 'process'

/** Quick picks for the current Claude models. Any other model id can be typed in. */
export const MODELS: { id: Model; robot: Robot; name: string; note: string; color: string }[] = [
  { id: 'claude-fable-5-2', robot: 'fable', name: 'Fable 5.2', note: 'Hardest problems, takes longer', color: 'var(--fable)' },
  { id: 'claude-opus-5-6', robot: 'opus', name: 'Opus 5.6', note: 'Long coding sessions', color: 'var(--opus)' },
  { id: 'claude-sonnet-5-6', robot: 'sonnet', name: 'Sonnet 5.6', note: 'Fast and capable', color: 'var(--sonnet)' },
  { id: 'claude-haiku-5-5', robot: 'haiku', name: 'Haiku 5.5', note: 'Fastest, for small tasks', color: 'var(--haiku)' },
]

/** Local servers offered as one click; any other address can be typed in. */
export const LOCAL_PRESETS = [
  { name: 'Ollama', url: 'http://localhost:11434' },
  { name: 'LM Studio', url: 'http://localhost:1234' },
]

/** How an agent's model is shown: its robot, a readable name and an accent colour. */
export function modelInfo(a: Pick<Agent, 'model' | 'provider'>): { robot: Robot; name: string; color: string; local: boolean } {
  if (a.provider?.kind === 'local') return { robot: 'process', name: a.model || 'Local model', color: 'var(--fable)', local: true }
  const known = MODELS.find((x) => x.id === a.model)
  if (known) return { ...known, local: false }
  const family = (['fable', 'opus', 'sonnet', 'haiku'] as const).find((f) => a.model.toLowerCase().includes(f))
  const base = family ? MODELS.find((x) => x.robot === family)! : null
  return { robot: base?.robot ?? 'unknown', name: a.model || 'No model', color: base?.color ?? 'var(--soft)', local: false }
}

export const robotSrc = (a: Pick<Agent, 'model' | 'provider'>) => `/robots/${modelInfo(a).robot}.webp`

export const EFFORTS: Effort[] = ['low', 'medium', 'high']
export const DECISIONS: Decision[] = ['allow', 'ask', 'block']

export const RULES: { key: keyof Rules; label: string; hint: string }[] = [
  { key: 'ownFolder', label: 'Change files in its folder', hint: 'Edit, create and delete inside its folder' },
  { key: 'outsideFolder', label: 'Change files outside its folder', hint: 'Anything else on this PC' },
  { key: 'secrets', label: 'Open .env and other secret files', hint: 'Also keys, certificates and the .ssh folder' },
  { key: 'install', label: 'Install packages', hint: 'npm, pip, cargo, winget and similar' },
  { key: 'commands', label: 'Run other commands', hint: 'Builds, tests and scripts' },
  { key: 'internet', label: 'Use the internet', hint: 'Web pages, APIs and git fetch' },
  { key: 'push', label: 'Push to Git', hint: 'Send commits to GitHub or another remote' },
]

export const DEFAULT_RULES: Rules = { ownFolder: 'allow', outsideFolder: 'block', secrets: 'block', install: 'ask', commands: 'ask', internet: 'ask', push: 'block' }

/** Starter skills every new agent begins with; the person can untick them. */
export const DEFAULT_SKILLS = ['hangar:small-diffs', 'hangar:run-tests-before-done', 'hangar:secrets-hygiene', 'hangar:explain-changes']

export function newAgent(id: string): Agent {
  return { id, name: '', model: 'claude-opus-5-6', provider: { kind: 'claude' }, effort: 'medium', folder: '', rules: { ...DEFAULT_RULES }, skills: [...DEFAULT_SKILLS], instructions: '' }
}

export const SOURCE_LABEL: Record<SkillSource, string> = { starter: 'Hangar starter', yours: 'Your skill', plugin: 'Plugin' }

/** Reads name and description from SKILL.md front matter (plain, quoted or folded values). */
export function frontMatter(text: string): { name: string; description: string } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  if (lines[0]?.trim() !== '---') return { name: '', description: '' }
  const end = lines.indexOf('---', 1)
  const block = lines.slice(1, end < 0 ? undefined : end)
  const value = (key: string) => {
    const i = block.findIndex((l) => l.startsWith(`${key}:`))
    if (i < 0) return ''
    let v = block[i].slice(key.length + 1).trim()
    if (['', '>', '|', '>-', '|-'].includes(v)) {
      const more: string[] = []
      for (const l of block.slice(i + 1)) {
        if (!/^\s/.test(l) && l.trim()) break
        more.push(l.trim())
      }
      v = more.join(' ').trim()
    }
    return v.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1').trim()
  }
  return { name: value('name'), description: value('description') }
}

/** The skill's instructions without the front matter. */
export function skillBody(text: string): string {
  const m = text.replace(/^\uFEFF/, '').match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)
  return (m ? text.slice(m[0].length) : text).trim()
}

export type SourceFilter = 'all' | SkillSource

export function filterSkills(skills: Skill[], query: string, source: SourceFilter): Skill[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return skills.filter((s) => {
    if (source !== 'all' && s.source !== source) return false
    const hay = `${s.name} ${s.description} ${s.category} ${s.plugin ?? ''}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}

/** Groups skills by category, keeping the incoming order. */
export function groupByCategory(skills: Skill[]): [string, Skill[]][] {
  const groups = new Map<string, Skill[]>()
  for (const s of skills) groups.set(s.category, [...(groups.get(s.category) ?? []), s])
  return [...groups]
}

export function toggle(list: string[], id: string, on: boolean): string[] {
  const rest = list.filter((x) => x !== id)
  return on ? [...rest, id] : rest
}
