import { useEffect, useState } from 'react'
import { Send, CheckCircle2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { opportunityId: string; userId: string; title: string }

export default function ApplyToOpportunity({ opportunityId, userId, title }: Props) {
  const [open, setOpen] = useState(false)
  const [letter, setLetter] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    async function check() {
      if (!supabase) return
      const { data } = await supabase.from('opportunity_submissions').select('id,status').eq('opportunity_id', opportunityId).eq('candidate_id', userId).maybeSingle()
      if (active && data) setSubmitted(data.status !== 'withdrawn')
    }
    void check()
    return () => { active = false }
  }, [opportunityId, userId])
  async function submit() {
    if (!supabase) return
    setLoading(true); setError('')
    const { error: insertError } = await supabase.from('opportunity_submissions').insert({
      opportunity_id: opportunityId, candidate_id: userId, cover_letter: letter.trim()
    })
    if (insertError) setError(insertError.code === '23505' ? 'You have already submitted an application for this opportunity.' : insertError.message)
    else { setSubmitted(true); setOpen(false); setLetter('') }
    setLoading(false)
  }
  return <div className="native-apply">
    {submitted ? <span className="native-apply-done"><CheckCircle2 size={15}/> Applied</span> : <button className="outline-button" onClick={() => setOpen(v => !v)}>Apply on TalentBridge</button>}
    {open && <div className="native-apply-panel">
      <strong>Apply for {title}</strong>
      <p>Your TalentBridge profile will be shared with the opportunity creator. Add an optional cover letter.</p>
      <textarea rows={4} maxLength={3000} value={letter} onChange={e => setLetter(e.target.value)} placeholder="Introduce yourself and explain your interest…"/>
      <small>{letter.length}/3000 characters</small>
      {error && <p className="application-feedback error">{error}</p>}
      <div className="native-apply-actions"><button className="outline-button" onClick={() => setOpen(false)}>Cancel</button><button className="primary-button" disabled={loading} onClick={() => void submit()}><Send size={14}/>{loading ? 'Submitting…' : 'Submit application'}</button></div>
    </div>}
  </div>
}
