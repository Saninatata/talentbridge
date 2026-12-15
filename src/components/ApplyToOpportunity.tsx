import { useEffect, useState } from 'react'
import { Send, CheckCircle2, FileText, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { opportunityId: string; userId: string; title: string }

export default function ApplyToOpportunity({ opportunityId, userId, title }: Props) {
  const [open, setOpen] = useState(false)
  const [letter, setLetter] = useState('')
  const [resume, setResume] = useState<File | null>(null)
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

  function chooseResume(file?: File) {
    setError('')
    if (!file) { setResume(null); return }
    if (file.type !== 'application/pdf' || !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please upload a PDF résumé.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Your PDF must be 5 MB or smaller.')
      return
    }
    setResume(file)
  }

  async function submit() {
    if (!supabase) return
    setLoading(true); setError('')
    let resumePath: string | null = null
    try {
      if (resume) {
        resumePath = `${userId}/${opportunityId}/${crypto.randomUUID()}.pdf`
        const { error: uploadError } = await supabase.storage.from('application-resumes').upload(resumePath, resume, {
          contentType: 'application/pdf', upsert: false
        })
        if (uploadError) throw uploadError
      }
      const { error: insertError } = await supabase.from('opportunity_submissions').insert({
        opportunity_id: opportunityId, candidate_id: userId, cover_letter: letter.trim(), resume_path: resumePath
      })
      if (insertError) throw insertError
      setSubmitted(true); setOpen(false); setLetter(''); setResume(null)
    } catch (err) {
      if (resumePath) await supabase.storage.from('application-resumes').remove([resumePath])
      setError(err instanceof Error ? err.message : 'Could not submit your application. Please try again.')
    } finally { setLoading(false) }
  }

  return <div className="native-apply">
    {submitted ? <span className="native-apply-done"><CheckCircle2 size={15}/> Applied</span> : <button className="outline-button" onClick={() => setOpen(v => !v)}>Apply on TalentBridge</button>}
    {open && <div className="native-apply-panel">
      <strong>Apply for {title}</strong>
      <p>Your TalentBridge profile will be shared with the opportunity creator. Add an optional cover letter and PDF résumé.</p>
      <textarea rows={4} maxLength={3000} value={letter} onChange={e => setLetter(e.target.value)} placeholder="Introduce yourself and explain your interest…"/>
      <small>{letter.length}/3000 characters</small>
      <label className="resume-upload-field">
        <span><FileText size={16}/> Résumé (PDF, up to 5 MB)</span>
        <input type="file" accept="application/pdf,.pdf" onChange={e => chooseResume(e.target.files?.[0])}/>
      </label>
      {resume && <div className="resume-selected"><span>{resume.name} · {(resume.size / 1024 / 1024).toFixed(2)} MB</span><button type="button" onClick={() => setResume(null)} aria-label="Remove résumé"><X size={14}/></button></div>}
      {error && <p className="application-feedback error">{error}</p>}
      <div className="native-apply-actions"><button className="outline-button" onClick={() => setOpen(false)}>Cancel</button><button className="primary-button" disabled={loading} onClick={() => void submit()}><Send size={14}/>{loading ? 'Submitting…' : 'Submit application'}</button></div>
    </div>}
  </div>
}
