import { useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function ResumeDownload({ path }: { path: string | null }) {
  const [url, setUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  async function prepareLink() {
    if (!supabase || !path) return
    setLoading(true); setError('')
    const { data, error: linkError } = await supabase.storage.from('application-resumes').createSignedUrl(path, 60)
    if (linkError) setError('Could not create a secure résumé link.')
    else setUrl(data.signedUrl)
    setLoading(false)
  }
  if (!path) return null
  return <div className="resume-download">
    {url
      ? <a href={url} target="_blank" rel="noreferrer"><Download size={13}/> Open résumé</a>
      : <button type="button" onClick={() => void prepareLink()} disabled={loading}><FileText size={13}/>{loading ? 'Preparing…' : 'View résumé'}</button>}
    {error && <small>{error}</small>}
  </div>
}
