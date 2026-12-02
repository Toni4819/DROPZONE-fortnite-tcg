import { useState, type FormEvent, type ReactNode } from 'react';
import { authClient, authErrorMessage } from '../data/auth-client';
import { apiFetch } from '../data/server';
import { updateSettings, useSettings } from '../data/settings';
import { USERNAME_PATTERN } from '../data/economy';
import { useI18n } from '../i18n';
import Icon from './Icon';

export default function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const { t } = useI18n();
  const settings = useSettings();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referral, setReferral] = useState(() => new URLSearchParams(window.location.search).get('ref')?.toUpperCase().slice(0, 8) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (mode === 'register' && !USERNAME_PATTERN.test(name.trim())) { setError(t('auth.err.username')); return; }
    setBusy(true);
    setError('');
    try {
      const result = mode === 'register'
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim().toLowerCase(), password })
        : await authClient.signIn.email({ email: email.trim().toLowerCase(), password, rememberMe: true });
      if (result.error) {
        setError(authErrorMessage(t, result.error));
        return;
      }
      if (mode === 'register' && referral.trim()) {
        // Le code est facultatif : un code invalide n'empêche pas l'inscription.
        try { await apiFetch('/api/player/referral', { method: 'POST', body: { code: referral.trim() } }); } catch { /* Le joueur pourra le saisir dans les paramètres. */ }
      }
      window.location.replace(window.location.pathname);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('error.generic'));
    } finally {
      setBusy(false);
    }
  }

  if (isPending) {
    return <div className="auth-screen"><div className="auth-loading"><span className="brand-mark"><span>D</span><i /></span><strong>{t('auth.checking')}</strong></div></div>;
  }

  if (session?.user) return <>{children}</>;

  return <main className="auth-screen">
    <div className="auth-card">
      <div className="auth-top">
        <div className="auth-brand"><div className="brand-mark"><span>D</span><i /></div><div className="brand-name">DROPZONE<small>FORTNITE TCG</small></div></div>
        <div className="auth-prefs">
          <button type="button" onClick={() => updateSettings({ language: settings.language === 'fr' ? 'en' : 'fr' })} aria-label={t('settings.language')}>{settings.language === 'fr' ? 'EN' : 'FR'}</button>
          <button type="button" onClick={() => updateSettings({ theme: document.documentElement.dataset.theme === 'light' ? 'dark' : 'light' })} aria-label={t('settings.theme')}><Icon name="theme" size={14} /></button>
        </div>
      </div>
      <span className="eyebrow">{t('auth.eyebrow')}</span>
      <h1>{mode === 'register' ? t('auth.registerTitle') : t('auth.loginTitle')}</h1>
      <p className="auth-description">{mode === 'register' ? t('auth.registerText') : t('auth.loginText')}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label>{t('auth.username')}<input autoComplete="username" value={name} onChange={(event) => setName(event.target.value)} placeholder={t('auth.usernamePlaceholder')} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" required /><small>{t('auth.usernameHint')}</small></label>}
        <label>{t('auth.email')}<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder={t('auth.emailPlaceholder')} required /></label>
        <label>{t('auth.password')}<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t('auth.passwordPlaceholder')} minLength={8} maxLength={128} required /></label>
        {mode === 'register' && <label>{t('auth.referral')}<input value={referral} onChange={(event) => setReferral(event.target.value.toUpperCase())} placeholder="ABCD2345" maxLength={8} /><small>{t('auth.referralHint')}</small></label>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? t('common.wait') : mode === 'register' ? t('auth.registerSubmit') : t('auth.loginSubmit')}</button>
      </form>
      <div className="auth-switch">{mode === 'register' ? t('auth.haveAccount') : t('auth.noAccount')} <button type="button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); }}>{mode === 'register' ? t('auth.toLogin') : t('auth.toRegister')}</button></div>
      <p className="auth-footnote">{t('auth.footnote')}</p>
    </div>
  </main>;
}
