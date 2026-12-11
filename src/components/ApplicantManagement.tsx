import { useEffect, useMemo, useState } from 'react'
import { BriefcaseBusiness, Check, ExternalLink, Filter, RefreshCw, Save, Search, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Applicant = {
  id: string
  status: string
  employer_stage: string
  employer_notes: string | null
  applied_at: string | null
  created_at: string
  candidate: {
    full_name: string | null
    headline: string | null
    location: string | null
    portfolio_url: string | null
    linkedin_url: string | null
    github_url: string | null
    talent_skills?: { proficiency: string | null; years_experience: number | null; skills?: { name: string } | null }[]
  } | null
  opportunity: { id: string; title: string; organizations?: { name: string } | null } | null
}

const stages = ['new', 'reviewing', 'shortlisted', 'interview', 'offered', 'rejected']
const stageLabel = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

export default function ApplicantManagement({ userId }: { userId: string }) {
  const [items, setItems] = useState<Applicant[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [opportunityFilter, setOpportunityFilter] = useState('all')
  const [drafts, setDrafts] = useState<Record<string, { stage: string; notes: string }>>({})
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
      setLoading(true)
      setError('')
      const { data, error: loadError } = await supabase
        .from('applications')
        .select('id,status,employer_stage,employer_notes,applied_at,created_at,profiles(full_name,headline,location,portfolio_url,linkedin_url,github_url,talent_skills(proficiency,years_experience,skills(name))),opportunities!inner(id,title,organizations(name))')
        .neq('status', 'saved')
        .order('created_at', { ascending: false })

      if (!active) return
      if (loadError) {
        setError(loadError.message)
        setItems([])
      } else {
        const mapped = (data ?? []).map((row: any) => ({
          id: row.id,
          status: row.status,
          employer_stage: row.employer_stage || 'new',
          employer_notes: row.employer_notes,
          applied_at: row.applied_at,
          created_at: row.created_at,
          candidate: row.profiles || null,
          opportunity: row.opportunities || null,
        })) as Applicant[]
        setItems(mapped)
        setDrafts(Object.fromEntries(mapped.map(item => [item.id, {
          stage: item.employer_stage,
          notes: item.employer_notes || '',
        }])))
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, refresh])

  const opportunities = useMemo(() => {
    const unique = new Map<string, string>()
    items.forEach(item => {
      if (item.opportunity) unique.set(item.opportunity.id, item.opportunity.title)
    })
    return [...unique.entries()].map(([id, title]) => ({ id, title }))
  }, [items])

  const visible = useMemo(() => items.filter(item => {
    const draft = drafts[item.id] || { stage: item.employer_stage, notes: item.employer_notes || '' }
    const candidate = item.candidate
    const skills = (candidate?.talent_skills || []).map(link => link.skills?.name || '').join(' ')
    const haystack = [candidate?.full_name, candidate?.headline, candidate?.location, item.opportunity?.title, skills].join(' ').toLowerCase()
    return (stageFilter === 'all' || draft.stage === stageFilter)
      && (opportunityFilter === 'all' || item.opportunity?.id === opportunityFilter)
      && haystack.includes(query.toLowerCase())
  }), [items, drafts, stageFilter, opportunityFilter, query])

  const counts = useMemo(() => ({
    total: items.length,
    reviewing: items.filter(item => ['new', 'reviewing'].includes(item.employer_stage)).length,
    shortlisted: items.filter(item => item.employer_stage === 'shortlisted').length,
    interview: items.filter(item => item.employer_stage === 'interview').length,
  }), [items])

  async function saveReview(item: Applicant) {
    if (!supabase) return
    const draft = drafts[item.id]
    if (!draft) return
    setSavingId(item.id); setError(''); setNotice('')
    const { error: saveError } = await supabase.from('applications')
      .update({ employer_stage: draft.stage, employer_notes: draft.notes.trim() || null })
      .eq('id', item.id)
    if (saveError) setError(saveError.message)
    else {
      setNotice('Candidate review updated.')
      setItems(current => current.map(row => row.id === item.id
        ? { ...row, employer_stage: draft.stage, employer_notes: draft.notes.trim() || null }
        : row))
    }
    setSavingId('')
  }

  function updateDraft(id: string, patch: Partial<{ stage: string; notes: string }>) {
    setDrafts(current => ({ ...current, [id]: { ...(current[id] || { stage: 'new', notes: '' }), ...patch } }))
  }

  return <div className="page-content applicant-page">
    <div className="welcome-row applicant-heading">
      <div><div className="eyebrow"><span className="eyebrow-line"/> EMPLOYER WORKSPACE</div><h1>Applicant management<span className="title-period">.</span></h1><p className="page-subtitle">Review candidates, keep private notes and build a shortlist for each opportunity.</p></div>
      <button className="outline-button" onClick={() => setRefresh(value => value + 1)} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>

    <div className="application-metrics applicant-metrics">
      <div className="metric-card"><div className="metric-top"><span>Applicants</span><Users size={17}/></div><div className="metric-bottom"><strong>{counts.total}</strong><span>Applied or beyond</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Under review</span><Filter size={17}/></div><div className="metric-bottom"><strong>{counts.reviewing}</strong><span>New and reviewing</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Shortlisted</span><Check size={17}/></div><div className="metric-bottom"><strong>{counts.shortlisted}</strong><span>Selected for consideration</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Interview</span><BriefcaseBusiness size={17}/></div><div className="metric-bottom"><strong>{counts.interview}</strong><span>In interview stage</span></div></div>
    </div>

    {notice && <div className="application-feedback success">{notice}</div>}
    {error && <div className="application-feedback error">{error}</div>}

    <section className="panel applicant-list-panel">
      <div className="panel-heading applicant-list-heading">
        <div><div className="section-kicker">CANDIDATE PIPELINE</div><h2>Applications received</h2><p>Only applications for opportunities you manage are shown.</p></div>
      </div>
      <div className="applicant-toolbar">
        <label className="applicant-search"><Search size={15}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search candidate, skill or role…"/></label>
        <select aria-label="Filter by opportunity" value={opportunityFilter} onChange={event => setOpportunityFilter(event.target.value)}><option value="all">All opportunities</option>{opportunities.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
        <select aria-label="Filter by review stage" value={stageFilter} onChange={event => setStageFilter(event.target.value)}><option value="all">All stages</option>{stages.map(stage => <option key={stage} value={stage}>{stageLabel(stage)}</option>)}</select>
      </div>

      {loading ? <div className="empty-state">Loading applicants…</div>
        : error && items.length === 0 ? null
        : visible.length === 0 ? <div className="empty-state">{items.length === 0 ? 'No applications have been recorded for your opportunities yet. Candidates who mark a listing as applied will appear here.' : 'No candidates match these filters.'}</div>
        : <div className="applicant-list">
          {visible.map(item => {
            const candidate = item.candidate
            const draft = drafts[item.id] || { stage: item.employer_stage, notes: item.employer_notes || '' }
            const name = candidate?.full_name?.trim() || 'TalentBridge candidate'
            const skills = (candidate?.talent_skills || []).map(link => link.skills?.name).filter(Boolean) as string[]
            return <article className="applicant-card" key={item.id}>
              <div className="applicant-card-main">
                <div className="applicant-avatar">{name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</div>
                <div className="applicant-identity">
                  <div className="applicant-name-row"><h3>{name}</h3><span className={'application-status status-' + draft.stage}>{stageLabel(draft.stage)}</span></div>
                  <p>{candidate?.headline || 'Headline not added'}{candidate?.location ? ' · ' + candidate.location : ''}</p>
                  <div className="applicant-context">{item.opportunity?.title || 'Opportunity'} · {item.opportunity?.organizations?.name || 'Organization'}</div>
                  <div className="talent-skill-tags applicant-skills">{skills.length ? skills.map(skill => <span key={skill}>{skill}</span>) : <small>No skills listed</small>}</div>
                  <div className="applicant-links">
                    {candidate?.portfolio_url && <a href={candidate.portfolio_url} target="_blank" rel="noreferrer">Portfolio <ExternalLink size={12}/></a>}
                    {candidate?.linkedin_url && <a href={candidate.linkedin_url} target="_blank" rel="noreferrer">LinkedIn <ExternalLink size={12}/></a>}
                    {candidate?.github_url && <a href={candidate.github_url} target="_blank" rel="noreferrer">GitHub <ExternalLink size={12}/></a>}
                    <span>Applied {item.applied_at ? new Date(item.applied_at).toLocaleDateString() : new Date(item.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
              </div>
              <div className="applicant-review">
                <label>Review stage<select value={draft.stage} onChange={event => updateDraft(item.id, { stage: event.target.value })}>{stages.map(stage => <option key={stage} value={stage}>{stageLabel(stage)}</option>)}</select></label>
                <label>Private employer notes<textarea rows={2} maxLength={2000} value={draft.notes} placeholder="Internal evaluation notes (not visible to the candidate)…" onChange={event => updateDraft(item.id, { notes: event.target.value })}/></label>
                <div className="applicant-actions">
                  <span>{draft.notes.length}/2000</span>
                  <button className="application-save" onClick={() => void saveReview(item)} disabled={savingId === item.id}><Save size={13}/> Save review</button>
                </div>
              </div>
            </article>
          })}
        </div>}
    </section>
    <p className="application-disclaimer">TalentBridge records the employer's review stage and private notes. A status change is not a verified hiring outcome, and private notes are never shown in the candidate tracker.</p>
  </div>
}
