import { FormEvent, useState } from 'react';
import { ArrowRight, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { supabase } from '../lib/supabase';

export function Auth({ onDemo }: { onDemo: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMessage('');
    if (!supabase) { onDemo(); return; }
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } });
    setBusy(false);
    if (result.error) setMessage(result.error.message);
    else setMessage(mode === 'signup' ? 'Account created. Check your email if confirmation is enabled.' : 'Signed in.');
  }

  return <div className="auth-page">
    <div className="auth-glow" />
    <div className="auth-card">
      <div className="auth-brand"><div className="brand-mark large">N</div><div><strong>NIETZSCHE OS</strong><span>COMMAND PLATFORM</span></div></div>
      <div className="auth-heading"><span className="eyebrow">SECURE ACCESS</span><h1>{mode === 'signin' ? 'Enter the command center.' : 'Create your workspace.'}</h1><p>{mode === 'signin' ? 'Sign in to access your Nietzsche OS workspace.' : 'Create an account to persist projects, tasks, files and automations.'}</p></div>
      <form onSubmit={submit} className="auth-form">
        {mode === 'signup' && <label><span>Name</span><div className="field"><UserRound size={16}/><input value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Your name" required/></div></label>}
        <label><span>Email</span><div className="field"><Mail size={16}/><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/></div></label>
        <label><span>Password</span><div className="field"><LockKeyhole size={16}/><input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} required/></div></label>
        <button className="primary-btn auth-submit" disabled={busy}>{busy ? 'Connecting…' : mode === 'signin' ? 'Sign in' : 'Create account'} <ArrowRight size={16}/></button>
      </form>
      {message && <div className="auth-message">{message}</div>}
      <div className="auth-switch">{mode === 'signin' ? 'Need an account?' : 'Already have an account?'} <button onClick={()=>{setMode(mode==='signin'?'signup':'signin');setMessage('')}}>{mode === 'signin' ? 'Create one' : 'Sign in'}</button></div>
      <button className="demo-link" onClick={onDemo}>Continue in local demo mode</button>
    </div>
  </div>;
}
