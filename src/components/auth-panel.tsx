'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, LockKeyhole, Radar } from 'lucide-react';

type AuthMode = 'login' | 'register';

export function AuthPanel() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const formData = new FormData(event.currentTarget);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: formData.get('email'),
          password: formData.get('password'),
        }),
      });
      const result = (await response.json()) as { message?: string | string[] };
      if (!response.ok) {
        setError(Array.isArray(result.message) ? result.message.join(' ') : result.message ?? 'Sign in failed.');
        return;
      }
      router.replace('/');
      router.refresh();
    } catch {
      setError('Could not reach the Trade Nexus AI API.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-aside">
        <div className="brand-lockup"><span className="brand-mark"><Radar size={19} /></span><span>TRADE <b>NEXUS AI</b></span></div>
        <div className="aside-copy">
          <span className="eyebrow">PREMIUM AI TRADING SAAS</span>
          <h1>Execute with<br />precision.</h1>
          <p>Multi-broker MT5, rule engines, and analytics in one black-and-gold workspace.</p>
        </div>
        <div className="aside-foot"><span className="pulse-dot" /> RULE + AI TRADING ENGINE</div>
      </section>
      <section className="auth-main">
        <div className="auth-box">
          <div className="auth-heading">
            <span className="auth-icon"><LockKeyhole size={17} /></span>
            <span className="eyebrow">ACCOUNT ACCESS</span>
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p>{mode === 'login' ? 'Enter your credentials to open your workspace.' : 'Set up a secure account for your workspace.'}</p>
          </div>
          <div className="auth-tabs" role="tablist" aria-label="Account access mode">
            <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(''); }}>Sign in</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(''); }}>Create account</button>
          </div>
          <form onSubmit={submit} className="auth-form">
            <label htmlFor="email">Email address</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} />
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder={mode === 'login' ? 'Your password' : '12+ characters, mixed case and symbols'} required minLength={mode === 'login' ? 1 : 12} maxLength={72} />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="submit-button" type="submit" disabled={busy}>
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
              {!busy && <ArrowRight size={16} />}
            </button>
          </form>
          <p className="auth-security">Access tokens are stored in a secure, HTTP-only browser cookie.</p>
        </div>
        <span className="auth-version">TRADEAI PRO <span>·</span> PHASE 01</span>
      </section>
    </main>
  );
}