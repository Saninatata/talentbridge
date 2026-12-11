import { useEffect, useState } from 'react'
import { Check, Clock3, LoaderCircle, RefreshCw, Send, ShieldCheck, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type RequestItem = {
  id: string
  referrer_id: string
  referred_profile_id: string | null
  opportunity_id: string | null
  status: string
  notes: string | null
  created_at: string
  sender?: { full_name: string | null; headline: string | null } | null
  recipient?: { full_name: string | null; headline: string | null } | null
}

export default function IntroductionsScreen({ userId }: { userId: string }) {
  const [items, setItems] = useState<RequestItem[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'all' | 'incoming' | 'sent'>('all')

  async function load() {
    if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
    setLoading(true); setError('')
    const { data, error: queryError } = await supabase
      .from('referrals')
      .select('id,referrer_id,referred_profile_id,opportunity_id,status,notes,created_at')
      .or(`referrer_id.eq.${userId},referred_profile_id.eq.${userId}`)
      .order('created_at', { ascending: false })
    if (queryError) setError(queryError.message)
    else {
      const rows = data ?? []
      const ids = Array.from(new Set(rows.map(row => row.referrer_id === userId ? row.referred_profile_id : row.referrer_id).filter(Boolean))) as string[]
      const { data: people } = ids.length ? await supabase.from('profiles').select('id,full_name,headline').in('id', ids) : { data: [] as any[] }
      const byId = new Map((people ?? []).map(person => [person.id, person]))
      setItems(rows.map(row => ({
        ...row,
        sender: byId.get(row.referrer_id) ?? null,
        recipient: row.referred_profile_id ? byId.get(row.referred_profile_id) ?? null : null
      })) as RequestItem[])
    }
    setLoading(false)
  }

  useEffect(() => { void load() }, [userId])

  async function respond(item: RequestItem, status: 'accepted' | 'declined') {
    if (!supabase) return
    setSavingId(item.id); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('referrals').update({ status }).eq('id', item.id).eq('referred_profile_id', userId).eq('status', 'pending')
    if (updateError) setError(updateError.message)
    else { setNotice(status === 'accepted' ? 'Introduction request accepted.' : 'Introduction request declined.'); await load() }
    setSavingId('')
  }

  const visible = items.filter(item => filter === 'all' || (filter === 'incoming' ? item.referred_profile_id === userId : item.referrer_id === userId))
  return <section className="introductions-page">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> CONSENT-BASED CONNECTIONS</div><h1>Introductions<span className="title-period">.</span></h1><p className="page-subtitle">Review requests to connect and keep track of introductions you have sent.</p></div>
      <button className="outline-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="talent-privacy-note"><ShieldCheck size={17}/><p><strong>You stay in control.</strong> Sending a request does not reveal private contact details. The recipient chooses whether to accept or decline.</p></div>
    <div className="introduction-toolbar"><div className="introduction-tabs"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button><button className={filter === 'incoming' ? 'active' : ''} onClick={() => setFilter('incoming')}>Received</button><button className={filter === 'sent' ? 'active' : ''} onClick={() => setFilter('sent')}>Sent</button></div><span>{visible.length} requests</span></div>
    {notice && <div className="application-feedback success">{notice}</div>}
    {error && <div className="application-feedback error">{error}</div>}
    {loading ? <div className="talent-state"><LoaderCircle className="auth-spinner" size={18}/> Loading introduction requests…</div> : visible.length === 0 ? <div className="talent-empty"><div><Send size={21}/></div><strong>No introduction requests here</strong><p>Requests you send or receive will appear in this space.</p></div> : <div className="introduction-list">
      {visible.map(item => {
        const incoming = item.referred_profile_id === userId
        const other = incoming ? item.sender : item.recipient
        return <article className="introduction-card" key={item.id}>
          <div className="introduction-card-main"><div className="introduction-avatar">{(other?.full_name || 'TB').slice(0,1).toUpperCase()}</div><div><span className="introduction-direction">{incoming ? 'REQUEST RECEIVED' : 'REQUEST SENT'}</span><h3>{other?.full_name || 'TalentBridge member'}</h3><p>{other?.headline || 'Professional profile'}</p><div className="introduction-message">{item.notes || 'No message included.'}</div><small>{new Date(item.created_at).toLocaleDateString()}</small></div></div>
          <div className="introduction-card-actions"><span className={'introduction-status status-' + item.status}><Clock3 size={12}/>{item.status}</span>{incoming && item.status === 'pending' && <div><button className="introduction-decline" disabled={savingId === item.id} onClick={() => void respond(item,'declined')}><X size={13}/> Decline</button><button className="introduction-accept" disabled={savingId === item.id} onClick={() => void respond(item,'accepted')}><Check size={13}/> Accept</button></div>}</div>
        </article>
      })}
    </div>}
    <p className="application-disclaimer">Accepting a request records your consent in TalentBridge. It does not automatically share your email or phone number; arrange any further contact through channels you choose to share yourself.</p>
  </section>
}
