import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import AuthScreen from './components/AuthScreen'
import LandingPage from './components/LandingPage'
import ProfileScreen from './components/ProfileScreen'
import OrganizationWorkspace from './components/OrganizationWorkspace'
import MatchingScreen from './components/MatchingScreen'
import ApplicationsScreen from './components/ApplicationsScreen'
import ApplicantManagement from './components/ApplicantManagement'
import TalentDiscovery from './components/TalentDiscovery'
import IntroductionsScreen from './components/IntroductionsScreen'
import NotificationsBell from './components/NotificationsBell'
import AdminVerificationScreen from './components/AdminVerificationScreen'
import ApplyToOpportunity from './components/ApplyToOpportunity'
import AnalyticsScreen from './components/AnalyticsScreen'
import SettingsScreen from './components/SettingsScreen'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BriefcaseBusiness,
  Building2, CheckCircle2, ChevronDown, CircleHelp, Compass, FileText,
  Filter, LayoutDashboard, Menu, MoreHorizontal, Plus, Search, Settings,
  ShieldCheck, Sparkles, Users, X, Zap
} from 'lucide-react'

type Opportunity = {
  id: string
  title: string
  company: string
  category: string
  location: string
  skills: string[]
  reward: string
  rewardType: string
  status: string
  applicationUrl: string | null
  description: string
  eligibility: string
  initials: string
  tone: string
}

const navItems = [
  { label: 'Overview', icon: LayoutDashboard },
  { label: 'Opportunities', icon: Compass },
  { label: 'Talent pool', icon: Users },
  { label: 'Introductions', icon: FileText },
  { label: 'AI matching', icon: Sparkles },
  { label: 'Applications', icon: FileText },
  { label: 'Applicants', icon: Users },
]

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [passwordRecovery, setPasswordRecovery] = useState(false)
  const [showAuth, setShowAuth] = useState(false)

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setAuthReady(true)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
      setUser(session?.user ?? null)
      setAuthReady(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (!authReady) return <div className="auth-loading">Loading VEYRA…</div>
  if (passwordRecovery) return <AuthScreen recoveryMode onPasswordUpdated={() => setPasswordRecovery(false)} />
  if (!user && !showAuth) return <LandingPage onGetStarted={() => setShowAuth(true)} onSignIn={() => setShowAuth(true)} />
  if (!user) return <AuthScreen onBackToLanding={() => setShowAuth(false)} />
  return <Dashboard user={user} onSignOut={() => { void supabase?.auth.signOut() }} />
}

function Dashboard({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const [profileReady, setProfileReady] = useState(false)
  const [hasProfile, setHasProfile] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [canManageApplicants, setCanManageApplicants] = useState(false)

  useEffect(() => {
    let active = true
    async function checkOpportunityCreator() {
      if (!supabase) return
      const { data, error } = await supabase.from('opportunities').select('id').eq('created_by', user.id).limit(1)
      if (!active) return
      if (error) console.error('Could not check opportunity creator access:', error.message)
      setCanManageApplicants(Boolean(data?.length))
    }
    void checkOpportunityCreator()
    return () => { active = false }
  }, [user.id])

  useEffect(() => {
    let active = true
    if (!supabase) return
    supabase.rpc('is_platform_admin').then(({ data, error }) => {
      if (!active) return
      if (error) console.error('Could not check platform admin access:', error.message)
      setIsPlatformAdmin(data === true)
    })
    return () => { active = false }
  }, [user.id])

  useEffect(() => {
    let active = true
    async function checkProfile() {
      if (!supabase) { setProfileReady(true); return }
      const { data, error } = await supabase.from('profiles').select('id,headline,bio,location,portfolio_url,github_url,linkedin_url').eq('id', user.id).maybeSingle()
      if (!active) return
      if (error) console.error('Could not load profile:', error.message)
      setHasProfile(Boolean(data && (data.headline || data.bio || data.location || data.portfolio_url || data.github_url || data.linkedin_url)))
      setProfileReady(true)
    }
    void checkProfile()
    return () => { active = false }
  }, [user.id])

  const [active, setActive] = useState('Overview')
  const [initialThreadId, setInitialThreadId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All categories')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const [liveOpportunities, setLiveOpportunities] = useState<Opportunity[]>([])
  const [opportunitiesLoading, setOpportunitiesLoading] = useState(true)
  const [opportunitiesError, setOpportunitiesError] = useState('')

  useEffect(() => {
    let active = true
    async function loadOpportunities() {
      if (!supabase) {
        setOpportunitiesError('The opportunity database is not configured.')
        setOpportunitiesLoading(false)
        return
      }
      const { data, error } = await supabase
        .from('opportunities')
        .select('id,title,description,opportunity_type,location,is_remote,eligibility_notes,application_url,deadline,organizations(name),opportunity_skills(is_required,skills(name))')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
      if (!active) return
      if (error) {
        setOpportunitiesError(error.message)
      } else {
        const mapped = (data ?? []).map((row: any) => ({
          id: row.id,
          title: row.title,
          company: row.organizations?.name || 'Independent opportunity',
          category: row.opportunity_type || 'Other',
          location: [row.is_remote ? 'Remote' : null, row.location].filter(Boolean).join(' · ') || 'Location not specified',
          skills: (row.opportunity_skills ?? []).map((link: any) => link.skills?.name).filter(Boolean),
          reward: 'Not listed',
          rewardType: 'Check provider details',
          status: row.deadline && new Date(row.deadline) < new Date() ? 'Deadline passed' : 'Published',
          applicationUrl: row.application_url,
          description: row.description,
          eligibility: row.eligibility_notes || 'No additional eligibility notes provided.',
          initials: (row.organizations?.name || 'TB').slice(0, 1).toUpperCase(),
          tone: 'green',
        }))
        setLiveOpportunities(mapped)
      }
      setOpportunitiesLoading(false)
    }
    void loadOpportunities()
    return () => { active = false }
  }, [])

  const filtered = useMemo(() => liveOpportunities.filter((item) => {
    const matchesQuery = `${item.title} ${item.company} ${item.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase())
    const matchesCategory = category === 'All categories' || item.category === category
    return matchesQuery && matchesCategory
  }), [liveOpportunities, query, category])

  const pageTitle = active === 'Overview' ? 'Overview' : active

  if (!profileReady) return <div className="auth-loading">Preparing your workspace…</div>
  if (!hasProfile || editingProfile) return <ProfileScreen userId={user.id} email={user.email} onSaved={() => { setHasProfile(true); setEditingProfile(false) }} onCancel={hasProfile ? () => setEditingProfile(false) : undefined } onSignOut={onSignOut} />

  return (
    <div className="app-shell">
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark" aria-label="VEYRA"><svg viewBox="0 0 64 40" aria-hidden="true" focusable="false"><path d="M5 7 C8 3 13 3 17 7 L34 24 C36 26 38 26 40 24 L52 11 C55 8 59 9 61 12 C63 15 62 18 59 21 L45 35 C39 41 31 41 25 35 L5 15 C2 12 2 9 5 7 Z" fill="currentColor"/></svg></div>
          <div><strong>VEYRA</strong><span>OPPORTUNITY NETWORK</span></div>
          <button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18}/></button>
        </div>

        <div className="workspace-switch">
          <div className="workspace-avatar" aria-label="VEYRA emblem"><svg viewBox="0 0 64 40" aria-hidden="true"><path d="M5 7 C8 3 13 3 17 7 L34 24 C36 26 38 26 40 24 L52 11 C55 8 59 9 61 12 C63 15 62 18 59 21 L45 35 C39 41 31 41 25 35 L5 15 C2 12 2 9 5 7 Z" fill="currentColor"/></svg></div>
          <div className="workspace-copy"><strong>VEYRA</strong><span>Workspace</span></div>
          <ChevronDown size={15} className="muted-icon"/>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav">
          {navItems.filter(({ label }) => label !== 'Applicants' || canManageApplicants).map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${active === label ? 'active' : ''}`} onClick={() => { setActive(label); setSidebarOpen(false) }}>
              <Icon size={18}/><span>{label}</span>{label === 'AI matching' && <span className="nav-new">AI</span>}
            </button>
          ))}
        </nav>

        <div className="nav-label nav-label-spaced">MANAGE</div>
        <nav className="main-nav">
          <button className="nav-item" onClick={() => { setEditingProfile(true); setSidebarOpen(false) }}><Users size={18}/><span>My profile</span></button>
          <button className={`nav-item ${active === 'Organizations' ? 'active' : ''}`} onClick={() => { setActive('Organizations'); setSidebarOpen(false) }}><Building2 size={18}/><span>Organizations</span></button>
          {isPlatformAdmin && <button className={`nav-item ${active === 'Admin verification' ? 'active' : ''}`} onClick={() => { setActive('Admin verification'); setSidebarOpen(false) }}><ShieldCheck size={18}/><span>Admin verification</span></button>}
          <button className="nav-item" onClick={() => setActive('Analytics')}><Activity size={18}/><span>Analytics</span></button>
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Explore the platform guide and learn how VEYRA works.</p><button onClick={() => setActive('Help center')}>Visit help center <ArrowRight size={13}/></button></div>
          <button className="nav-item" onClick={() => setActive('Settings')}><Settings size={18}/><span>Settings</span></button>
          <div className="user-profile"><div className="profile-avatar">MS</div><div className="profile-copy"><strong>{user.user_metadata?.full_name || user.email || "VEYRA member"}</strong><span>Signed in</span></div><button className="signout-button" onClick={onSignOut}>Sign out</button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20}/></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <div className="system-status"><span className="status-dot"/><span>System operational</span></div>
            <NotificationsBell userId={user.id} onOpenIntroductions={(referralId) => { setInitialThreadId(referralId ?? null); setActive('Introductions') }} onOpenApplications={(destination) => setActive(destination)} />
            <div className="top-avatar">{(user.user_metadata?.full_name || user.email || "TB").slice(0, 2).toUpperCase()}</div>
          </div>
        </header>

        <div className="page-content">
          {active === 'Admin verification' && isPlatformAdmin ? <AdminVerificationScreen /> : active === 'Organizations' ? <OrganizationWorkspace userId={user.id} /> : active === 'Introductions' ? <IntroductionsScreen userId={user.id} initialThreadId={initialThreadId} onInitialThreadOpened={() => setInitialThreadId(null)} /> : active === 'Talent pool' ? <TalentDiscovery userId={user.id} /> : active === 'AI matching' ? <MatchingScreen userId={user.id} /> : active === 'Applications' ? <ApplicationsScreen userId={user.id} /> : active === 'Applicants' && canManageApplicants ? <ApplicantManagement userId={user.id} /> : active === 'Analytics' ? <AnalyticsScreen userId={user.id} /> : active === 'Settings' ? <SettingsScreen userId={user.id} email={user.email} /> : active === 'Help center' ? <HelpCenterScreen onNavigate={setActive} /> : active === 'Opportunities' ? <OpportunitiesWorkspace items={liveOpportunities} loading={opportunitiesLoading} error={opportunitiesError} userId={user.id} /> : <>
          <div className="welcome-row">
            <div><div className="eyebrow"><span className="eyebrow-line"/> MONDAY, YOUR WORKSPACE</div><h1>{active === 'Overview' ? 'Good to see you.' : pageTitle}<span className="title-period">.</span></h1><p className="page-subtitle">Your talent and opportunity intelligence, all in one place.</p></div>
            <button className="primary-button" onClick={() => setActive('Opportunities')}><Plus size={17}/> Explore opportunities</button>
          </div>

          {active !== 'Overview' && <div className="notice-banner"><Sparkles size={17}/><span><strong>{active}</strong> workspace view is being prepared. Explore the overview and opportunity directory in this MVP foundation.</span></div>}

          <section className="metric-grid">
            <Metric label="Opportunities tracked" value={String(liveOpportunities.length).padStart(2, "0")} change="Published listings" icon={<BriefcaseBusiness size={18}/>} />
            <Metric label="Talent profiles" value="00" change="No candidates added" icon={<Users size={18}/>} />
            <Metric label="Potential matches" value="02" change="Illustrative scores" icon={<Sparkles size={18}/>} />
            <Metric label="Verified outcomes" value="00" change="No confirmed outcomes" icon={<ShieldCheck size={18}/>} />
          </section>

          <section className="content-grid">
            <div className="panel opportunities-panel">
              <div className="panel-heading"><div><div className="section-kicker">DISCOVER</div><h2>Opportunity explorer</h2><p>Find roles that align with real, documented skills.</p></div><button className="text-button" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show less' : 'View all'} <ArrowRight size={15}/></button></div>
              <div className="filters-row">
                <div className="search-field"><Search size={16}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search roles, skills or companies..." /></div>
                <label className="select-filter"><Filter size={15}/><select value={category} onChange={(e) => setCategory(e.target.value)}><option>All categories</option><option>job</option><option>internship</option><option>freelance</option><option>contract</option><option>scholarship</option></select></label>
              </div>
              <div className="opportunity-list">
                {opportunitiesLoading && <div className="empty-state">Loading published opportunities…</div>}{opportunitiesError && <div className="opportunity-error">Could not load opportunities: {opportunitiesError}</div>}{!opportunitiesLoading && !opportunitiesError && (showAll ? filtered : filtered.slice(0, 3)).map((item) => <OpportunityCard key={item.id} item={item} userId={user.id}/>)}
                {!opportunitiesLoading && !opportunitiesError && filtered.length === 0 && <div className="empty-state">No published opportunities yet. New listings will appear here when an organization publishes them.</div>}
              </div>
              <div className="dataset-note"><ShieldCheck size={14}/> Listings are loaded from VEYRA. Always verify eligibility and application terms with the provider.</div>
            </div>

            <div className="right-column">
              <div className="panel match-panel">
                <div className="panel-heading compact"><div><div className="section-kicker">INTELLIGENCE</div><h2>Matching overview</h2></div><button className="icon-button small-icon" aria-label="More matching options"><MoreHorizontal size={19}/></button></div>
                <div className="match-visual"><div className="match-ring"><div><strong>78%</strong><span>sample match</span></div></div></div>
                <h3>Skills alignment snapshot</h3><p className="match-description">A sample profile overlaps with several listed skills. This is not a hiring prediction.</p>
                <div className="skill-line"><div><span>Python</span><strong>Strong overlap</strong></div><i className="skill-track"><b style={{width:'88%'}}/></i></div>
                <div className="skill-line"><div><span>AI evaluation</span><strong>Needs evidence</strong></div><i className="skill-track"><b className="track-muted" style={{width:'46%'}}/></i></div>
                <div className="skill-line"><div><span>Professional experience</span><strong>Not assessed</strong></div><i className="skill-track"><b className="track-muted" style={{width:'28%'}}/></i></div>
                <button className="outline-button full-button" onClick={() => setActive('AI matching')}>Explore matching <ArrowRight size={15}/></button>
              </div>

              <div className="insight-card"><div className="insight-icon"><Zap size={18}/></div><div><strong>Build a stronger talent signal</strong><p>Add verified skills and portfolio evidence to make future matches more informative.</p><button onClick={() => setActive('Talent pool')}>Explore talent profiles <ArrowUpRight size={14}/></button></div></div>
            </div>
          </section>

          <section className="bottom-grid">
            <div className="panel activity-panel"><div className="panel-heading compact"><div><div className="section-kicker">WORKSPACE</div><h2>Recent activity</h2></div><button className="icon-button small-icon" aria-label="Activity options"><MoreHorizontal size={19}/></button></div><div className="activity-empty"><div className="activity-empty-icon"><Activity size={19}/></div><div><strong>Your activity will appear here</strong><p>As you add talent and track opportunities, this feed will keep you updated.</p></div></div></div>
            <div className="panel readiness-panel"><div className="panel-heading compact"><div><div className="section-kicker">GET STARTED</div><h2>Workspace readiness</h2></div><span className="readiness-count">1 / 4</span></div><div className="readiness-progress"><span/></div><div className="readiness-item done"><CheckCircle2 size={17}/><span>Create your workspace</span><strong>Done</strong></div><div className="readiness-item"><span className="readiness-circle"/> <span>Connect your data source</span><small>Next</small></div><div className="readiness-item"><span className="readiness-circle"/> <span>Add your first talent profile</span></div><div className="readiness-item"><span className="readiness-circle"/> <span>Review your first match</span></div></div>
          </section>
          <footer className="footer"><span>© 2026 VEYRA</span><span>Built for better talent connections.</span><span><span className="footer-dot"/> Demo environment</span></footer>
          </>}
        </div>
      </main>
    </div>
  )
}



function HelpCenterScreen({onNavigate}:{onNavigate:(page:string)=>void}) {
  const [query,setQuery]=useState('')
  const topics=[
    {title:'Set up your profile',group:'Getting started',body:'Open My profile to add your headline, location, bio, skills and portfolio links. Keep your information accurate and include evidence of skills where possible.'},
    {title:'Find opportunities',group:'For candidates',body:'Open Opportunities to browse published roles, internships, freelance projects, contracts and scholarships. Use search and category filters to narrow the list. Review eligibility, deadlines and provider instructions before applying.'},
    {title:'Apply and track progress',group:'For candidates',body:'Use Apply on a listing to submit your application. You can add a cover letter and, where requested, a PDF résumé. Open Applications to review submissions, see employer updates and withdraw an application when that option is available.'},
    {title:'Discover talent',group:'For organizations',body:'Use Talent pool to explore candidate profiles and skills. Review the information candidates have made visible before requesting an introduction.'},
    {title:'Publish an opportunity',group:'For organizations',body:'Create or manage your organization from Organizations, then add an opportunity with clear requirements, eligibility, location, deadline and application details. Publish it when the listing is ready.'},
    {title:'Review applicants',group:'For organizations',body:'Open Applicants to review submissions for opportunities you own. You can inspect cover letters and available résumé files, then update the review stage. Candidates receive notifications when their application status changes.'},
    {title:'Introductions and messages',group:'Connections',body:'Send an introduction request with a short, relevant message. Contact details are not automatically shared just because a request is accepted. Use the introduction conversation to communicate within VEYRA.'},
    {title:'Notifications and account settings',group:'Account',body:'Use the bell in the top bar to view updates. Settings lets you update your profile preferences, change your password and request an email change.'},
  ]
  const visible=topics.filter(topic=>(topic.title+' '+topic.group+' '+topic.body).toLowerCase().includes(query.toLowerCase()))
  return <div className="help-center-screen">
    <div className="welcome-row"><div><div className="eyebrow">TALENTBRIDGE SUPPORT</div><h1>Help center<span className="title-period">.</span></h1><p className="page-subtitle">A practical guide to finding opportunities, connecting with talent and managing your workspace.</p></div><button className="outline-button" onClick={()=>onNavigate('Overview')}>Back to overview</button></div>
    <section className="panel help-center-intro"><div className="section-kicker">START HERE</div><h2>Make the most of VEYRA</h2><p>VEYRA helps candidates present their skills and manage applications, while organizations can publish opportunities and review interested candidates.</p><div className="search-field"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search the help guide…"/></div></section>
    <div className="help-topic-grid">{visible.map(topic=><article className="panel help-topic" key={topic.title}><span className="section-kicker">{topic.group}</span><h3>{topic.title}</h3><p>{topic.body}</p></article>)}</div>
    {visible.length===0&&<div className="empty-state">No guide topics match that search. Try another keyword.</div>}
    <section className="panel help-center-footer"><div><h3>Ready to continue?</h3><p>Go straight to a workspace area.</p></div><div className="help-shortcuts"><button className="outline-button" onClick={()=>onNavigate('Opportunities')}>Browse opportunities <ArrowRight size={14}/></button><button className="outline-button" onClick={()=>onNavigate('Applications')}>My applications <ArrowRight size={14}/></button><button className="outline-button" onClick={()=>onNavigate('Organizations')}>Organizations <ArrowRight size={14}/></button></div></section>
  </div>
}

function OpportunitiesWorkspace({items,loading,error,userId}:{items:Opportunity[];loading:boolean;error:string;userId:string}) {
  const [search,setSearch]=useState('')
  const [type,setType]=useState('All categories')
  const [sort,setSort]=useState('newest')
  const filtered=useMemo(()=>items.filter(item=>{
    const q=search.trim().toLowerCase()
    return (!q||`${item.title} ${item.company} ${item.description} ${item.skills.join(' ')}`.toLowerCase().includes(q))&&(type==='All categories'||item.category.toLowerCase()===type.toLowerCase())
  }),[items,search,type])
  return <div className="page-content opportunities-workspace">
    <div className="welcome-row"><div><div className="eyebrow">DISCOVER & EXPLORE</div><h1>Opportunities<span className="title-period">.</span></h1><p className="page-subtitle">Browse published roles, projects and programmes from organizations on VEYRA.</p></div><div className="opportunity-count">{loading?'—':filtered.length} <span>available</span></div></div>
    <section className="panel opportunities-directory">
      <div className="directory-toolbar"><div className="search-field"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search opportunities, skills or organizations…"/></div><label className="select-filter"><Filter size={15}/><select value={type} onChange={e=>setType(e.target.value)}><option>All categories</option><option>job</option><option>internship</option><option>freelance</option><option>contract</option><option>scholarship</option></select></label><label className="directory-sort"><span>Sort</span><select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Recently added</option><option value="title">Title A–Z</option></select></label></div>
      {loading?<div className="empty-state">Loading published opportunities…</div>:error?<div className="opportunity-error">Could not load opportunities: {error}</div>:filtered.length===0?<div className="empty-state">No published opportunities match your search. Try another keyword or category.</div>:<div className="opportunity-list">{(sort==='title'?[...filtered].sort((a,b)=>a.title.localeCompare(b.title)):filtered).map(item=><OpportunityCard key={item.id} item={item} userId={userId}/>)}</div>}
      <div className="dataset-note"><ShieldCheck size={14}/> Only published listings are shown. Check each provider's eligibility and application terms before applying.</div>
    </section>
  </div>
}

function Metric({ label, value, change, icon }: { label: string; value: string; change: string; icon: ReactNode }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon">{icon}</div></div><div className="metric-bottom"><strong>{value}</strong><span>{change}</span></div><div className="metric-decoration"><ArrowDownRight size={37}/></div></div>
}

function OpportunityCard({ item, userId }: { item: Opportunity; userId: string }) {
  return <article className="opportunity-card">
    <div className={`company-avatar ${item.tone}`}>{item.initials}</div>
    <div className="opportunity-main"><div className="opportunity-title-row"><h3>{item.title}</h3></div><div className="company-line">{item.company}<span>·</span>{item.category}<span>·</span>{item.location}</div><p className="opportunity-description">{item.description}</p><p className="opportunity-eligibility">{item.eligibility}</p><div className="skill-tags">{item.skills.map(skill => <span key={skill}>{skill}</span>)}</div><div className="opportunity-meta"><span className="opportunity-status"><span/> {item.status}</span><span className="reward-label">{item.reward} <small>{item.rewardType}</small></span></div></div>
    <div className="opportunity-card-actions"><ApplyToOpportunity opportunityId={item.id} userId={userId} title={item.title}/>{item.applicationUrl && <a className="card-arrow" aria-label={`Open external application for ${item.title}`} href={item.applicationUrl} target="_blank" rel="noreferrer">External application <ArrowUpRight size={15}/></a>}</div>
  </article>
}

export default App
