import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, RefreshCw, Sparkles, Target } from 'lucide-react'
import { supabase } from '../lib/supabase'

type MatchItem = {
  id: string; title: string; company: string; description: string; category: string;
  location: string; eligibility: string; applicationUrl: string | null;
  skills: string[]; matched: string[]; missing: string[]; score: number | null;
  deadline: string | null
}

function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, ' ')
}

export default function MatchingScreen({ userId }: { userId: string }) {
  const [items, setItems] = useState<MatchItem[]>([])
  const [profileSkills, setProfileSkills] = useState<string[]>([])
  const [headline, setHeadline] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    async function load() {
      if (!supabase) { setError('Database is not configured.'); setLoading(false); return }
      setLoading(true); setError('')
      const [profileResult, skillsResult, opportunitiesResult] = await Promise.all([
        supabase.from('profiles').select('headline').eq('id', userId).maybeSingle(),
        supabase.from('talent_skills').select('skills(name)').eq('profile_id', userId),
        supabase.from('opportunities').select('id,title,description,opportunity_type,location,is_remote,eligibility_notes,application_url,deadline,organizations(name),opportunity_skills(is_required,skills(name))').eq('status', 'published').order('created_at', { ascending: false })
      ])
      if (!active) return
      if (profileResult.error) setError(profileResult.error.message)
      if (skillsResult.error) setError(skillsResult.error.message)
      if (opportunitiesResult.error) setError(opportunitiesResult.error.message)
      const mine = (skillsResult.data ?? []).map((row: any) => row.skills?.name).filter(Boolean) as string[]
      setProfileSkills(mine)
      setHeadline(profileResult.data?.headline ?? '')
      const mineSet = new Set(mine.map(normalize))
      const mapped = (opportunitiesResult.data ?? []).map((row: any) => {
        const required = (row.opportunity_skills ?? []).filter((link: any) => link.is_required).map((link: any) => link.skills?.name).filter(Boolean) as string[]
        const matched = required.filter(skill => mineSet.has(normalize(skill)))
        const missing = required.filter(skill => !mineSet.has(normalize(skill)))
        return {
          id: row.id, title: row.title, company: row.organizations?.name || 'Independent opportunity',
          description: row.description, category: row.opportunity_type || 'Opportunity',
          location: [row.is_remote ? 'Remote' : null, row.location].filter(Boolean).join(' · ') || 'Location not specified',
          eligibility: row.eligibility_notes || 'No additional eligibility notes provided.',
          applicationUrl: row.application_url, skills: required, matched, missing,
          score: required.length ? Math.round(matched.length / required.length * 100) : null,
          deadline: row.deadline
        } satisfies MatchItem
      })
      setItems(mapped.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)))
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [userId, refresh])

  const ranked = useMemo(() => items.filter(item => item.score !== null), [items])
  const average = ranked.length ? Math.round(ranked.reduce((sum, item) => sum + (item.score ?? 0), 0) / ranked.length) : null

  return <div className="page-content matching-page">
    <div className="welcome-row">
      <div><div className="eyebrow"><span className="eyebrow-line"/> TALENT INTELLIGENCE</div><h1>Skill matching<span className="title-period">.</span></h1><p className="page-subtitle">Compare your listed skills with the required skills in published opportunities.</p></div>
      <button className="outline-button" onClick={() => setRefresh(value => value + 1)} disabled={loading}><RefreshCw size={14}/> Refresh matches</button>
    </div>
    <div className="matching-method"><Sparkles size={17}/><span><strong>Transparent matching, not an AI hiring prediction.</strong> Scores show the percentage of listed required skills that also appear on your profile. They do not assess experience, portfolio quality, eligibility or your chance of being selected.</span></div>
    {!headline && <div className="match-profile-hint">Add a professional headline to your profile to give your skills more context.</div>}
    <div className="match-summary-grid">
      <div className="metric-card"><div className="metric-top"><span>Your listed skills</span><Target size={17}/></div><div className="metric-bottom"><strong>{profileSkills.length}</strong><span>On your profile</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Opportunities assessed</span><Sparkles size={17}/></div><div className="metric-bottom"><strong>{ranked.length}</strong><span>With required skills listed</span></div></div>
      <div className="metric-card"><div className="metric-top"><span>Average skill overlap</span><Target size={17}/></div><div className="metric-bottom"><strong>{average === null ? '—' : average + '%'}</strong><span>Across assessed listings</span></div></div>
    </div>
    <section className="panel match-results-panel">
      <div className="panel-heading"><div><div className="section-kicker">YOUR RESULTS</div><h2>Opportunities ranked by skill overlap</h2><p>Exact skill-name matches are used; related skills are not assumed equivalent.</p></div></div>
      {loading ? <div className="empty-state">Comparing your profile with published opportunities…</div> : error ? <div className="opportunity-error">{error}</div> : items.length === 0 ? <div className="empty-state">No published opportunities are available to compare yet.</div> : <div className="match-results-list">{items.map(item => <article className="match-result" key={item.id}>
        <div className="match-result-top"><div><div className="match-result-company">{item.company} · {item.category} · {item.location}</div><h3>{item.title}</h3></div><div className="match-score">{item.score === null ? 'N/A' : item.score + '%'}<small>{item.score === null ? 'No skill data' : 'Skill overlap'}</small></div></div>
        <p className="match-result-description">{item.description}</p>
        {item.score !== null && <div className="match-progress"><span style={{width: item.score + '%'}}/></div>}
        {item.skills.length > 0 ? <div className="match-skill-groups"><div><strong>Matched skills</strong><div className="skill-tags">{item.matched.length ? item.matched.map(skill => <span className="skill-match" key={skill}>{skill}</span>) : <small>No exact matches yet.</small>}</div></div><div><strong>Skills to add or develop</strong><div className="skill-tags">{item.missing.length ? item.missing.map(skill => <span className="skill-gap" key={skill}>{skill}</span>) : <small>All listed required skills are on your profile.</small>}</div></div></div> : <p className="match-no-data">This publisher has not listed required skills, so no overlap score can be calculated.</p>}
        <div className="match-result-footer"><span>{item.deadline ? 'Deadline: ' + new Date(item.deadline).toLocaleDateString() : 'No deadline listed'}</span>{item.applicationUrl && <a href={item.applicationUrl} target="_blank" rel="noreferrer">View application <ArrowUpRight size={14}/></a>}</div>
        <p className="match-eligibility"><strong>Eligibility:</strong> {item.eligibility} Check the provider's requirements before applying.</p>
      </article>)}</div>}
    </section>
  </div>
}
