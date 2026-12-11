import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Check, LoaderCircle, Plus, X } from 'lucide-react'
import { supabase } from '../lib/supabase'

type Profile = {
  id: string
  full_name: string | null
  headline: string | null
  bio: string | null
  location: string | null
  portfolio_url: string | null
  linkedin_url: string | null
  github_url: string | null
  visibility: 'private' | 'discoverable'
}

type Props = { userId: string; email?: string; onSaved: (profile: Profile) => void; onCancel?: () => void; onSignOut: () => void }

export default function ProfileScreen({ userId, email, onSaved, onCancel, onSignOut }: Props) {
  const [fullName, setFullName] = useState('')
  const [headline, setHeadline] = useState('')
  const [bio, setBio] = useState('')
  const [location, setLocation] = useState('')
  const [portfolioUrl, setPortfolioUrl] = useState('')
  const [linkedinUrl, setLinkedinUrl] = useState('')
  const [githubUrl, setGithubUrl] = useState('')
  const [visibility, setVisibility] = useState<'private' | 'discoverable'>('private')
  const [skills, setSkills] = useState<string[]>([])
  const [skillInput, setSkillInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function loadProfile() {
      if (!supabase) { setError('Database connection is not configured.'); setLoading(false); return }
      const [{ data: profile, error: profileError }, { data: links, error: skillsError }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('talent_skills').select('skills(name)').eq('profile_id', userId),
      ])
      if (!active) return
      if (profileError) setError(profileError.message)
      else if (profile) {
        setFullName(profile.full_name ?? '')
        setHeadline(profile.headline ?? '')
        setBio(profile.bio ?? '')
        setLocation(profile.location ?? '')
        setPortfolioUrl(profile.portfolio_url ?? '')
        setLinkedinUrl(profile.linkedin_url ?? '')
        setGithubUrl(profile.github_url ?? '')
        setVisibility(profile.visibility ?? 'private')
      }
      if (skillsError) setError(skillsError.message)
      else setSkills((links ?? []).map((link: any) => link.skills?.name).filter(Boolean))
      setLoading(false)
    }
    void loadProfile()
    return () => { active = false }
  }, [userId])

  function addSkill() {
    const value = skillInput.trim().replace(/\s+/g, ' ')
    if (!value || skills.some(skill => skill.toLowerCase() === value.toLowerCase()) || skills.length >= 20) return
    setSkills(current => [...current, value])
    setSkillInput('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) { setError('Database connection is not configured.'); return }
    setSaving(true)
    setError('')
    try {
      const profile = {
        id: userId, full_name: fullName.trim(), headline: headline.trim() || null,
        bio: bio.trim() || null, location: location.trim() || null,
        portfolio_url: portfolioUrl.trim() || null, linkedin_url: linkedinUrl.trim() || null,
        github_url: githubUrl.trim() || null, visibility, updated_at: new Date().toISOString(),
      }
      const { error: profileError } = await supabase.from('profiles').upsert(profile, { onConflict: 'id' })
      if (profileError) throw profileError
      if (skills.length) {
        const { error: catalogueError } = await supabase.from('skills').upsert(
          skills.map(name => ({ name })), { onConflict: 'name', ignoreDuplicates: true }
        )
        if (catalogueError) throw catalogueError
      }
      const { data: skillRows, error: lookupError } = await supabase.from('skills').select('id,name').in('name', skills)
      if (lookupError) throw lookupError
      const { error: clearError } = await supabase.from('talent_skills').delete().eq('profile_id', userId)
      if (clearError) throw clearError
      if (skillRows?.length) {
        const { error: linkError } = await supabase.from('talent_skills').insert(
          skillRows.map(skill => ({ profile_id: userId, skill_id: skill.id }))
        )
        if (linkError) throw linkError
      }
      onSaved(profile)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your profile. Please try again.')
    } finally { setSaving(false) }
  }

  if (loading) return <div className="profile-loading"><LoaderCircle size={18}/> Loading your profile…</div>

  return (
    <main className="profile-page">
      <div className="profile-page-top">
        {onCancel && <button className="profile-back" type="button" onClick={onCancel}><ArrowLeft size={15}/> Back to workspace</button>}
        <div className="profile-top-actions"><span className="profile-step">TALENTBRIDGE / YOUR PROFILE</span><button className="profile-signout" type="button" onClick={onSignOut}>Sign out</button></div>
      </div>
      <section className="profile-card">
        <div className="profile-heading"><span className="profile-kicker">YOUR PROFESSIONAL IDENTITY</span><h1>{fullName ? 'Your talent profile.' : 'Let’s build your profile.'}</h1><p>Share the skills and experience you want to be known for. You can update this information at any time.</p></div>
        <form className="profile-form" onSubmit={handleSubmit}>
          <div className="profile-form-grid">
            <label>Full name <input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your full name" maxLength={100} required/></label>
            <label>Email address <input value={email ?? ''} readOnly disabled/></label>
            <label className="profile-span">Professional headline <input value={headline} onChange={e => setHeadline(e.target.value)} placeholder="e.g. Frontend Developer · AI Automation" maxLength={120}/></label>
            <label className="profile-span">About you <textarea value={bio} onChange={e => setBio(e.target.value)} placeholder="Introduce yourself, your strengths and the kind of work you enjoy…" rows={4} maxLength={1200}/></label>
            <label>Location <input value={location} onChange={e => setLocation(e.target.value)} placeholder="e.g. Kano, Nigeria" maxLength={120}/></label>
            <div className="profile-field"><span className="profile-label">Skills <small>{skills.length}/20</small></span><div className="profile-skill-entry"><input value={skillInput} onChange={e => setSkillInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSkill() } }} placeholder="Add a skill and press Enter"/><button type="button" onClick={addSkill} aria-label="Add skill"><Plus size={16}/></button></div><div className="profile-skill-list">{skills.map(skill => <span key={skill}>{skill}<button type="button" onClick={() => setSkills(current => current.filter(item => item !== skill))} aria-label={'Remove ' + skill}><X size={12}/></button></span>)}</div></div>
            <label>Portfolio URL <input type="url" value={portfolioUrl} onChange={e => setPortfolioUrl(e.target.value)} placeholder="https://yourportfolio.com"/></label>
            <label>GitHub URL <input type="url" value={githubUrl} onChange={e => setGithubUrl(e.target.value)} placeholder="https://github.com/username"/></label>
            <label className="profile-span">LinkedIn URL <input type="url" value={linkedinUrl} onChange={e => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/yourname"/></label>
          </div>
          <div className="profile-visibility"><div><strong>Profile visibility</strong><p>Private profiles are visible only to you. Discoverable profiles can be viewed by signed-in TalentBridge users.</p></div><select value={visibility} onChange={e => setVisibility(e.target.value as 'private' | 'discoverable')}><option value="private">Private</option><option value="discoverable">Discoverable</option></select></div>
          {error && <div className="profile-error" role="alert">{error}</div>}
          <div className="profile-actions"><span><Check size={14}/> You control your profile visibility.</span><button type="submit" disabled={saving}>{saving ? <><LoaderCircle className="auth-spinner" size={15}/> Saving…</> : 'Save profile'}</button></div>
        </form>
      </section>
    </main>
  )
}
