import { useEffect, useMemo, useRef, useState } from 'react'
import { api, type Agent, type Decision, type Effort, type Skill } from './api'
import { DECISIONS, EFFORTS, LOCAL_PRESETS, MODELS, RULES, SOURCE_LABEL, filterSkills, modelInfo, newAgent, robotSrc, toggle } from './skills'

interface Props {
  agents: Agent[]
  skills: Skill[]
  selected: string | null
  onSelect: (id: string | null) => void
  onSave: (a: Agent) => Promise<Agent[]>
  onDelete: (id: string) => Promise<void>
  onOpenLibrary: () => void
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function AgentsView({ agents, skills, selected, onSelect, onSave, onDelete, onOpenLibrary }: Props) {
  const [creating, setCreating] = useState(agents.length === 0)
  const [fresh, setFresh] = useState(() => newAgent(crypto.randomUUID()))
  const current = agents.find((a) => a.id === selected) ?? null

  const startNew = () => {
    setFresh(newAgent(crypto.randomUUID()))
    setCreating(true)
    onSelect(null)
  }

  return (
    <div className="split">
      <aside className="panel roster" aria-label="Your agents">
        {agents.map((a) => {
          const m = modelInfo(a)
          const on = !creating && a.id === selected
          return (
            <button key={a.id} type="button" className="roster-item" aria-pressed={on} style={{ boxShadow: on ? `inset 3px 0 0 ${m.color}` : undefined }} onClick={() => { setCreating(false); onSelect(a.id) }}>
              <img src={robotSrc(a)} alt="" className="thumb" />
              <span className="roster-text">
                <strong>{a.name}</strong>
                <span style={{ color: m.color }}>{m.name}</span>
                <span className="muted">{a.skills.length} {a.skills.length === 1 ? 'skill' : 'skills'} on</span>
              </span>
            </button>
          )
        })}
        <div className="pad-sm">
          <button type="button" className="btn dashed wide" aria-pressed={creating} onClick={startNew}>
            New agent
          </button>
        </div>
      </aside>
      <main className="main">
        {creating || !current ? (
          <Editor key={fresh.id} initial={fresh} isNew skills={skills} onOpenLibrary={onOpenLibrary}
            onSave={async (a) => { await onSave(a); setCreating(false); onSelect(a.id) }}
            onCancel={agents.length ? () => { setCreating(false); onSelect(agents[0].id) } : undefined} />
        ) : (
          <Editor key={current.id} initial={current} skills={skills} onOpenLibrary={onOpenLibrary} onSave={async (a) => { await onSave(a) }} onDelete={() => onDelete(current.id)} />
        )}
      </main>
    </div>
  )
}

interface EditorProps {
  initial: Agent
  isNew?: boolean
  skills: Skill[]
  onSave: (a: Agent) => Promise<void>
  onCancel?: () => void
  onDelete?: () => Promise<void>
  onOpenLibrary: () => void
}

const STEPS = ['Name and folder', 'Model', 'Rules', 'Skills', 'Instructions'] as const

function Editor({ initial, isNew, skills, onSave, onCancel, onDelete, onOpenLibrary }: EditorProps) {
  const [draft, setDraft] = useState<Agent>(initial)
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(isNew ? 0 : STEPS.length - 1)
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => setDraft(initial), [initial])
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial)
  const set = (patch: Partial<Agent>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setMsg(null)
  }
  const m = modelInfo(draft)
  const last = step === STEPS.length - 1

  const problem = () => (!draft.name.trim() ? 'Give the agent a name.' : !draft.folder.trim() ? 'Choose the folder it works in.' : null)
  const modelProblem = () =>
    !draft.model.trim() ? 'Choose or type a model.' : /[\s"]/.test(draft.model.trim()) ? 'A model name has no spaces or quotes.' : draft.provider.kind === 'local' && !/^https?:\/\/\S{3,}$/.test(draft.provider.baseUrl.trim()) ? 'The server address should look like http://localhost:11434.' : null

  const go = (to: number) => {
    const p = to > step && step === 0 ? problem() : to > step && step === 1 ? modelProblem() : null
    if (p) {
      setMsg({ text: p, bad: true })
      return
    }
    setMsg(null)
    setStep(to)
    setReached((r) => Math.max(r, to))
    requestAnimationFrame(() => heading.current?.focus())
  }

  const save = async () => {
    const p = problem() ?? modelProblem()
    if (p) {
      setStep(problem() ? 0 : 1)
      setMsg({ text: p, bad: true })
      return
    }
    try {
      await onSave({ ...draft, name: draft.name.trim(), folder: draft.folder.trim(), model: draft.model.trim(), provider: draft.provider.kind === 'local' ? { kind: 'local', baseUrl: draft.provider.baseUrl.trim() } : draft.provider })
      setMsg({ text: isNew ? 'Agent created.' : 'Saved.', bad: false })
    } catch (e) {
      setMsg({ text: String(e), bad: true })
    }
  }

  const browse = async () => {
    const f = await api.pickFolder()
    if (f) set({ folder: f })
  }

  const counts = { allow: 0, ask: 0, block: 0 }
  for (const r of RULES) counts[draft.rules[r.key]]++

  return (
    <div className="wizard">
      <header className="panel wiz-head">
        <img src={robotSrc(draft)} alt="" width="56" height="56" className="thumb" />
        <div className="wiz-title">
          <strong>{isNew ? 'New agent' : initial.name}</strong>
          <span className="muted small">
            <span style={{ color: m.color }}>{m.name}</span>
            {draft.folder && <> · <code>{draft.folder}</code></>}
          </span>
        </div>
        <ol className="steps" aria-label="Steps">
          {STEPS.map((label, i) => (
            <li key={label}>
              <button type="button" aria-current={i === step ? 'step' : undefined} disabled={i > reached && !(i === reached + 1 && !problem())} className={i < step || (!isNew && i !== step) ? 'done' : ''} onClick={() => go(i)}>
                <span className="num">{i + 1}</span>
                <span className="step-label">{label}</span>
              </button>
            </li>
          ))}
        </ol>
      </header>

      <section className="panel wiz-body" aria-labelledby="wiz-h">
        <h1 id="wiz-h" ref={heading} tabIndex={-1} className="sr-only">
          Step {step + 1} of {STEPS.length}: {STEPS[step]}
        </h1>

        {step === 0 && (
          <div className="basics">
            <div className="basics-art">
              <img src={robotSrc(draft)} alt="" width="240" height="240" />
            </div>
            <div className="stack basics-fields">
              <div>
                <h2>What should this agent be called, and where does it work?</h2>
                <p className="muted small">It can only change files in this folder unless you allow more in the rules.</p>
              </div>
              <div className="field">
                <label htmlFor="ag-name">Name</label>
                <input id="ag-name" value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="For example: Bug fixer" maxLength={60} autoFocus={isNew} />
              </div>
              <div className="field">
                <label htmlFor="ag-folder">Folder it works in</label>
                <div className="input-row">
                  <input id="ag-folder" className="mono" value={draft.folder} onChange={(e) => set({ folder: e.target.value })} placeholder="C:\Users\you\source\repos\project" />
                  <button type="button" className="btn" onClick={browse}>Browse</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 1 && <ModelStep draft={draft} set={set} />}

        {step === 2 && (
          <div>
            <div className="panel-head">
              <h2>What may it do on its own?</h2>
              <p className="muted small">Hangar checks every step against these. Ask sends the step to you first.</p>
            </div>
            <div className="rules-grid">
              <RuleRow label="Effort" hint="How hard the model thinks before it acts. Higher is slower." options={EFFORTS} value={draft.effort} onChange={(v) => set({ effort: v as Effort })} />
              {RULES.map((r) => (
                <RuleRow key={r.key} label={r.label} hint={r.hint} options={DECISIONS} value={draft.rules[r.key]} onChange={(v) => set({ rules: { ...draft.rules, [r.key]: v as Decision } })} tinted />
              ))}
            </div>
          </div>
        )}

        {step === 3 && <SkillPicker skills={skills} on={draft.skills} onChange={(s) => set({ skills: s })} onOpenLibrary={onOpenLibrary} />}

        {step === 4 && (
          <div className="pad stack">
            <div>
              <h2><label htmlFor="ag-instr">Anything else it should know?</label></h2>
              <p className="muted small">Optional. Added to the agent's system prompt when it starts. It may not follow them every time, so Hangar still checks what it did.</p>
            </div>
            <textarea id="ag-instr" rows={5} value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="For example: keep changes small and write a test for every fix." />
            <dl className="summary">
              <div><dt>Name</dt><dd>{draft.name || '–'}</dd></div>
              <div><dt>Model</dt><dd style={{ color: m.color }}>{m.name}{m.local ? ' (local)' : ''}, {draft.effort} effort</dd></div>
              <div><dt>Folder</dt><dd><code>{draft.folder || '–'}</code></dd></div>
              <div><dt>Rules</dt><dd>{counts.allow} allowed, {counts.ask} ask you, {counts.block} blocked</dd></div>
              <div><dt>Skills</dt><dd>{draft.skills.length} switched on</dd></div>
            </dl>
          </div>
        )}
      </section>

      <div className="savebar">
        {step > 0 && <button type="button" className="btn" onClick={() => go(step - 1)}>Back</button>}
        {!last && <button type="button" className={isNew ? 'btn primary' : 'btn'} onClick={() => go(step + 1)}>Next: {STEPS[step + 1]}</button>}
        {(last || !isNew) && (
          <button type="button" className="btn primary" onClick={save} disabled={!isNew && !dirty}>
            {isNew ? 'Create agent' : dirty ? 'Save changes' : 'Saved'}
          </button>
        )}
        {onCancel && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
        <p aria-live="polite" className={msg?.bad ? 'error-text' : 'muted'}>{msg?.text}</p>
        {onDelete && (
          <span className="push">
            {confirmDelete ? (
              <>
                <span className="muted">Delete {initial.name}? Its settings are removed.</span>
                <button type="button" className="btn danger" onClick={onDelete}>Delete</button>
                <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>Keep</button>
              </>
            ) : (
              <button type="button" className="btn ghost" onClick={() => setConfirmDelete(true)}>Delete agent</button>
            )}
          </span>
        )}
      </div>
    </div>
  )
}

function ModelStep({ draft, set }: { draft: Agent; set: (p: Partial<Agent>) => void }) {
  const local = draft.provider.kind === 'local'
  const baseUrl = draft.provider.kind === 'local' ? draft.provider.baseUrl : ''
  const [found, setFound] = useState<string[] | null>(null)
  const [looking, setLooking] = useState(false)
  const [lookErr, setLookErr] = useState<string | null>(null)

  const find = async (url = baseUrl) => {
    setLooking(true)
    setLookErr(null)
    try {
      const names = await api.listLocalModels(url)
      setFound(names)
      if (names.length === 0) setLookErr('The server has no models yet. Download one in Ollama or LM Studio first.')
      else if (!names.includes(draft.model)) set({ model: names[0] })
    } catch (e) {
      setFound(null)
      setLookErr(String(e))
    } finally {
      setLooking(false)
    }
  }

  const choose = (kind: 'claude' | 'local') => {
    if (kind === (local ? 'local' : 'claude')) return
    setFound(null)
    setLookErr(null)
    if (kind === 'claude') set({ provider: { kind: 'claude' }, model: MODELS[1].id })
    else set({ provider: { kind: 'local', baseUrl: LOCAL_PRESETS[0].url }, model: '' })
  }

  return (
    <div className="pad stack">
      <div className="row between">
        <div>
          <h2 id="model-h">Which model?</h2>
          <p className="muted small">Use any Claude model with your Claude Code sign-in, or a model running on this PC.</p>
        </div>
        <div role="radiogroup" aria-label="Where the model runs" className="seg">
          <button type="button" role="radio" aria-checked={!local} className={!local ? 'on plain' : ''} onClick={() => choose('claude')}>Claude</button>
          <button type="button" role="radio" aria-checked={local} className={local ? 'on plain' : ''} onClick={() => choose('local')}>Local model</button>
        </div>
      </div>

      {!local && (
        <>
          <div className="models" role="radiogroup" aria-labelledby="model-h">
            {MODELS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={draft.model === x.id} className="model" style={{ borderColor: draft.model === x.id ? x.color : undefined }} onClick={() => set({ model: x.id })}>
                <img src={`/robots/${x.robot}.webp`} alt="" width="120" height="120" />
                <strong>{x.name}</strong>
                <span className="muted small">{x.note}</span>
              </button>
            ))}
          </div>
          <div className="field narrow">
            <label htmlFor="ag-model">Or type any Claude model</label>
            <input id="ag-model" className="mono" list="claude-models" value={draft.model} onChange={(e) => set({ model: e.target.value })} placeholder="claude-opus-5-6, opus, sonnet[1m] …" spellCheck={false} />
            <datalist id="claude-models">
              {[...MODELS.map((x) => x.id), 'opus', 'sonnet', 'haiku', 'fable', 'opusplan'].map((id) => <option key={id} value={id} />)}
            </datalist>
            <span className="muted small">Anything <code>claude --model</code> accepts: a full model id, an older model, or an alias.</span>
          </div>
        </>
      )}

      {local && (
        <div className="local">
          <img src="/robots/process.webp" alt="" width="150" height="150" className="local-art" />
          <div className="stack grow">
            <div className="field">
              <span className="label" id="srv-l">Model server</span>
              <div className="row tight">
                {LOCAL_PRESETS.map((p) => (
                  <button key={p.url} type="button" className="btn" aria-pressed={baseUrl === p.url} onClick={() => { set({ provider: { kind: 'local', baseUrl: p.url } }); setFound(null); void find(p.url) }}>{p.name}</button>
                ))}
              </div>
              <label htmlFor="ag-url" className="sr-only">Server address</label>
              <div className="input-row">
                <input id="ag-url" className="mono" value={baseUrl} onChange={(e) => { set({ provider: { kind: 'local', baseUrl: e.target.value } }); setFound(null) }} placeholder="http://localhost:11434" spellCheck={false} />
                <button type="button" className="btn" onClick={() => find()} disabled={looking}>{looking ? 'Looking…' : 'Find models'}</button>
              </div>
            </div>
            <div className="field">
              <label htmlFor="ag-lmodel">Model</label>
              {found && found.length > 0 ? (
                <select id="ag-lmodel" className="mono" value={draft.model} onChange={(e) => set({ model: e.target.value })}>
                  {found.map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              ) : (
                <input id="ag-lmodel" className="mono" value={draft.model} onChange={(e) => set({ model: e.target.value })} placeholder="For example: qwen3.5:32b" spellCheck={false} />
              )}
              <p aria-live="polite" className={lookErr ? 'error-text small' : 'muted small'}>
                {lookErr ?? (found ? `${found.length} found on the server.` : 'Press Find models to list what the server has, or type the name.')}
              </p>
            </div>
            <p className="muted small note">Pick a model that can use tools, and give it a context of 64k or more. Smaller local models may struggle with large tasks.</p>
          </div>
        </div>
      )}
    </div>
  )
}

function RuleRow({ label, hint, options, value, onChange, tinted }: { label: string; hint: string; options: string[]; value: string; onChange: (v: string) => void; tinted?: boolean }) {
  return (
    <div className="rule">
      <div className="rule-text">
        <strong>{label}</strong>
        <span className="muted small">{hint}</span>
      </div>
      <div role="group" aria-label={label} className="seg">
        {options.map((o) => (
          <button key={o} type="button" aria-pressed={value === o} className={value === o ? `on ${tinted ? o : 'plain'}` : ''} onClick={() => onChange(o)}>
            {cap(o)}
          </button>
        ))}
      </div>
    </div>
  )
}

const LIMIT = 40

function SkillPicker({ skills, on, onChange, onOpenLibrary }: { skills: Skill[]; on: string[]; onChange: (s: string[]) => void; onOpenLibrary: () => void }) {
  const [q, setQ] = useState('')
  const [more, setMore] = useState(false)
  const list = useMemo(() => {
    if (q.trim()) return filterSkills(skills, q, 'all')
    const picked = skills.filter((s) => on.includes(s.id))
    const starters = skills.filter((s) => s.source === 'starter' && !on.includes(s.id))
    return [...picked, ...starters]
  }, [skills, on, q])
  const shown = more ? list : list.slice(0, LIMIT)
  const missing = on.filter((id) => !skills.some((s) => s.id === id))

  return (
    <section className="picker" aria-labelledby="skills-h">
      <div className="panel-head row between">
        <div>
          <h2 id="skills-h">Skills</h2>
          <p className="muted small">{on.length} switched on. Skills that are not ticked are blocked for this agent, even if Claude Code has them installed.</p>
        </div>
        <button type="button" className="btn" onClick={onOpenLibrary}>Open the skill library</button>
      </div>
      <div className="pad-x">
        <label htmlFor="skill-q" className="sr-only">Find a skill</label>
        <input id="skill-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find a skill among ${skills.length}`} />
      </div>
      <ul className="checklist" aria-label="Skills for this agent">
        {shown.map((s) => (
          <li key={s.id}>
            <label className="check">
              <input type="checkbox" checked={on.includes(s.id)} onChange={(e) => onChange(toggle(on, s.id, e.target.checked))} />
              <span>
                <strong>{s.name}</strong> <span className={`badge ${s.source}`}>{s.source === 'plugin' ? s.plugin : SOURCE_LABEL[s.source]}</span>
                <span className="desc">{s.description}</span>
              </span>
            </label>
          </li>
        ))}
        {missing.map((id) => (
          <li key={id}>
            <label className="check">
              <input type="checkbox" checked onChange={() => onChange(toggle(on, id, false))} />
              <span><strong>{id}</strong> <span className="desc error-text">No longer installed on this PC. Untick to remove it.</span></span>
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="muted pad-sm">No skill matches “{q}”.</li>}
      </ul>
      {list.length > LIMIT && (
        <div className="pad-sm">
          <button type="button" className="btn ghost" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `Show all ${list.length}`}</button>
        </div>
      )}
    </section>
  )
}
