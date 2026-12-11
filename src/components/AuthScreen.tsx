import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Command, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function AuthScreen() {
  const [mode, setMode] = useState<'login' | 'signup'>('signup')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!supabase) {
      setError('Supabase is not configured. Check the VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY settings.')
      return
    }
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
          },
        })
        if (signUpError) throw signUpError
        if (data.session) {
          setMessage('Your account is ready. Opening your workspace…')
        } else {
          setMessage('Account created. Check your email for the confirmation link, then return here to sign in.')
          setMode('login')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
        if (signInError) throw signInError
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <div className="auth-brand"><span className="auth-brand-mark"><Command size={20}/></span><span><strong>talentbridge</strong><small>INTELLIGENCE PLATFORM</small></span></div>
        <div className="auth-intro"><span className="auth-kicker">YOUR NEXT CONNECTION STARTS HERE</span><h1>{mode === 'signup' ? 'Create your account.' : 'Welcome back.'}</h1><p>{mode === 'signup' ? 'Build your talent profile and discover relevant opportunities.' : 'Sign in to continue to your TalentBridge workspace.'}</p></div>
        <div className="auth-tabs"><button type="button" className={mode === 'signup' ? 'selected' : ''} onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Create account</button><button type="button" className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setError(''); setMessage('') }}>Sign in</button></div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && <label>Full name<input autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your name" required maxLength={100}/></label>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required/></label>
          <label>Password<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>
          {error && <div className="auth-message error" role="alert">{error}</div>}
          {message && <div className="auth-message success" role="status">{message}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="auth-spinner" size={16}/> Please wait…</> : <>{mode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={16}/></>}</button>
        </form>
        <p className="auth-footnote">Your profile starts private. You control what information becomes discoverable.</p>
      </section>
      <aside className="auth-side"><div className="auth-side-copy"><span>BETTER SIGNAL. BETTER CONNECTIONS.</span><h2>Make your skills<br/>easier to discover.</h2><p>Bring your experience, skills and opportunities into one considered workspace.</p></div><div className="auth-side-bottom">TALENTBRIDGE <span>© 2026</span></div></aside>
    </main>
  )
}
