import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react'
import { supabase } from '../lib/supabase'

type AuthScreenProps = { recoveryMode?: boolean; onPasswordUpdated?: () => void; onBackToLanding?: () => void }

export default function AuthScreen({ recoveryMode = false, onPasswordUpdated, onBackToLanding }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('signup')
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
      if (recoveryMode) {
        const { error: updateError } = await supabase.auth.updateUser({ password })
        if (updateError) throw updateError
        await supabase.auth.signOut()
        setMessage('Your password has been updated. You can now sign in with your new password.')
        onPasswordUpdated?.()
        setMode('login')
        setPassword('')
      } else if (mode === 'reset') {
        const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL}?reset-password=1`
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
        if (resetError) throw resetError
        setMessage('If an account exists for that email, a password reset link has been sent. Check your inbox.')
      } else if (mode === 'signup') {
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

  const title = recoveryMode ? 'Choose a new password.' : mode === 'reset' ? 'Reset your password.' : mode === 'signup' ? 'Create your account.' : 'Welcome back.'
  const description = recoveryMode ? 'Set a new password for your VEYRA account.' : mode === 'reset' ? 'Enter your account email and we will send you a secure reset link.' : mode === 'signup' ? 'Build your talent profile and discover relevant opportunities.' : 'Sign in to continue to your VEYRA workspace.'

  return (
    <main className="auth-shell">
      <section className="auth-card">{onBackToLanding && <button type="button" className="auth-back-home" onClick={onBackToLanding}>← Back to VEYRA</button>}
        <div className="auth-brand"><span className="auth-brand-mark"><svg viewBox="0 0 64 40" aria-hidden="true" focusable="false"><path d="M5 7 C8 3 13 3 17 7 L34 24 C36 26 38 26 40 24 L52 11 C55 8 59 9 61 12 C63 15 62 18 59 21 L45 35 C39 41 31 41 25 35 L5 15 C2 12 2 9 5 7 Z" fill="currentColor"/></svg></span><span><strong>VEYRA</strong><small>WHERE OPPORTUNITY MOVES</small></span></div>
        <div className="auth-intro"><span className="auth-kicker">YOUR NEXT CONNECTION STARTS HERE</span><h1>{title}</h1><p>{description}</p></div>
        {!recoveryMode && <div className="auth-tabs"><button type="button" className={mode === 'signup' ? 'selected' : ''} onClick={() => { setMode('signup'); setError(''); setMessage('') }}>Create account</button><button type="button" className={mode === 'login' ? 'selected' : ''} onClick={() => { setMode('login'); setError(''); setMessage('') }}>Sign in</button></div>}
        <form className="auth-form" onSubmit={handleSubmit}>
          {!recoveryMode && mode === 'signup' && <label>Full name<input autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your name" required maxLength={100}/></label>}
          <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required disabled={recoveryMode}/></label>
          {(recoveryMode || mode === 'signup' || mode === 'login') && <label>{recoveryMode ? 'New password' : 'Password'}<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={recoveryMode || mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span></label>}
          {error && <div className="auth-message error" role="alert">{error}</div>}
          {message && <div className="auth-message success" role="status">{message}</div>}
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? <><LoaderCircle className="auth-spinner" size={16}/> Please wait…</> : <>{recoveryMode ? 'Update password' : mode === 'reset' ? 'Send reset link' : mode === 'signup' ? 'Create account' : 'Sign in'} <ArrowRight size={16}/></>}</button>
        </form>
        {!recoveryMode && mode === 'login' && <button type="button" className="auth-link-button" onClick={() => { setMode('reset'); setError(''); setMessage('') }}>Forgot password?</button>}
        {!recoveryMode && mode === 'reset' && <button type="button" className="auth-link-button" onClick={() => { setMode('login'); setError(''); setMessage('') }}>Back to sign in</button>}
        <p className="auth-footnote">Your profile starts private. You control what information becomes discoverable.</p>
      </section>
      <aside className="auth-side"><div className="auth-side-copy"><span>BETTER SIGNAL. BETTER CONNECTIONS.</span><h2>Make your skills<br/>easier to discover.</h2><p>Bring your experience, skills and opportunities into one considered workspace.</p></div><div className="auth-side-bottom">VEYRA <span>© 2026</span></div></aside>
    </main>
  )
}
