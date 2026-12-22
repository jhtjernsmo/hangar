import { describe, expect, it } from 'vitest'
import type { Skill } from './api'
import { filterSkills, frontMatter, groupByCategory, modelInfo, newAgent, skillBody, toggle } from './skills'

const sk = (id: string, source: Skill['source'], category: string, description = ''): Skill => ({ id, name: id.split(':').at(-1)!, description, category, source, plugin: null, path: null })

describe('frontMatter', () => {
  it('reads plain, quoted and folded values', () => {
    expect(frontMatter('---\nname: a\ndescription: Does a.\n---\nbody')).toEqual({ name: 'a', description: 'Does a.' })
    expect(frontMatter("---\nname: \"b\"\ndescription: 'Q.'\n---")).toEqual({ name: 'b', description: 'Q.' })
    expect(frontMatter('---\nname: c\ndescription: >\n  one\n  two.\nx: 1\n---')).toEqual({ name: 'c', description: 'one two.' })
  })
  it('strips front matter from the body', () => {
    expect(skillBody('---\nname: a\n---\n\nDo it.\n')).toBe('Do it.')
  })
})

describe('filterSkills', () => {
  const all = [sk('hangar:test-first', 'starter', 'Testing', 'Write a failing test'), sk('mine', 'yours', 'Your skills', 'Design notes'), sk('ecc:plan', 'plugin', 'ecc', 'Plan work')]
  it('matches every word anywhere', () => {
    expect(filterSkills(all, 'failing test', 'all').map((s) => s.id)).toEqual(['hangar:test-first'])
    expect(filterSkills(all, 'ecc', 'all').map((s) => s.id)).toEqual(['ecc:plan'])
  })
  it('filters by source', () => {
    expect(filterSkills(all, '', 'yours').map((s) => s.id)).toEqual(['mine'])
  })
  it('groups by category in order', () => {
    expect(groupByCategory(all).map(([c]) => c)).toEqual(['Testing', 'Your skills', 'ecc'])
  })
})

describe('agents', () => {
  it('toggle adds once and removes', () => {
    expect(toggle(['a'], 'a', true)).toEqual(['a'])
    expect(toggle(['a', 'b'], 'a', false)).toEqual(['b'])
  })
  it('a new agent starts careful, with a few starter skills', () => {
    const a = newAgent('x')
    expect(a.rules.secrets).toBe('block')
    expect(a.rules.install).toBe('ask')
    expect(a.skills.every((s) => s.startsWith('hangar:'))).toBe(true)
  })
})

describe('modelInfo', () => {
  it('gives known, family and local models a robot', () => {
    expect(modelInfo({ model: 'claude-opus-5-6', provider: { kind: 'claude' } }).robot).toBe('opus')
    expect(modelInfo({ model: 'claude-sonnet-4-5', provider: { kind: 'claude' } }).robot).toBe('sonnet')
    expect(modelInfo({ model: 'something-new', provider: { kind: 'claude' } }).robot).toBe('unknown')
    const l = modelInfo({ model: 'qwen3.5:32b', provider: { kind: 'local', baseUrl: 'http://localhost:11434' } })
    expect([l.robot, l.name, l.local]).toEqual(['process', 'qwen3.5:32b', true])
  })
})
