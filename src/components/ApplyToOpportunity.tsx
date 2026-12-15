import { useEffect, useRef, useState } from 'react'
import { Send, CheckCircle2, FileText, X, UploadCloud, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Props = { opportunityId: string; userId: string; title: string }

export default function ApplyToOpportunity({ opportunityId, userId, title }: Props) {
  const [open, setOpen] = useState(false)
  const [letter, setLetter] = useState('')
  const [resume, setResume] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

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

  useEffect(() => {
    if (!open) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !loading) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, loading])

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
    let failedStage = 'application record creation'
    try {
      if (resume) {
        failedStage = 'résumé upload'
        resumePath = `${userId}/${opportunityId}/${crypto.randomUUID()}.pdf`
        const { error: uploadError } = await supabase.storage.from('application-resumes').upload(resumePath, resume, {
          contentType: 'application/pdf', upsert: false
        })
        if (uploadError) throw uploadError
      }
      failedStage = 'application record creation'
      const { error: insertError } = await supabase.from('opportunity_submissions').insert({
        opportunity_id: opportunityId, candidate_id: userId, cover_letter: letter.trim(), resume_path: resumePath
      })
      if (insertError) throw insertError
      setSubmitted(true); setOpen(false); setLetter(''); setResume(null)
    } catch (err) {
      if (resumePath) await supabase.storage.from('application-resumes').remove([resumePath])
      const detail = err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : err instanceof Error ? err.message : String(err)
      const code = err && typeof err === 'object' && 'code' in err
        ? ` (code: ${String((err as { code: unknown }).code)})` : ''
      setError(`Failed during ${failedStage}: ${detail || 'Unknown error'}${code}`)
    } finally { setLoading(false) }
  }

  return <div className="native-apply">
    {submitted
      ? <span className="native-apply-done"><CheckCircle2 size={15}/> Application submitted</span>
      : <button className="outline-button native-apply-trigger" onClick={() => setOpen(true)}>Apply on TalentBridge <Send size={13}/></button>}
    {open && <div className="apply-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !loading) setOpen(false) }}>
      <section className="apply-modal" role="dialog" aria-modal="true" aria-labelledby="apply-modal-title">
        <header className="apply-modal-header">
          <div className="apply-modal-icon"><FileText size={19}/></div>
          <button className="apply-modal-close" type="button" onClick={() => setOpen(false)} disabled={loading} aria-label="Close application"><X size={18}/></button>
        </header>
        <div className="apply-modal-intro">
          <span className="section-kicker">TALENTBRIDGE APPLICATION</span>
          <h2 id="apply-modal-title">Apply for this opportunity</h2>
          <p className="apply-modal-role">{title}</p>
          <p className="apply-modal-description">Introduce yourself and share the information the opportunity creator needs to review your application.</p>
        </div>
        <div className="apply-profile-notice"><ShieldCheck size={17}/><span>Your TalentBridge profile will be shared with the opportunity creator when you submit.</span></div>
        <label className="apply-field-label" htmlFor="application-cover-letter">Cover letter <span>Optional</span></label>
        <textarea id="application-cover-letter" className="apply-cover-letter" rows={5} maxLength={3000} value={letter} onChange={e => setLetter(e.target.value)} placeholder="Briefly introduce yourself and explain why this opportunity interests you."/>
        <div className="apply-character-count">{letter.length} / 3,000 characters</div>
        <div className="apply-resume-heading"><span className="apply-field-label">Résumé</span><span>Optional · PDF · Max 5 MB</span></div>
        <input ref={fileInput} className="apply-file-input" type="file" accept="application/pdf,.pdf" onChange={e => chooseResume(e.target.files?.[0])}/>
        <button className={`apply-upload-zone ${resume ? 'has-file' : ''}`} type="button" onClick={() => fileInput.current?.click()}>
          <span className="apply-upload-icon"><UploadCloud size={19}/></span>
          <span className="apply-upload-copy"><strong>{resume ? resume.name : 'Choose a résumé to upload'}</strong><small>{resume ? `${(resume.size / 1024 / 1024).toFixed(2)} MB · PDF document` : 'PDF format only. Your document stays private.'}</small></span>
          <span className="apply-upload-action">{resume ? 'Change' : 'Browse'}</span>
        </button>
        {resume && <button className="apply-remove-file" type="button" onClick={() => { setResume(null); if (fileInput.current) fileInput.current.value = '' }}><X size={13}/> Remove file</button>}
        {error && <p className="application-feedback error">{error}</p>}
        <footer className="apply-modal-footer">
          <button className="outline-button apply-cancel" type="button" onClick={() => setOpen(false)} disabled={loading}>Cancel</button>
          <button className="primary-button apply-submit" type="button" disabled={loading} onClick={() => void submit()}><Send size={14}/>{loading ? 'Submitting application…' : 'Submit application'}</button>
        </footer>
        <p className="apply-modal-footnote">You can review your application status from the Applications section.</p>
      </section>
    </div>}
  </div>
}
