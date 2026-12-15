import { useEffect, useState } from 'react'
import { RefreshCw, FileText } from 'lucide-react'
import ResumeDownload from './ResumeDownload'
import { supabase } from '../lib/supabase'

type Submission = { id: string; status: string; cover_letter: string; resume_path: string | null; submitted_at: string; opportunities: { title: string; organizations?: { name: string } | null } | null }
const labels: Record<string,string> = { received:'Received', reviewing:'Under review', shortlisted:'Shortlisted', interview:'Interview', offered:'Offer', rejected:'Not selected', withdrawn:'Withdrawn' }

export default function NativeApplicationsPanel({ userId }: { userId: string }) {
  const [items,setItems] = useState<Submission[]>([])
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [refresh,setRefresh] = useState(0)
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
  return <section className="panel native-submissions-panel">
    <div className="panel-heading"><div><div className="section-kicker">DIRECT APPLICATIONS</div><h2>Submitted on TalentBridge</h2><p>Track applications sent directly to opportunity creators.</p></div><button className="outline-button" onClick={() => setRefresh(v => v+1)} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>
    {error && <div className="application-feedback error">{error}</div>}
    {loading ? <div className="empty-state">Loading submitted applications…</div> : items.length === 0 ? <div className="empty-state"><FileText size={18}/> You have not submitted any direct applications yet. Use “Apply on TalentBridge” on a published opportunity.</div> :
      <div className="application-record-list">{items.map(item => <article className="application-record" key={item.id}>
        <div className="application-record-top"><div><span className="application-company">{item.opportunities?.organizations?.name || 'Organization'} · Submitted {new Date(item.submitted_at).toLocaleDateString()}</span><h3>{item.opportunities?.title || 'Opportunity'}</h3></div><span className={'application-status status-' + item.status}>{labels[item.status] || item.status}</span></div>
        {item.cover_letter && <p className="native-submission-letter">{item.cover_letter}</p>}<ResumeDownload path={item.resume_path}/>
      </article>)}</div>}
  </section>
}
