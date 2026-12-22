// Stand-in for the Rust side when the UI runs in a plain browser (npm run dev) or in tests.
// Agents live in memory and are gone on reload. The starter skills are the real files.
import type { Agent, Skill } from './api'
import { frontMatter } from './skills'

const files = import.meta.glob('../../crates/hangar-core/starter-skills/*/SKILL.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const index = Object.values(import.meta.glob('../../crates/hangar-core/src/starter.rs', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)[0] ?? ''
const categories = new Map([...index.matchAll(/\("([^"]+)", "([^"]+)", include_str!/g)].map((m) => [m[1], m[2]]))

const starter: Skill[] = Object.entries(files).map(([path, text]) => {
  const name = path.split('/').at(-2) ?? ''
  return { id: `hangar:${name}`, name, description: frontMatter(text).description, category: categories.get(name) ?? 'Other', source: 'starter', plugin: null, path: null }
})

// Two made-up installed skills so the preview shows every kind.
const installed: Skill[] = [
  { id: 'design-notes', name: 'design-notes', description: 'Preview only: an example of a skill from your own Claude Code skills folder.', category: 'Your skills', source: 'yours', plugin: null, path: null },
  { id: 'toolkit:code-review', name: 'code-review', description: 'Preview only: an example of a skill that comes with an installed plugin.', category: 'toolkit', source: 'plugin', plugin: 'toolkit', path: null },
]

let agents: Agent[] = []

export function reset(start: Agent[] = []) {
  agents = structuredClone(start)
}

function validate(a: Agent) {
  if (!a.name.trim()) throw 'Give the agent a name.'
  if (!a.folder.trim()) throw 'Choose the folder the agent works in.'
}

export function handle(cmd: string, args: Record<string, unknown>): unknown {
  const skills = [...starter, ...installed]
  switch (cmd) {
    case 'list_agents':
      return structuredClone(agents)
    case 'save_agent': {
      const a = args.agent as Agent
      validate(a)
      const i = agents.findIndex((x) => x.id === a.id)
      if (i >= 0) agents[i] = structuredClone(a)
      else agents.push(structuredClone(a))
      return structuredClone(agents)
    }
    case 'delete_agent':
      agents = agents.filter((a) => a.id !== args.id)
      return structuredClone(agents)
    case 'list_skills':
    case 'reload_skills':
      return skills
    case 'read_skill': {
      const s = skills.find((k) => k.id === args.id)
      if (!s) throw 'That skill is no longer installed.'
      const file = Object.entries(files).find(([p]) => p.split('/').at(-2) === s.name && s.source === 'starter')
      return file ? file[1] : `---\nname: ${s.name}\ndescription: ${s.description}\n---\n`
    }
    case 'pick_folder':
      return 'C:\\Users\\you\\source\\repos\\example'
    case 'list_local_models':
      return ['gemma4', 'qwen3.5:32b']
    default:
      throw `Unknown command ${cmd}`
  }
}
