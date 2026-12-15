import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, CalendarDays, Plus, RefreshCw, Save, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import NativeApplicationsPanel from './NativeApplicationsPanel'

type TrackerItem = {
  id: string
  opportunityId: string
  title: string
  company: string
  category: string
  location: string
  applicationUrl: string | null
  status: string
  employerStage: string
  notes: string
  appliedAt: string
  createdAt: string
}

type AvailableOpportunity = { id: string; title: string; company: string }

const statuses = ['saved', 'applied', 'withdrawn']
const employerStageLabel = (value: string) => ({ new: 'Received', reviewing: 'Under review', shortlisted: 'Shortlisted', interview: 'Interview', offered: 'Offered', rejected: 'Not selected' }[value] || 'Received')

export default function ApplicationsScreen({ userId }: { userId: string }) {
  const [items, setItems] = useState<TrackerItem[]>([])
  const [available, setAvailable] = useState<AvailableOpportunity[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState<'direct' | 'tracker'>('direct')
  const [drafts, setDrafts] = useState<Record<string, { status: string; notes: string; appliedAt: string }>>({})

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
      setLoading(true); setError(''); setNotice('')
      const [apps, opportunities] = await Promise.all([
        supabase.from('applications').select('id,opportunity_id,status,employer_stage,notes,applied_at,created_at,opportunities!inner(title,opportunity_type,location,application_url,organizations(name))').eq('profile_id', userId).order('created_at', { ascending: false }),
        supabase.from('opportunities').select('id,title,organizations(name)').eq('status', 'published').order('created_at', { ascending: false })
      ])
      if (!active) return
      if (apps.error) setError(apps.error.message)
      else {
        const mapped = (apps.data ?? []).map((row: any) => ({
          id: row.id, opportunityId: row.opportunity_id, title: row.opportunities?.title || 'Opportunity unavailable',
          company: row.opportunities?.organizations?.name || 'Independent opportunity',
          category: row.opportunities?.opportunity_type || 'Opportunity',
          location: row.opportunities?.location || 'Location not specified',
          applicationUrl: row.opportunities?.application_url || null,
          status: row.status, employerStage: row.employer_stage || 'new', notes: row.notes || '', appliedAt: row.applied_at ? row.applied_at.slice(0, 10) : '',
          createdAt: row.created_at
        } satisfies TrackerItem))
        setItems(mapped)
        setDrafts(Object.fromEntries(mapped.map(item => [item.id, { status: item.status, notes: item.notes, appliedAt: item.appliedAt }])))
      }
      if (opportunities.error) setError(opportunities.error.message)
      else {
        const tracked = new Set((apps.data ?? []).map((row: any) => row.opportunity_id))
        setAvailable((opportunities.data ?? []).filter((row: any) => !tracked.has(row.id)).map((row: any) => ({
          id: row.id, title: row.title, company: row.organizations?.name || 'Independent opportunity'
        })))
      }
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, refresh])

  const visible = useMemo(() => filter === 'all' ? items : items.filter(item => item.status === filter), [items, filter])
  const counts = useMemo(() => ({
    total: items.length,
    active: items.filter(item => item.status === 'applied').length,
    offers: items.filter(item => item.employerStage === 'offered').length
  }), [items])

  async function addOpportunity() {
    if (!supabase || !selectedId) return
    setSaving(true); setError(''); setNotice('')
    const { error: insertError } = await supabase.from('applications').insert({ profile_id: userId, opportunity_id: selectedId, status: 'saved' })
    if (insertError) setError(insertError.code === '23505' ? 'This opportunity is already in your tracker.' : insertError.message)
    else { setSelectedId(''); setNotice('Opportunity added to your tracker.'); setRefresh(value => value + 1) }
    setSaving(false)
  }

  async function saveItem(item: TrackerItem) {
    if (!supabase) return
    const draft = drafts[item.id]
    if (!draft) return
    setSaving(true); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('applications').update({
      status: draft.status, notes: draft.notes.trim() || null, applied_at: draft.appliedAt ? new Date(draft.appliedAt + 'T12:00:00').toISOString() : null
    }).eq('id', item.id).eq('profile_id', userId)
    if (updateError) setError(updateError.message)
    else { setNotice('Application details updated.'); setRefresh(value => value + 1) }
    setSaving(false)
  }

  async function removeItem(item: TrackerItem) {
    if (!supabase || !window.confirm('Remove this opportunity from your tracker?')) return
    setSaving(true); setError(''); setNotice('')
    const { error: deleteError } = await supabase.from('applications').delete().eq('id', item.id).eq('profile_id', userId)
    if (deleteError) setError(deleteError.message)
    else { setNotice('Opportunity removed from your tracker.'); setRefresh(value => value + 1) }
    setSaving(false)
  }

  return <div className="page-content applications-page">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> YOUR APPLICATIONS</div><h1>Applications<span className="title-period">.</span></h1><p className="page-subtitle">Manage direct submissions and track saved opportunities in one workspace.</p></div>
    </div>

    <div className="application-view-switch" role="tablist" aria-label="Application views">
      <button role="tab" aria-selected={view === 'direct'} className={view === 'direct' ? 'active' : ''} onClick={() => setView('direct')}>Direct applications <span>{items.filter(item => item.status !== 'withdrawn').length}</span></button>
      <button role="tab" aria-selected={view === 'tracker'} className={view === 'tracker' ? 'active' : ''} onClick={() => setView('tracker')}>Saved & external tracker <span>{items.length}</span></button>
    </div>
    {view === 'direct' && <NativeApplicationsPanel userId={userId} />}
    {view === 'tracker' && <>
    <div className="application-metrics">
      <div className="metric-card"><div className="metric-top"><span>Tracked opportunities</span><CalendarDays size={17}/></div><div className="metric-bottom"><strong>{counts.total}</strong><span>Saved in your workspace</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>In progress</span><CalendarDays size={17}/></div><div className="metric-bottom"><strong>{counts.active}</strong><span>Marked as applied</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Offers recorded</span><CalendarDays size={17}/></div><div className="metric-bottom"><strong>{counts.offers}</strong><span>Recorded by the organization</span></div></div>
    </div>

    <section className="panel application-add-panel">
      <div className="panel-heading"><div><div className="section-kicker">BUILD YOUR PIPELINE</div><h2>Save an opportunity</h2><p>Add a published TalentBridge listing to track it here.</p></div></div>
      <div className="application-add-row">
        <select value={selectedId} onChange={event => setSelectedId(event.target.value)}>
          <option value="">Choose an opportunity…</option>
          {available.map(item => <option value={item.id} key={item.id}>{item.title} — {item.company}</option>)}
        </select>
        <button className="primary-button" onClick={() => void addOpportunity()} disabled={!selectedId || saving}><Plus size={15}/> Save opportunity</button>
      </div>
      {available.length === 0 && !loading && <p className="application-hint">All currently published opportunities are already in your tracker, or none have been published yet.</p>}
    </section>

    {notice && <div className="application-feedback success">{notice}</div>}
    {error && <div className="application-feedback error">{error}</div>}

    <section className="panel application-list-panel">
      <div className="panel-heading application-list-heading"><div><div className="section-kicker">YOUR RECORDS</div><h2>Application activity</h2><p>Record when you save, submit or withdraw. Organizations update review decisions.</p></div>
        <select aria-label="Filter applications" value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="all">All statuses</option>{statuses.map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
        </select>
      </div>
      {loading ? <div className="empty-state">Loading your application records…</div> : error && items.length === 0 ? null : visible.length === 0 ? <div className="empty-state">No records in this view yet. Save a published opportunity above to start tracking it.</div> : <div className="application-record-list">
        {visible.map(item => {
          const draft = drafts[item.id] || { status: item.status, notes: item.notes, appliedAt: item.appliedAt }
          return <article className="application-record" key={item.id}>
            <div className="application-record-top"><div><span className="application-company">{item.company} · {item.category} · {item.location}</span><h3>{item.title}</h3></div><span className={'application-status status-' + item.employerStage}>{employerStageLabel(item.employerStage)}</span></div>
            <div className="application-edit-grid">
              <label>Your action<select value={draft.status} onChange={event => setDrafts(current => ({ ...current, [item.id]: { ...draft, status: event.target.value } }))}>{statuses.map(status => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
              <label>Applied date<input type="date" value={draft.appliedAt} onChange={event => setDrafts(current => ({ ...current, [item.id]: { ...draft, appliedAt: event.target.value } }))}/></label>
              <label className="application-notes-field">Notes<textarea rows={2} value={draft.notes} placeholder="Add follow-up dates, contact notes or next steps…" onChange={event => setDrafts(current => ({ ...current, [item.id]: { ...draft, notes: event.target.value } }))}/></label>
            </div>
            <div className="application-record-actions"><span>Organization status: {employerStageLabel(item.employerStage)} · Added {new Date(item.createdAt).toLocaleDateString()}</span><div><button className="application-remove" onClick={() => void removeItem(item)} disabled={saving}><Trash2 size={13}/> Remove</button><button className="application-save" onClick={() => void saveItem(item)} disabled={saving}><Save size={13}/> Save updates</button>{item.applicationUrl && <a href={item.applicationUrl} target="_blank" rel="noreferrer">Open provider <ArrowUpRight size={13}/></a>}</div></div>
          </article>
        })}
      </div>}
    </section>
    <p className="application-disclaimer">You control only your own status: saved, applied or withdrawn. The organization controls review stages and hiring decisions. TalentBridge does not submit applications to external providers.</p>
    </>}
  </div>
}
