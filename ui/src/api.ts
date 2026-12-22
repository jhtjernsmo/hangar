// Typed wrapper around the Rust commands in src-tauri/src/lib.rs.
// Outside Tauri (plain `npm run dev` in a browser, or tests) the preview backend stands in.
import { invoke } from '@tauri-apps/api/core'
import * as preview from './previewBackend'

/** Any id `claude --model` accepts: a Claude model, an alias, or a local model's name. */
export type Model = string
export type Provider = { kind: 'claude' } | { kind: 'local'; baseUrl: string }
export type Effort = 'low' | 'medium' | 'high'
export type Decision = 'allow' | 'ask' | 'block'

export interface Rules {
  ownFolder: Decision
  outsideFolder: Decision
  secrets: Decision
  install: Decision
  commands: Decision
  internet: Decision
  push: Decision
}

export interface Agent {
  id: string
  name: string
  model: Model
  provider: Provider
  effort: Effort
  folder: string
  rules: Rules
  skills: string[]
  instructions: string
}

export type SkillSource = 'starter' | 'yours' | 'plugin'

export interface Skill {
  id: string
  name: string
  description: string
  category: string
  source: SkillSource
  plugin: string | null
  path: string | null
}

const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

function call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  if (inTauri) return invoke<T>(cmd, args)
  return Promise.resolve().then(() => preview.handle(cmd, args) as T)
}

export const api = {
  listAgents: () => call<Agent[]>('list_agents'),
  saveAgent: (agent: Agent) => call<Agent[]>('save_agent', { agent }),
  deleteAgent: (id: string) => call<Agent[]>('delete_agent', { id }),
  listSkills: () => call<Skill[]>('list_skills'),
  reloadSkills: () => call<Skill[]>('reload_skills'),
  readSkill: (id: string) => call<string>('read_skill', { id }),
  pickFolder: () => call<string | null>('pick_folder'),
  listLocalModels: (baseUrl: string) => call<string[]>('list_local_models', { baseUrl }),
}

export const isPreview = !inTauri
