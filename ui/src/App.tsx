import { useCallback, useEffect, useState } from 'react'
import { api, isPreview, type Agent, type Skill } from './api'
import { AgentsView } from './AgentsView'
import { SkillsView } from './SkillsView'
import { useUpdate } from './useUpdate'

type View = 'agents' | 'skills'

export function App() {
  const [view, setView] = useState<View>('agents')
  const [agents, setAgents] = useState<Agent[] | null>(null)
  const [skills, setSkills] = useState<Skill[]>([])
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const update = useUpdate()

  useEffect(() => {
    Promise.all([api.listAgents(), api.listSkills()])
      .then(([a, s]) => {
        setAgents(a)
        setSkills(s)
        setSelected(a[0]?.id ?? null)
      })
      .catch((e) => setError(String(e)))
  }, [])

  const save = useCallback(async (agent: Agent) => {
    const all = await api.saveAgent(agent)
    setAgents(all)
    return all
  }, [])

  const remove = useCallback(async (id: string) => {
    const all = await api.deleteAgent(id)
    setAgents(all)
    setSelected(all[0]?.id ?? null)
  }, [])

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <img src="/robots/opus.webp" alt="" width="34" height="34" />
          <span>Hangar</span>
          {isPreview && <span className="tag">Browser preview: changes are not saved</span>}
        </div>
        {update.ready && (
          <button type="button" className="btn update" onClick={() => void update.restart()} title={update.problem ?? 'Downloaded and checked against Hangar\'s signing key. Hangar restarts to finish.'}>
            {update.problem ? 'Update failed, try again' : `Restart to update to ${update.ready}`}
          </button>
        )}
        <nav aria-label="Main" className="tabs">
          <button type="button" aria-current={view === 'agents' ? 'page' : undefined} onClick={() => setView('agents')}>
            Agents
          </button>
          <button type="button" aria-current={view === 'skills' ? 'page' : undefined} onClick={() => setView('skills')}>
            Skill library
          </button>
        </nav>
      </header>
      {error && (
        <p role="alert" className="banner error">
          {error}
        </p>
      )}
      {agents === null && !error && <p className="muted pad">Loading…</p>}
      {agents !== null && view === 'agents' && (
        <AgentsView agents={agents} skills={skills} selected={selected} onSelect={setSelected} onSave={save} onDelete={remove} onOpenLibrary={() => setView('skills')} />
      )}
      {agents !== null && view === 'skills' && <SkillsView agents={agents} skills={skills} onSave={save} onReload={async () => setSkills(await api.reloadSkills())} />}
    </div>
  )
}
