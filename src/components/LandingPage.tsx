import { ArrowRight, ArrowUpRight, Check, Menu } from 'lucide-react'

type Props = { onGetStarted: () => void; onSignIn: () => void }

export default function LandingPage({ onGetStarted, onSignIn }: Props) {
  return (
    <main className="veyra-landing">
      <header className="veyra-nav">
        <a className="veyra-wordmark" href="#top" aria-label="VEYRA home"><span className="veyra-symbol"><svg viewBox="0 0 64 40" aria-hidden="true"><path d="M5 7 C8 3 13 3 17 7 L34 24 C36 26 38 26 40 24 L52 11 C55 8 59 9 61 12 C63 15 62 18 59 21 L45 35 C39 41 31 41 25 35 L5 15 C2 12 2 9 5 7 Z" fill="currentColor"/></svg></span>VEYRA</a>
        <nav><a href="#opportunities">Opportunities</a><a href="#how-it-works">How it works</a><a href="#organisations">For organisations</a></nav>
        <div className="veyra-nav-actions"><button className="veyra-signin" onClick={onSignIn}>Sign in</button><button className="veyra-nav-cta" onClick={onGetStarted}>Get started <ArrowUpRight size={15}/></button></div>
      </header>
      <section className="veyra-hero" id="top">
        <div className="veyra-hero-copy">
          <div className="veyra-eyebrow"><span/> A PROFESSIONAL OPPORTUNITY NETWORK</div>
          <h1>Good work starts<br/>with <em>the right</em><br/>connection.</h1>
          <p>Discover meaningful opportunities, make your skills visible and connect with organisations building what comes next.</p>
          <div className="veyra-hero-actions"><button onClick={onGetStarted}>Create your profile <ArrowRight size={16}/></button><button className="veyra-secondary-action" onClick={onSignIn}>Sign in to your account</button></div>
          <div className="veyra-proof"><span><Check size={14}/> Candidate profiles</span><span><Check size={14}/> Verified organisations</span><span><Check size={14}/> Opportunity discovery</span></div>
        </div>
        <div className="veyra-hero-art" aria-label="Abstract sculptural boomerang emblem">
          <div className="veyra-art-glow"/><div className="veyra-art-object"><svg viewBox="0 0 460 340" role="img" aria-label="VEYRA sculptural emblem"><defs><linearGradient id="veyra-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff"/><stop offset=".38" stopColor="#d8d6cf"/><stop offset=".72" stopColor="#a6a49d"/><stop offset="1" stopColor="#f1efe8"/></linearGradient><filter id="veyra-shadow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="14"/></filter></defs><path d="M62 61 L148 61 L256 183 Q269 198 284 181 L363 91 Q382 69 402 88 Q421 107 402 128 L310 234 Q267 285 222 235 Z" fill="#000" opacity=".32" filter="url(#veyra-shadow)" transform="translate(0 22)"/><path d="M62 61 L148 61 L256 183 Q269 198 284 181 L363 91 Q382 69 402 88 Q421 107 402 128 L310 234 Q267 285 222 235 Z" fill="url(#veyra-metal)"/><path d="M148 61 L256 183 Q269 198 284 181 L310 153 Q296 220 252 227 Q230 228 211 207 L62 61 Z" fill="#aaa89f" opacity=".55"/></svg></div>
          <span className="veyra-art-caption">VEYRA / FORM STUDY 001</span>
        </div>
        <div className="veyra-hero-index">01 <span/> 03</div>
      </section>
      <section className="veyra-statement" id="opportunities"><span>THE NEXT STEP IS OUT THERE.</span><h2>Find work that fits your skills.<br/><em>And people who recognise them.</em></h2><p>One considered space for talent to be discovered and organisations to find the people they need.</p></section>
      <section className="veyra-feature-grid" id="how-it-works"><article><span>01 / FOR TALENT</span><h3>Make your work<br/>easy to discover.</h3><p>Build a professional profile, show your skills and explore opportunities aligned with your experience.</p><button onClick={onGetStarted}>Build your profile <ArrowRight size={15}/></button></article><article id="organisations"><span>02 / FOR ORGANISATIONS</span><h3>Meet people who<br/>move work forward.</h3><p>Present your organisation, publish opportunities and manage applications in one workspace.</p><button onClick={onGetStarted}>Create an organisation <ArrowRight size={15}/></button></article><article><span>03 / BETTER CONNECTIONS</span><h3>Let the right<br/>connections happen.</h3><p>Explore introductions, communicate with context and keep your opportunity journey organised.</p><button onClick={onGetStarted}>Explore VEYRA <ArrowRight size={15}/></button></article></section>
      <footer className="veyra-footer"><a className="veyra-wordmark" href="#top"><span className="veyra-symbol"><svg viewBox="0 0 64 40"><path d="M5 7 C8 3 13 3 17 7 L34 24 C36 26 38 26 40 24 L52 11 C55 8 59 9 61 12 C63 15 62 18 59 21 L45 35 C39 41 31 41 25 35 L5 15 C2 12 2 9 5 7 Z" fill="currentColor"/></svg></span>VEYRA</a><span>WHERE OPPORTUNITY MOVES.</span><span>© 2026 VEYRA</span></footer>
    </main>
  )
}
