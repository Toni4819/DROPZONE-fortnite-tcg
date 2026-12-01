import { useState, type FormEvent, type ReactNode } from 'react';
import { authClient } from '../data/auth-client';

export default function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = mode === 'register'
        ? await authClient.signUp.email({ name: name.trim(), email: email.trim().toLowerCase(), password })
        : await authClient.signIn.email({ email: email.trim().toLowerCase(), password, rememberMe: true });
      if (result.error) {
        setError(result.error.message || 'Connexion impossible. Vérifie tes identifiants.');
        return;
      }
      window.location.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Une erreur est survenue. Réessaie.');
    } finally {
      setBusy(false);
    }
  }

  if (isPending) {
    return <div className="auth-screen"><div className="auth-loading"><span className="brand-mark"><span>D</span><i /></span><strong>VÉRIFICATION DU COMPTE…</strong></div></div>;
  }

  if (session?.user) return <>{children}</>;

  return <main className="auth-screen">
    <div className="auth-card">
      <div className="auth-brand"><div className="brand-mark"><span>D</span><i /></div><div className="brand-name">DROPZONE<small>FORTNITE TCG</small></div></div>
      <span className="eyebrow">TON COMPTE COLLECTIONNEUR</span>
      <h1>{mode === 'register' ? 'Rejoins la zone.' : 'Prêt à reprendre ?'}</h1>
      <p className="auth-description">{mode === 'register' ? 'Crée ton compte pour sauvegarder tes cartes, tes coins et ton historique sur tous tes appareils.' : 'Connecte-toi pour retrouver ta collection et ton portefeuille.'}</p>
      <form className="auth-form" onSubmit={submit}>
        {mode === 'register' && <label>Pseudo<input autoComplete="nickname" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ton pseudo" maxLength={24} required /></label>}
        <label>Adresse e-mail<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="toi@exemple.fr" required /></label>
        <label>Mot de passe<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="8 caractères minimum" minLength={8} maxLength={128} required /></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? 'UN INSTANT…' : mode === 'register' ? 'Créer mon compte →' : 'Se connecter →'}</button>
      </form>
      <div className="auth-switch">{mode === 'register' ? 'Déjà un compte ?' : 'Pas encore de compte ?'} <button type="button" onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); }}> {mode === 'register' ? 'Se connecter' : 'Créer un compte'}</button></div>
      <p className="auth-footnote">La connexion utilise ton adresse e-mail et un mot de passe. Aucun compte Epic Games n’est nécessaire.</p>
    </div>
  </main>;
}
