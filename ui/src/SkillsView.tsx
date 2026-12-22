import { useEffect, useMemo, useState } from 'react'
import { api, type Agent, type Skill } from './api'
import { SOURCE_LABEL, filterSkills, groupByCategory, modelInfo, robotSrc, skillBody, toggle, type SourceFilter } from './skills'

interface Props {
  agents: Agent[]
  skills: Skill[]
  onSave: (a: Agent) => Promise<Agent[]>
  onReload: () => Promise<void>
}

const LIMIT = 80

export function SkillsView({ agents, skills, onSave, onReload }: Props) {
  const [q, setQ] = useState('')
  const [source, setSource] = useState<SourceFilter>('starter')
  const [open, setOpen] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const counts = useMemo(() => ({ all: skills.length, starter: skills.filter((s) => s.source === 'starter').length, yours: skills.filter((s) => s.source === 'yours').length, plugin: skills.filter((s) => s.source === 'plugin').length }), [skills])
  const list = useMemo(() => filterSkills(skills, q, source), [skills, q, source])
  const shown = more ? list : list.slice(0, LIMIT)
  const tabs: [SourceFilter, string][] = [['starter', 'Hangar starter'], ['yours', 'Your skills'], ['plugin', 'From plugins'], ['all', 'All']]

  const setFor = async (agent: Agent, id: string, on: boolean) => {
    setError(null)
    try {
      await onSave({ ...agent, skills: toggle(agent.skills, id, on) })
    } catch (e) {
      setError(String(e))
    }
  }

  return (
    <div className="stack wrap-pad">
      <section className="panel pad" aria-labelledby="lib-h">
        <div className="row between">
          <div>
            <h1 id="lib-h">Skill library</h1>
            <p className="muted">Tick a skill under an agent's name to switch it on for that agent. Changes are saved straight away.</p>
          </div>
          <button type="button" className="btn" onClick={onReload}>Look for new skills</button>
        </div>
        <div className="row filters">
          <label htmlFor="lib-q" className="sr-only">Search skills</label>
          <input id="lib-q" type="search" value={q} onChange={(e) => { setQ(e.target.value); setMore(false) }} placeholder="Search by name, description or plugin" />
          <div role="group" aria-label="Where skills come from" className="seg">
            {tabs.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={source === k} className={source === k ? 'on plain' : ''} onClick={() => { setSource(k); setMore(false) }}>
                {label} <span className="count">{counts[k]}</span>
              </button>
            ))}
          </div>
        </div>
        {agents.length === 0 && <p className="muted">Create an agent first, then switch skills on for it here.</p>}
        {error && <p role="alert" className="error-text">{error}</p>}
      </section>

      {groupByCategory(shown).map(([category, items]) => (
        <section key={category} className="panel" aria-label={category}>
          <h2 className="panel-head">{category}</h2>
          <ul className="skill-list">
            {items.map((s) => (
              <SkillCard key={s.id} skill={s} agents={agents} open={open === s.id} onToggleOpen={() => setOpen(open === s.id ? null : s.id)} onSet={setFor} />
            ))}
          </ul>
        </section>
      ))}
      {list.length === 0 && <p className="muted pad">No skill matches. Try fewer words, or another tab.</p>}
      {list.length > LIMIT && (
        <button type="button" className="btn ghost" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${list.length}`}</button>
      )}
    </div>
  )
}

function SkillCard({ skill, agents, open, onToggleOpen, onSet }: { skill: Skill; agents: Agent[]; open: boolean; onToggleOpen: () => void; onSet: (a: Agent, id: string, on: boolean) => void }) {
  const [text, setText] = useState<string | null>(null)
  useEffect(() => {
    if (open && text === null) api.readSkill(skill.id).then((t) => setText(skillBody(t)), (e) => setText(String(e)))
  }, [open, text, skill.id])
  const users = agents.filter((a) => a.skills.includes(skill.id))

  return (
    <li className="skill">
      <div className="skill-main">
        <div className="skill-title">
          <strong className="mono">{skill.name}</strong>
          <span className={`badge ${skill.source}`}>{skill.source === 'plugin' ? `${SOURCE_LABEL.plugin}: ${skill.plugin}` : SOURCE_LABEL[skill.source]}</span>
          {users.length > 0 && <span className="muted small">On for {users.length}</span>}
        </div>
        <p className="desc">{skill.description || 'No description.'}</p>
        <button type="button" className="link" aria-expanded={open} onClick={onToggleOpen}>{open ? 'Hide instructions' : 'Read the instructions'}</button>
        {open && <pre className="skill-text">{text ?? 'Loading…'}</pre>}
      </div>
      {agents.length > 0 && (
        <fieldset className="agent-checks">
          <legend className="sr-only">Switch {skill.name} on for</legend>
          {agents.map((a) => (
            <label key={a.id} className="agent-check">
              <input type="checkbox" checked={a.skills.includes(skill.id)} onChange={(e) => onSet(a, skill.id, e.target.checked)} />
              <img src={robotSrc(a)} alt="" width="26" height="26" />
              <span style={{ color: modelInfo(a).color }}>{a.name}</span>
            </label>
          ))}
        </fieldset>
      )}
    </li>
  )
}
