import { useEffect, useState } from 'react'
import { Bell, CheckCheck, LoaderCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

type NotificationItem = {
  id: string
  referral_id: string | null
  opportunity_submission_id: string | null
  type: string
  title: string
  body: string
  read_at: string | null
  created_at: string
}

export default function NotificationsBell({ userId, onOpenIntroductions, onOpenApplications }: {
  userId: string
  onOpenIntroductions: (referralId?: string | null) => void
  onOpenApplications: (destination: 'Applications' | 'Applicants') => void
}) {
  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const unread = items.filter(item => !item.read_at).length

  async function load() {
    if (!supabase) { setError('Notifications are unavailable.'); setLoading(false); return }
    const { data, error: queryError } = await supabase
      .from('notifications')
      .select('id,referral_id,opportunity_submission_id,type,title,body,read_at,created_at')
      .order('created_at', { ascending: false })
      .limit(30)
    if (queryError) setError(queryError.message)
    else { setItems((data ?? []) as NotificationItem[]); setError('') }
    setLoading(false)
  }

  useEffect(() => {
    void load()
    if (!supabase) return
    const channel = supabase.channel('user-notifications-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + userId }, () => { void load() })
      .subscribe()
    return () => { void supabase?.removeChannel(channel) }
  }, [userId])

  async function markRead(item: NotificationItem) {
    if (!supabase) return
    if (!item.read_at) {
      const now = new Date().toISOString()
      const { error: updateError } = await supabase.from('notifications').update({ read_at: now }).eq('id', item.id).eq('user_id', userId)
      if (updateError) { setError(updateError.message); return }
      setItems(current => current.map(entry => entry.id === item.id ? { ...entry, read_at: now } : entry))
    }
    setOpen(false)
    if (item.type.startsWith('application_')) {
      onOpenApplications(item.type === 'application_received' ? 'Applicants' : 'Applications')
    } else {
      onOpenIntroductions(item.referral_id)
    }
  }

  async function markAllRead() {
    if (!supabase || unread === 0) return
    const now = new Date().toISOString()
    const { error: updateError } = await supabase.from('notifications').update({ read_at: now }).eq('user_id', userId).is('read_at', null)
    if (updateError) setError(updateError.message)
    else setItems(current => current.map(item => item.read_at ? item : { ...item, read_at: now }))
  }

  return <div className="notifications-wrap">
    <button className="icon-button notification-button" aria-label={unread ? unread + ' unread notifications' : 'Notifications'} aria-expanded={open} onClick={() => { setOpen(value => !value); if (!open) void load() }}>
      <Bell size={18}/>{unread > 0 && <i/>}
      {unread > 0 && <span className="notification-count">{unread > 9 ? '9+' : unread}</span>}
    </button>
    {open && <>
      <button className="notifications-dismiss" aria-label="Close notifications" onClick={() => setOpen(false)}/>
      <section className="notifications-popover" aria-label="Notifications panel">
        <header><div><strong>Notifications</strong><span>{unread} unread</span></div><button onClick={() => void markAllRead()} disabled={!unread}><CheckCheck size={14}/> Mark all read</button></header>
        {error && <p className="notifications-error">{error}</p>}
        {loading ? <div className="notifications-state"><LoaderCircle size={16} className="auth-spinner"/> Loading…</div> : items.length === 0 ? <div className="notifications-state">You're all caught up. New messages, application updates and introductions will appear here.</div> : <div className="notifications-list">{items.map(item => <button key={item.id} className={'notification-item ' + (!item.read_at ? 'unread' : '')} onClick={() => void markRead(item)}><span className="notification-item-dot"/><span><strong>{item.title}</strong><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString()}</time></span></button>)}</div>}
        <footer>Notifications are private to your account.</footer>
      </section>
    </>}
  </div>
}
