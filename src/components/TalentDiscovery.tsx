import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Compass, LoaderCircle, Search, Send, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react'
import { supabase } from '../lib/supabase'

type TalentProfile = {
  id: string
  full_name: string | null
  headline: string | null
  bio: string | null
  location: string | null
  portfolio_url: string | null
  github_url: string | null
  linkedin_url: string | null
  talent_skills: { skills: { name: string } | null }[]
}

export default function TalentDiscovery({ userId }: { userId: string }) {
  const [profiles, setProfiles] = useState<TalentProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('')
  const [requestingId, setRequestingId] = useState('')
  const [requestMessage, setRequestMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    async function loadTalent() {
      if (!supabase) {
        setError('The talent database is not configured.')
        setLoading(false)
        return
      }
      const { data, error: queryError } = await supabase
        .from('profiles')
        .select('id,full_name,headline,bio,location,portfolio_url,github_url,linkedin_url,talent_skills(skills(name))')
        .eq('visibility', 'discoverable')
        .neq('id', userId)
        .order('updated_at', { ascending: false })
      if (!active) return
      if (queryError) setError(queryError.message)
      else setProfiles((data ?? []) as unknown as TalentProfile[])
      setLoading(false)
    }
    void loadTalent()
    return () => { active = false }
  }, [userId])

  async function sendIntroduction(profileId: string) {
    if (!supabase) return
    setSending(true); setFeedback('')
    const { error: insertError } = await supabase.from('referrals').insert({ referrer_id: userId, referred_profile_id: profileId, status: 'pending', notes: requestMessage.trim() || null })
    if (insertError) setFeedback(insertError.message)
    else { setFeedback('Introduction request sent. The recipient can accept or decline it.'); setRequestingId(''); setRequestMessage('') }
    setSending(false)
  }

  const locations = useMemo(() => Array.from(new Set(profiles.map(profile => profile.location?.trim()).filter((value): value is string => Boolean(value)))).sort(), [profiles])
  const filtered = useMemo(() => profiles.filter(profile => {
    const skills = profile.talent_skills.map(link => link.skills?.name ?? '').join(' ')
    const searchable = [profile.full_name, profile.headline, profile.bio, profile.location, skills].filter(Boolean).join(' ').toLowerCase()
    const matchesQuery = searchable.includes(query.trim().toLowerCase())
    const matchesLocation = !location || profile.location === location
    return matchesQuery && matchesLocation
  }), [profiles, query, location])

  return (
    <section className="talent-discovery-page">
      <div className="talent-discovery-heading">
        <div>
          <div className="section-kicker">DISCOVER PEOPLE</div>
          <h1>Talent discovery<span>.</span></h1>
          <p>Explore member profiles that have been intentionally made discoverable.</p>
        </div>
        <div className="talent-count"><Users size={16}/><strong>{profiles.length}</strong><span>discoverable profiles</span></div>
      </div>

      <div className="talent-privacy-note"><ShieldCheck size={17}/><p><strong>Privacy by choice.</strong> Only profiles set to Discoverable appear here. Private profiles remain hidden. Contact details and email addresses are not displayed.</p></div>

      {feedback && <div className="application-feedback success">{feedback}</div>}
      <div className="talent-search-panel">
        <label className="talent-search-input"><Search size={17}/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search names, skills, experience or keywords…" /></label>
        <label className="talent-location-filter"><SlidersHorizontal size={15}/><select value={location} onChange={event => setLocation(event.target.value)}><option value="">All locations</option>{locations.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
        {(query || location) && <button className="talent-clear-filter" onClick={() => { setQuery(''); setLocation('') }}>Clear filters</button>}
      </div>

      {loading && <div className="talent-state"><LoaderCircle className="auth-spinner" size={18}/> Loading discoverable profiles…</div>}
      {error && <div className="talent-error">Could not load talent profiles: {error}</div>}
      {!loading && !error && filtered.length === 0 && <div className="talent-empty"><div><Compass size={22}/></div><strong>{profiles.length ? 'No profiles match those filters' : 'No discoverable profiles yet'}</strong><p>{profiles.length ? 'Try another skill, keyword or location.' : 'When members choose Discoverable in their profile settings, their professional profile can appear here.'}</p></div>}

      {!loading && !error && filtered.length > 0 && <div className="talent-results-meta">Showing <strong>{filtered.length}</strong> of {profiles.length} discoverable profiles</div>}
      <div className="talent-profile-grid">
        {filtered.map(profile => {
          const skills = profile.talent_skills.map(link => link.skills?.name).filter((name): name is string => Boolean(name))
          const initials = (profile.full_name || 'TB').trim().split(/\\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()
          return <article className="talent-profile-card" key={profile.id}>
            <div className="talent-card-top"><div className="talent-avatar">{initials || 'TB'}</div><span className="talent-visible-label"><span/> Discoverable</span></div>
            <h2>{profile.full_name || 'TalentBridge member'}</h2>
            <p className="talent-headline">{profile.headline || 'Professional profile'}</p>
            {profile.location && <p className="talent-location">{profile.location}</p>}
            <p className="talent-bio">{profile.bio || 'This member has not added a biography yet.'}</p>
            <div className="talent-skill-tags">{skills.length ? skills.map(skill => <span key={skill}>{skill}</span>) : <small>No skills listed</small>}</div>
            <div className="talent-connect-area">
              {requestingId === profile.id ? <div className="talent-request-form"><textarea rows={2} maxLength={500} value={requestMessage} onChange={event => setRequestMessage(event.target.value)} placeholder="Add a short introduction message (optional)…"/><div><button className="talent-request-cancel" onClick={() => { setRequestingId(""); setRequestMessage("") }}>Cancel</button><button className="talent-request-send" disabled={sending} onClick={() => void sendIntroduction(profile.id)}><Send size={13}/>{sending ? "Sending…" : "Send request"}</button></div></div> : <button className="talent-request-button" onClick={() => { setRequestingId(profile.id); setFeedback("") }}><Send size={13}/> Request introduction</button>}
            </div>
            <div className="talent-card-links">
              {profile.portfolio_url && <a href={profile.portfolio_url} target="_blank" rel="noreferrer">Portfolio <ArrowUpRight size={13}/></a>}
              {profile.github_url && <a href={profile.github_url} target="_blank" rel="noreferrer">GitHub <ArrowUpRight size={13}/></a>}
              {profile.linkedin_url && <a href={profile.linkedin_url} target="_blank" rel="noreferrer">LinkedIn <ArrowUpRight size={13}/></a>}
            </div>
          </article>
        })}
      </div>
      <p className="talent-discovery-footnote">Profiles are self-published by members. TalentBridge does not independently verify qualifications, employment history or portfolio claims.</p>
    </section>
  )
}
