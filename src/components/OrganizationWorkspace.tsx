import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Building2, Plus, Save, Send, Pencil, X, ExternalLink, ShieldCheck } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Organization = { id: string; name: string; website_url: string | null; description: string | null; verification_status: string }
type VerificationRequest = { id: string; organization_id: string; status: 'pending' | 'approved' | 'rejected'; created_at: string; reviewer_notes: string | null }
type Listing = {
  id: string; organization_id: string | null; title: string; description: string;
  opportunity_type: string; location: string | null; is_remote: boolean;
  eligibility_notes: string | null; required_education: string | null;
  minimum_experience: number | null; application_url: string | null;
  deadline: string | null; status: 'draft' | 'published' | 'closed'
}

const emptyListing = {
  organization_id: '', title: '', description: '', opportunity_type: 'job',
  location: '', is_remote: false, eligibility_notes: '', required_education: '',
  minimum_experience: '', application_url: '', deadline: '', skills: ''
}

function safeUrl(value: string) {
  if (!value.trim()) return null
  try {
    const parsed = new URL(value.trim())
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.toString() : null
  } catch { return null }
}

export default function OrganizationWorkspace({ userId }: { userId: string }) {
  const [organizations, setOrganizations] = useState<Organization[]>([])
  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showOrgForm, setShowOrgForm] = useState(false)
  const [orgName, setOrgName] = useState('')
  const [orgWebsite, setOrgWebsite] = useState('')
  const [orgDescription, setOrgDescription] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyListing)
  const [verificationRequests, setVerificationRequests] = useState<VerificationRequest[]>([])
  const [verificationOrgId, setVerificationOrgId] = useState<string | null>(null)
  const [verificationWebsite, setVerificationWebsite] = useState('')
  const [verificationRegistry, setVerificationRegistry] = useState('')
  const [verificationEmail, setVerificationEmail] = useState('')
  const [verificationRole, setVerificationRole] = useState('')
  const [verificationExplanation, setVerificationExplanation] = useState('')

  async function loadWorkspace() {
    if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
    const [orgResult, listingResult] = await Promise.all([
      supabase.from('organizations').select('id,name,website_url,description,verification_status').eq('owner_id', userId).order('created_at', { ascending: false }),
      supabase.from('opportunities').select('id,organization_id,title,description,opportunity_type,location,is_remote,eligibility_notes,required_education,minimum_experience,application_url,deadline,status').eq('created_by', userId).order('created_at', { ascending: false })
    ])
    if (orgResult.error) setError(orgResult.error.message)
    else setOrganizations(orgResult.data ?? [])
    if (listingResult.error) setError(listingResult.error.message)
    else setListings((listingResult.data ?? []) as Listing[])
    const requestResult = await supabase.from('organization_verification_requests').select('id,organization_id,status,created_at,reviewer_notes').eq('requester_id', userId).order('created_at', { ascending: false })
    if (requestResult.error) setError(requestResult.error.message)
    else setVerificationRequests((requestResult.data ?? []) as VerificationRequest[])
    setLoading(false)
  }

  useEffect(() => { void loadWorkspace() }, [userId])

  async function createOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const website = safeUrl(orgWebsite)
    if (orgWebsite.trim() && !website) { setError('Enter a valid website URL beginning with https:// or http://.'); setBusy(false); return }
    const { data, error: saveError } = await supabase.from('organizations').insert({
      owner_id: userId, name: orgName.trim(), website_url: website, description: orgDescription.trim() || null
    }).select('id,name,website_url,description,verification_status').single()
    if (saveError) setError(saveError.message)
    else {
      setOrganizations(current => [data, ...current])
      setOrgName(''); setOrgWebsite(''); setOrgDescription(''); setShowOrgForm(false)
      setMessage('Organization workspace created. It is not verified by TalentBridge.')
    }
    setBusy(false)
  }


  async function submitVerification(event: FormEvent<HTMLFormElement>, organizationId: string) {
    event.preventDefault()
    if (!supabase) return
    const website = safeUrl(verificationWebsite)
    const registry = safeUrl(verificationRegistry)
    if (verificationWebsite.trim() && !website) { setError('Official website must be a valid http:// or https:// URL.'); return }
    if (verificationRegistry.trim() && !registry) { setError('Public registry link must be a valid http:// or https:// URL.'); return }
    if (!website && !registry) { setError('Provide an official website or a public business registry link.'); return }
    setBusy(true); setError(''); setMessage('')
    const { error: requestError } = await supabase.from('organization_verification_requests').insert({
      organization_id: organizationId, requester_id: userId, official_website_url: website,
      public_registry_url: registry, organization_email: verificationEmail.trim() || null,
      requester_role: verificationRole.trim(), explanation: verificationExplanation.trim(), status: 'pending'
    })
    if (requestError) setError(requestError.code === '23505' ? 'A verification request is already pending for this organization.' : requestError.message)
    else {
      setMessage('Verification request submitted. TalentBridge must review the evidence before the organization can be marked verified.')
      setVerificationOrgId(null); setVerificationWebsite(''); setVerificationRegistry(''); setVerificationEmail(''); setVerificationRole(''); setVerificationExplanation('')
      await loadWorkspace()
    }
    setBusy(false)
  }

  function latestVerification(organizationId: string) {
    return verificationRequests.find(request => request.organization_id === organizationId)
  }

  function startEdit(item: Listing) {
    setEditingId(item.id)
    setForm({
      organization_id: item.organization_id ?? '', title: item.title, description: item.description,
      opportunity_type: item.opportunity_type, location: item.location ?? '', is_remote: item.is_remote,
      eligibility_notes: item.eligibility_notes ?? '', required_education: item.required_education ?? '',
      minimum_experience: item.minimum_experience == null ? '' : String(item.minimum_experience),
      application_url: item.application_url ?? '', deadline: item.deadline ? item.deadline.slice(0, 10) : '',
      skills: ''
    })
    setError(''); setMessage('Editing listing. Required skills can be re-entered, or leave blank to keep the existing list.')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function resetForm() { setEditingId(null); setForm(emptyListing); setError(''); setMessage('') }

  async function saveListing(event: FormEvent<HTMLFormElement>, status: 'draft' | 'published') {
    event.preventDefault()
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const appUrl = safeUrl(form.application_url)
    if (form.application_url.trim() && !appUrl) { setError('Application URL must be a valid http:// or https:// link.'); setBusy(false); return }
    if (form.deadline && new Date(form.deadline + 'T23:59:59') < new Date()) { setError('Choose a future deadline.'); setBusy(false); return }
    const payload = {
      organization_id: form.organization_id || null, created_by: userId,
      title: form.title.trim(), description: form.description.trim(),
      opportunity_type: form.opportunity_type, location: form.location.trim() || null,
      is_remote: form.is_remote, eligibility_notes: form.eligibility_notes.trim() || null,
      required_education: form.required_education.trim() || null,
      minimum_experience: form.minimum_experience === '' ? null : Number(form.minimum_experience),
      application_url: appUrl, deadline: form.deadline ? new Date(form.deadline + 'T23:59:59').toISOString() : null,
      status, updated_at: new Date().toISOString()
    }
    if (payload.minimum_experience !== null && (!Number.isFinite(payload.minimum_experience) || payload.minimum_experience < 0)) {
      setError('Minimum experience must be zero or a positive number.'); setBusy(false); return
    }
    let listingId = editingId
    let saveError: { message: string } | null = null
    if (editingId) {
      const result = await supabase.from('opportunities').update(payload).eq('id', editingId).eq('created_by', userId)
      saveError = result.error
    } else {
      const result = await supabase.from('opportunities').insert(payload).select('id').single()
      saveError = result.error
      listingId = result.data?.id ?? null
    }
    if (saveError || !listingId) { setError(saveError?.message || 'Could not save this listing.'); setBusy(false); return }

    const skillNames = form.skills.split(',').map(s => s.trim()).filter(Boolean).filter((s, i, a) => a.findIndex(x => x.toLowerCase() === s.toLowerCase()) === i).slice(0, 20)
    if (skillNames.length) {
      const { error: skillError } = await supabase.from('skills').upsert(skillNames.map(name => ({ name })), { onConflict: 'name', ignoreDuplicates: true })
      if (skillError) { setError('Listing saved, but skills could not be saved: ' + skillError.message); setBusy(false); await loadWorkspace(); return }
      const { data: skillRows, error: fetchError } = await supabase.from('skills').select('id,name').in('name', skillNames)
      if (fetchError) { setError('Listing saved, but skills could not be linked: ' + fetchError.message); setBusy(false); await loadWorkspace(); return }
      if (!editingId || form.skills.trim()) {
        await supabase.from('opportunity_skills').delete().eq('opportunity_id', listingId)
        const { error: linkError } = await supabase.from('opportunity_skills').insert((skillRows ?? []).map(skill => ({ opportunity_id: listingId, skill_id: skill.id, is_required: true })))
        if (linkError) { setError('Listing saved, but required skills could not be linked: ' + linkError.message); setBusy(false); await loadWorkspace(); return }
      }
    }
    setMessage(status === 'published' ? 'Listing published and visible in the opportunity explorer.' : 'Draft saved.')
    resetForm()
    await loadWorkspace()
    setBusy(false)
  }

  async function changeStatus(item: Listing, status: 'published' | 'closed') {
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const { error: updateError } = await supabase.from('opportunities').update({ status, updated_at: new Date().toISOString() }).eq('id', item.id).eq('created_by', userId)
    if (updateError) setError(updateError.message)
    else setMessage(status === 'published' ? 'Listing published.' : 'Listing closed.')
    await loadWorkspace(); setBusy(false)
  }

  return <div className="page-content org-workspace">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> PUBLISHER WORKSPACE</div><h1>Organizations<span className="title-period">.</span></h1><p className="page-subtitle">Create an organization profile and publish opportunities with clear eligibility details.</p></div>
      <button className="primary-button" onClick={() => setShowOrgForm(v => !v)}><Plus size={17}/> Add organization</button>
    </div>
    <div className="org-notice"><Building2 size={17}/><span>Verification status is shown for each organization below. Only organizations marked <strong>verified</strong> have been approved by TalentBridge.</span></div>
    {error && <div className="org-feedback error">{error}</div>}
    {message && <div className="org-feedback success">{message}</div>}
    {showOrgForm && <section className="panel org-form-panel"><div className="panel-heading compact"><div><div className="section-kicker">NEW ORGANIZATION</div><h2>Organization details</h2></div><button className="icon-button small-icon" onClick={() => setShowOrgForm(false)} aria-label="Close"><X size={18}/></button></div><form className="org-form" onSubmit={createOrganization}>
      <label>Organization name<input required maxLength={100} value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="e.g. Northstar Labs"/></label>
      <label>Website URL<input value={orgWebsite} onChange={e => setOrgWebsite(e.target.value)} placeholder="https://example.com"/></label>
      <label className="org-span">Description<textarea rows={3} maxLength={800} value={orgDescription} onChange={e => setOrgDescription(e.target.value)} placeholder="What does this organization do?"/></label>
      <div className="org-span org-form-actions"><button className="primary-button" disabled={busy}><Save size={15}/> {busy ? 'Saving…' : 'Create organization'}</button></div>
    </form></section>}

    <section className="panel org-list-panel">
      <div className="panel-heading compact"><div><div className="section-kicker">ORGANIZATION STATUS</div><h2>Your organizations</h2><p>Verification is reviewed by TalentBridge, not self-issued.</p></div></div>
      {organizations.length === 0 ? <div className="empty-state">Create an organization to manage its verification request.</div> : <div className="managed-list">{organizations.map(org => {
        const request = latestVerification(org.id)
        const status = org.verification_status === 'verified' ? 'verified' : request?.status || org.verification_status || 'unverified'
        return <article className="managed-item" key={org.id}>
          <div className="managed-copy"><strong>{org.name}</strong><span>{org.website_url || 'No website provided'}</span><small className={'managed-status ' + status}>{status === 'approved' ? 'verified' : status}</small>{request?.reviewer_notes && <span>Reviewer note: {request.reviewer_notes}</span>}</div>
          <div className="managed-actions">
            {org.verification_status !== 'verified' && request?.status !== 'pending' && <button className="outline-button" onClick={() => { setVerificationOrgId(verificationOrgId === org.id ? null : org.id); setVerificationWebsite(org.website_url || '') }}><ShieldCheck size={14}/> Request verification</button>}
            {org.verification_status === 'verified' && <span className="org-inline-note">Verified organization</span>}
          </div>
          {verificationOrgId === org.id && <form className="org-form verification-form" onSubmit={e => { void submitVerification(e, org.id) }}>
            <label>Official website<input value={verificationWebsite} onChange={e => setVerificationWebsite(e.target.value)} placeholder="https://company.example"/></label>
            <label>Public business registry / official listing<input value={verificationRegistry} onChange={e => setVerificationRegistry(e.target.value)} placeholder="https://..."/></label>
            <label>Organization contact email (optional)<input type="email" value={verificationEmail} onChange={e => setVerificationEmail(e.target.value)} placeholder="name@company.example"/></label>
            <label>Your role at the organization<input required maxLength={100} value={verificationRole} onChange={e => setVerificationRole(e.target.value)} placeholder="Founder, HR manager, authorized representative"/></label>
            <label className="org-span">Additional context<textarea required rows={3} maxLength={1200} value={verificationExplanation} onChange={e => setVerificationExplanation(e.target.value)} placeholder="Explain your relationship to the organization and where the public evidence confirms its identity."/></label>
            <div className="org-span org-inline-note">Only submit public business evidence and a work contact. Do not upload identity documents, passwords, payment details, or confidential records. Submission does not guarantee approval.</div>
            <div className="org-span org-form-actions"><button className="primary-button" disabled={busy}><ShieldCheck size={14}/> {busy ? 'Submitting…' : 'Submit for review'}</button><button type="button" className="outline-button" onClick={() => setVerificationOrgId(null)}>Cancel</button></div>
          </form>}
        </article>
      })}</div>}
    </section>
    <section className="panel org-form-panel">
      <div className="panel-heading compact"><div><div className="section-kicker">{editingId ? 'EDIT LISTING' : 'OPPORTUNITY COMPOSER'}</div><h2>{editingId ? 'Update opportunity' : 'Create an opportunity'}</h2><p>Save privately as a draft or publish it to the explorer.</p></div></div>
      {organizations.length === 0 && <div className="org-inline-note">Create an organization first, then select it here before saving or publishing an opportunity.</div>}
      <form className="org-form" onSubmit={e => { void saveListing(e, 'draft') }}>
        <label>Organization<select required value={form.organization_id} onChange={e => setForm(f => ({...f, organization_id:e.target.value}))}><option value="">Select an organization</option>{organizations.map(org => <option key={org.id} value={org.id}>{org.name} · {org.verification_status === 'verified' ? 'Verified' : org.verification_status === 'pending' ? 'Pending review' : org.verification_status === 'rejected' ? 'Verification rejected' : 'Unverified'}</option>)}</select></label>
        <label>Opportunity type<select value={form.opportunity_type} onChange={e => setForm(f => ({...f, opportunity_type:e.target.value}))}><option value="job">Job</option><option value="internship">Internship</option><option value="freelance">Freelance</option><option value="contract">Contract</option><option value="scholarship">Scholarship</option><option value="volunteer">Volunteer</option></select></label>
        <label className="org-span">Title<input required maxLength={140} value={form.title} onChange={e => setForm(f => ({...f,title:e.target.value}))} placeholder="e.g. Junior Frontend Developer"/></label>
        <label className="org-span">Description<textarea required rows={5} maxLength={5000} value={form.description} onChange={e => setForm(f => ({...f,description:e.target.value}))} placeholder="Describe the work, responsibilities and what the opportunity offers."/></label>
        <label>Location<input value={form.location} onChange={e => setForm(f => ({...f,location:e.target.value}))} placeholder="City, country or time zone"/></label>
        <label className="org-check"><input type="checkbox" checked={form.is_remote} onChange={e => setForm(f => ({...f,is_remote:e.target.checked}))}/> Remote opportunity</label>
        <label className="org-span">Eligibility notes<textarea rows={3} value={form.eligibility_notes} onChange={e => setForm(f => ({...f,eligibility_notes:e.target.value}))} placeholder="Age, location, work authorization, required documents, or other eligibility conditions."/></label>
        <label>Required education<input value={form.required_education} onChange={e => setForm(f => ({...f,required_education:e.target.value}))} placeholder="e.g. No degree required"/></label>
        <label>Minimum experience (years)<input type="number" min="0" step="0.5" value={form.minimum_experience} onChange={e => setForm(f => ({...f,minimum_experience:e.target.value}))} placeholder="Optional"/></label>
        <label>Application URL<input value={form.application_url} onChange={e => setForm(f => ({...f,application_url:e.target.value}))} placeholder="https://..."/></label>
        <label>Application deadline<input type="date" value={form.deadline} onChange={e => setForm(f => ({...f,deadline:e.target.value}))}/></label>
        <label className="org-span">Required skills <small>Separate skills with commas (up to 20).</small><input value={form.skills} onChange={e => setForm(f => ({...f,skills:e.target.value}))} placeholder="Python, Communication, React"/></label>
        <div className="org-span org-form-actions"><button type="submit" className="outline-button" disabled={busy || organizations.length === 0}><Save size={15}/> Save draft</button><button type="button" className="primary-button" disabled={busy || organizations.length === 0} onClick={e => { const formElement = e.currentTarget.form; if (formElement?.reportValidity()) void saveListing({ preventDefault: () => {} } as FormEvent<HTMLFormElement>, 'published') }}><Send size={15}/> Publish opportunity</button>{editingId && <button type="button" className="outline-button" onClick={resetForm}><X size={15}/> Cancel edit</button>}</div>
      </form>
    </section>
    <section className="panel org-list-panel"><div className="panel-heading compact"><div><div className="section-kicker">YOUR LISTINGS</div><h2>Managed opportunities</h2></div><span className="readiness-count">{listings.length} total</span></div>
      {loading ? <div className="empty-state">Loading your organizations and listings…</div> : listings.length === 0 ? <div className="empty-state">No opportunities created yet.</div> : <div className="managed-list">{listings.map(item => <article className="managed-item" key={item.id}><div className="managed-copy"><strong>{item.title}</strong><span>{organizations.find(org => org.id === item.organization_id)?.name || 'Organization'} · {item.opportunity_type}</span><small className={'managed-status '+item.status}>{item.status}</small></div><div className="managed-actions"><button className="outline-button" onClick={() => startEdit(item)}><Pencil size={14}/> Edit</button>{item.status !== 'published' && <button className="primary-button" disabled={busy} onClick={() => void changeStatus(item,'published')}><Send size={14}/> Publish</button>}{item.status === 'published' && <button className="outline-button" disabled={busy} onClick={() => void changeStatus(item,'closed')}>Close listing</button>}{item.application_url && <a href={item.application_url} target="_blank" rel="noreferrer" aria-label="Open application link"><ExternalLink size={15}/></a>}</div></article>)}</div>}
    </section>
  </div>
}
