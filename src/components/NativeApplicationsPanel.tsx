import { useEffect, useState } from 'react'
import { RefreshCw, FileText, XCircle } from 'lucide-react'
import ResumeDownload from './ResumeDownload'
import { supabase } from '../lib/supabase'

type Submission = { id: string; status: string; cover_letter: string; resume_path: string | null; submitted_at: string; opportunities: { title: string; organizations?: { name: string } | null } | null }
const labels: Record<string,string> = { received:'Received', reviewing:'Under review', shortlisted:'Shortlisted', interview:'Interview', offered:'Offer', rejected:'Not selected', withdrawn:'Withdrawn' }

export default function NativeApplicationsPanel({ userId }: { userId: string }) {
  const [items,setItems] = useState<Submission[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [refresh,setRefresh] = useState(0)
  const [withdrawingId,setWithdrawingId] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
      setLoading(true); setError('')
      const { data,error:loadError } = await supabase.from('opportunity_submissions')
        .select('id,status,cover_letter,resume_path,submitted_at,opportunities!inner(title,organizations(name))')
        .eq('candidate_id',userId).order('submitted_at',{ascending:false})
      if (!active) return
      if (loadError) setError(loadError.message)
      else setItems((data ?? []) as unknown as Submission[])
      setLoading(false)
    }
    void load()
    return () => { active = false }
  },[userId,refresh])
  async function withdrawApplication(item: Submission) {
    if (!supabase || withdrawingId) return
    const confirmed = window.confirm('Withdraw this application? The opportunity creator will no longer consider it active.')
    if (!confirmed) return
    setWithdrawingId(item.id); setError('')
    const { error:withdrawError } = await supabase.from('opportunity_submissions')
      .update({ status: 'withdrawn' }).eq('id', item.id).eq('candidate_id', userId).neq('status', 'withdrawn')
    if (withdrawError) setError(withdrawError.message)
    else setItems(current => current.map(row => row.id === item.id ? { ...row, status: 'withdrawn' } : row))
    setWithdrawingId(null)
  }
  return <section className="panel native-submissions-panel">
    <div className="panel-heading"><div><div className="section-kicker">DIRECT APPLICATIONS</div><h2>Submitted on TalentBridge</h2><p>Track applications sent directly to opportunity creators.</p></div><button className="outline-button" onClick={() => setRefresh(v => v+1)} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
    {error && <div className="application-feedback error">{error}</div>}
    {loading ? <div className="empty-state">Loading submitted applications…</div> : items.length === 0 ? <div className="empty-state"><FileText size={18}/> You have not submitted any direct applications yet. Use “Apply on TalentBridge” on a published opportunity.</div> :
      <div className="application-record-list">{items.map(item => <article className="application-record" key={item.id}>
        <div className="application-record-top"><div><span className="application-company">{item.opportunities?.organizations?.name || 'Organization'} · Submitted {new Date(item.submitted_at).toLocaleDateString()}</span><h3>{item.opportunities?.title || 'Opportunity'}</h3></div><span className={'application-status status-' + item.status}>{labels[item.status] || item.status}</span></div>
        {item.cover_letter && <p className="native-submission-letter">{item.cover_letter}</p>}<div className="application-record-actions"><ResumeDownload path={item.resume_path}/>{['received','reviewing','shortlisted','interview'].includes(item.status) && <button className="outline-button withdraw-application-button" onClick={() => void withdrawApplication(item)} disabled={withdrawingId === item.id}><XCircle size={14}/>{withdrawingId === item.id ? 'Withdrawing…' : 'Withdraw application'}</button>}</div>
      </article>)}</div>}
  </section>
}
