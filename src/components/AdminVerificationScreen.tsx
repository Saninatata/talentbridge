import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, ExternalLink, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

type VerificationItem = {
  id: string
  organization_id: string
  requester_id: string
  official_website_url: string | null
  public_registry_url: string | null
  organization_email: string | null
  requester_role: string
  explanation: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  organizations: { name: string; website_url: string | null } | null
}

export default function AdminVerificationScreen() {
  const [items, setItems] = useState<VerificationItem[]>([])
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadRequests = useCallback(async () => {
    if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
    setLoading(true)
    const { data, error: queryError } = await supabase
      .from('organization_verification_requests')
      .select('id,organization_id,requester_id,official_website_url,public_registry_url,organization_email,requester_role,explanation,status,created_at,organizations(name,website_url)')
      .order('created_at', { ascending: false })
    if (queryError) setError(queryError.message)
    else { setItems((data ?? []) as unknown as VerificationItem[]); setError('') }
    setLoading(false)
  }, [])

  useEffect(() => { void loadRequests() }, [loadRequests])

  async function review(item: VerificationItem, decision: 'approved' | 'rejected') {
    if (!supabase) return
    const prompt = decision === 'approved' ? 'Approve this organization?' : 'Reject this verification request?'
    if (!window.confirm(prompt)) return
    setBusyId(item.id); setError(''); setMessage('')
    const { error: reviewError } = await supabase.rpc('review_organization_verification_request', {
      p_request_id: item.id,
      p_decision: decision,
      p_reviewer_notes: notes[item.id] ?? ''
    })
    if (reviewError) setError(reviewError.message)
    else {
      setMessage(decision === 'approved' ? 'Organization approved and marked verified.' : 'Request rejected and organization status updated.')
      await loadRequests()
    }
    setBusyId('')
  }

  const pending = items.filter(item => item.status === 'pending').length

  return <div className="admin-verification-page">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> PLATFORM ADMINISTRATION</div><h1>Verification review<span className="title-period">.</span></h1><p className="page-subtitle">Review public evidence before assigning a verified organization status.</p></div>
      <button className="outline-button" onClick={() => void loadRequests()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </div>
    <div className="admin-review-summary"><ShieldCheck size={18}/><span><strong>{pending}</strong> pending {pending === 1 ? 'request' : 'requests'} · {items.length} total records</span></div>
    {error && <div className="org-feedback error">{error}</div>}
    {message && <div className="org-feedback success">{message}</div>}
    {loading ? <div className="empty-state">Loading verification requests…</div> : items.length === 0 ? <div className="panel admin-empty"><ShieldCheck size={24}/><strong>No verification requests yet</strong><span>New organization submissions will appear here.</span></div> : <div className="admin-request-list">
      {items.map(item => <article className="panel admin-request-card" key={item.id}>
        <div className="admin-request-heading">
          <div><div className="section-kicker">ORGANIZATION</div><h2>{item.organizations?.name || 'Organization record unavailable'}</h2><span>Submitted {new Date(item.created_at).toLocaleString()}</span></div>
          <span className={'managed-status ' + item.status}>{item.status}</span>
        </div>
        <div className="admin-evidence-grid">
          <div><small>Official website</small>{item.official_website_url ? <a href={item.official_website_url} target="_blank" rel="noreferrer">Open website <ExternalLink size={12}/></a> : <span>Not supplied</span>}</div>
          <div><small>Public registry</small>{item.public_registry_url ? <a href={item.public_registry_url} target="_blank" rel="noreferrer">Open registry <ExternalLink size={12}/></a> : <span>Not supplied</span>}</div>
          <div><small>Organization email</small><span>{item.organization_email || 'Not supplied'}</span></div>
          <div><small>Website on organization profile</small><span>{item.organizations?.website_url || 'Not supplied'}</span></div>
          <div><small>Requester role</small><span>{item.requester_role}</span></div>
          <div><small>Requester account ID</small><span className="admin-id">{item.requester_id}</span></div>
        </div>
        <div className="admin-explanation"><small>Applicant explanation</small><p>{item.explanation}</p></div>
        {item.status === 'pending' && <div className="admin-review-controls">
          <label>Reviewer notes (optional)<textarea rows={3} maxLength={1000} value={notes[item.id] ?? ''} onChange={event => setNotes(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Record the reason for your decision. These notes are visible to the organization owner."/></label>
          <div><button className="outline-button admin-reject" disabled={busyId === item.id} onClick={() => void review(item, 'rejected')}><XCircle size={14}/> Reject</button><button className="primary-button" disabled={busyId === item.id} onClick={() => void review(item, 'approved')}><CheckCircle2 size={14}/> {busyId === item.id ? 'Saving…' : 'Approve organization'}</button></div>
        </div>}
        {item.status !== 'pending' && <div className="admin-reviewed-label">Reviewed · {item.status}</div>}
      </article>)}
    </div>}
  </div>
}
