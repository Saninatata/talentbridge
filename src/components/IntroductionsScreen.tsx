import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Clock3, LoaderCircle, RefreshCw, Send, ShieldCheck, X } from 'lucide-react'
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
type MessageItem = { id: string; referral_id: string; sender_id: string; body: string; created_at: string }

export default function IntroductionsScreen({ userId, initialThreadId, onInitialThreadOpened }: { userId: string; initialThreadId?: string | null; onInitialThreadOpened?: () => void }) {
  const [items, setItems] = useState<RequestItem[]>([])
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<'all' | 'incoming' | 'sent'>('all')
  const [activeThread, setActiveThread] = useState<RequestItem | null>(null)
  const [messages, setMessages] = useState<MessageItem[]>([])
  const [messagesLoading, setMessagesLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)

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

  async function loadMessages(item: RequestItem) {
    if (!supabase) return
    setMessagesLoading(true); setError('')
    const { data, error: messageError } = await supabase
      .from('referral_messages')
      .select('id,referral_id,sender_id,body,created_at')
      .eq('referral_id', item.id)
      .order('created_at', { ascending: true })
    if (messageError) setError(messageError.message)
    else setMessages((data ?? []) as MessageItem[])
    setMessagesLoading(false)
  }

  async function openThread(item: RequestItem) {
    setActiveThread(item)
    setDraft('')
    await loadMessages(item)
  }

  useEffect(() => {
    if (!initialThreadId || activeThread || loading) return
    const target = items.find(item => item.id === initialThreadId && item.status === 'accepted')
    if (target) {
      void openThread(target)
      onInitialThreadOpened?.()
    }
  }, [initialThreadId, items, activeThread, loading])

  async function sendMessage() {
    if (!supabase || !activeThread || !draft.trim() || sending) return
    setSending(true); setError('')
    const { error: sendError } = await supabase.from('referral_messages').insert({
      referral_id: activeThread.id,
      sender_id: userId,
      body: draft.trim()
    })
    if (sendError) setError(sendError.message)
    else { setDraft(''); await loadMessages(activeThread) }
    setSending(false)
  }

  async function respond(item: RequestItem, status: 'accepted' | 'declined') {
    if (!supabase) return
    setSavingId(item.id); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('referrals').update({ status }).eq('id', item.id).eq('referred_profile_id', userId).eq('status', 'pending')
    if (updateError) setError(updateError.message)
    else { setNotice(status === 'accepted' ? 'Introduction request accepted. Messaging is now available.' : 'Introduction request declined.'); await load() }
    setSavingId('')
  }

  if (activeThread) {
    const incoming = activeThread.referred_profile_id === userId
    const other = incoming ? activeThread.sender : activeThread.recipient
    return <section className="introductions-page">
      <div className="welcome-row">
        <div><div className="eyebrow"><span className="eyebrow-line"/> PRIVATE CONVERSATION</div><h1>{other?.full_name || 'TalentBridge member'}<span className="title-period">.</span></h1><p className="page-subtitle">Messages are available because this introduction was accepted.</p></div>
        <button className="outline-button" onClick={() => { setActiveThread(null); setMessages([]); setError('') }}><ArrowLeft size={14}/> Back to introductions</button>
      </div>
      <div className="talent-privacy-note"><ShieldCheck size={17}/><p><strong>Private by design.</strong> Only the two participants in this accepted introduction can read or send these messages. Contact details are not shared automatically.</p></div>
      {error && <div className="application-feedback error">{error}</div>}
      <div className="message-thread">
        {messagesLoading ? <div className="talent-state"><LoaderCircle className="auth-spinner" size={18}/> Loading messages…</div> : messages.length === 0 ? <div className="talent-empty"><div><Send size={20}/></div><strong>Start the conversation</strong><p>Send a short message to begin this introduction.</p></div> : messages.map(message => <div key={message.id} className={'thread-message ' + (message.sender_id === userId ? 'mine' : 'theirs')}><div>{message.body}</div><small>{message.sender_id === userId ? 'You' : (other?.full_name || 'Member')} · {new Date(message.created_at).toLocaleString()}</small></div>)}
      </div>
      <form className="thread-composer" onSubmit={event => { event.preventDefault(); void sendMessage() }}>
        <textarea value={draft} onChange={event => setDraft(event.target.value)} maxLength={2000} rows={3} placeholder="Write a message…" aria-label="Write a message"/>
        <div><span>{draft.length}/2000</span><button className="primary-button" type="submit" disabled={!draft.trim() || sending}>{sending ? 'Sending…' : 'Send message'} <Send size={14}/></button></div>
      </form>
    </section>
  }

  const visible = items.filter(item => filter === 'all' || (filter === 'incoming' ? item.referred_profile_id === userId : item.referrer_id === userId))
  return <section className="introductions-page">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> CONSENT-BASED CONNECTIONS</div><h1>Introductions<span className="title-period">.</span></h1><p className="page-subtitle">Review requests and message people after an introduction is accepted.</p></div>
      <button className="outline-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button>
    </div>
    <div className="talent-privacy-note"><ShieldCheck size={17}/><p><strong>You stay in control.</strong> Only accepted introductions unlock private messaging. Declined or pending requests cannot be messaged.</p></div>
    <div className="introduction-toolbar"><div className="introduction-tabs"><button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button><button className={filter === 'incoming' ? 'active' : ''} onClick={() => setFilter('incoming')}>Received</button><button className={filter === 'sent' ? 'active' : ''} onClick={() => setFilter('sent')}>Sent</button></div><span>{visible.length} requests</span></div>
    {notice && <div className="application-feedback success">{notice}</div>}
    {error && <div className="application-feedback error">{error}</div>}
    {loading ? <div className="talent-state"><LoaderCircle className="auth-spinner" size={18}/> Loading introduction requests…</div> : visible.length === 0 ? <div className="talent-empty"><div><Send size={21}/></div><strong>No introduction requests here</strong><p>Requests you send or receive will appear in this space.</p></div> : <div className="introduction-list">
      {visible.map(item => {
        const incoming = item.referred_profile_id === userId
        const other = incoming ? item.sender : item.recipient
        return <article className="introduction-card" key={item.id}>
          <div className="introduction-card-main"><div className="introduction-avatar">{(other?.full_name || 'TB').slice(0,1).toUpperCase()}</div><div><span className="introduction-direction">{incoming ? 'REQUEST RECEIVED' : 'REQUEST SENT'}</span><h3>{other?.full_name || 'TalentBridge member'}</h3><p>{other?.headline || 'Professional profile'}</p><div className="introduction-message">{item.notes || 'No message included.'}</div><small>{new Date(item.created_at).toLocaleDateString()}</small></div></div>
          <div className="introduction-card-actions"><span className={'introduction-status status-' + item.status}><Clock3 size={12}/>{item.status}</span>{incoming && item.status === 'pending' && <div><button className="introduction-decline" disabled={savingId === item.id} onClick={() => void respond(item,'declined')}><X size={13}/> Decline</button><button className="introduction-accept" disabled={savingId === item.id} onClick={() => void respond(item,'accepted')}><Check size={13}/> Accept</button></div>}{item.status === 'accepted' && <button className="introduction-message-button" onClick={() => void openThread(item)}><Send size={13}/> Send message</button>}</div>
        </article>
      })}
    </div>}
    <p className="application-disclaimer">Accepting a request records your consent in TalentBridge. Messaging remains private to the two participants; email and phone details are never shared automatically.</p>
  </section>
}
