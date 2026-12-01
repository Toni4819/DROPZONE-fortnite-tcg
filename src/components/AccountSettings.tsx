import { useState, type FormEvent } from 'react';
import type { PlayerState } from '../types';
import { authClient, authErrorMessage } from '../data/auth-client';
import { REFERRAL, USERNAME_PATTERN } from '../data/economy';
import { apiFetch, errorMessage } from '../data/server';
import { useI18n } from '../i18n';

interface Props {
  player: PlayerState;
  email: string;
  onPlayer: (next: PlayerState) => void;
  onProfileSaved: (username: string, avatar: string) => void;
  notify: (message: string) => void;
}

export default function AccountSettings({ player, email, onPlayer, onProfileSaved, notify }: Props) {
  const { t } = useI18n();
  const [username, setUsername] = useState(player.profile.username);
  const [avatar, setAvatar] = useState(player.profile.avatar);
  const [newEmail, setNewEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState('');
  const shareLink = `${window.location.origin}/?ref=${player.profile.referralCode}`;
  const confirmWord = t('account.deleteWord');

  async function run(id: string, action: () => Promise<void>) {
    if (busy) return;
    setBusy(id);
    try { await action(); } catch (error) { notify(errorMessage(error, t('error.generic'))); } finally { setBusy(''); }
  }

  function saveProfile(event: FormEvent) {
    event.preventDefault();
    const name = username.trim();
    if (!USERNAME_PATTERN.test(name)) { notify(t('auth.err.username')); return; }
    void run('profile', async () => {
      const result = await apiFetch<{ username: string; avatar: string }>('/api/player/profile', { method: 'PATCH', body: { username: name, avatar: avatar.trim() } });
      onProfileSaved(result.username, result.avatar);
      notify(t('account.profileSaved'));
    });
  }

  function changeEmail(event: FormEvent) {
    event.preventDefault();
    const target = newEmail.trim().toLowerCase();
    void run('email', async () => {
      const result = await authClient.changeEmail({ newEmail: target });
      if (result.error) throw new Error(authErrorMessage(t, result.error));
      // Better Auth répond « succès » même si l'adresse est déjà prise (anti-énumération) : on vérifie.
      const session = await authClient.getSession({ query: { disableCookieCache: true } });
      if (session.data?.user.email !== target) throw new Error(t('account.emailUnavailable'));
      setNewEmail('');
      notify(t('account.emailSaved'));
    });
  }

  function changePassword(event: FormEvent) {
    event.preventDefault();
    void run('password', async () => {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) throw new Error(authErrorMessage(t, result.error));
      setCurrentPassword('');
      setNewPassword('');
      notify(t('account.passwordSaved'));
    });
  }

  function submitReferral(event: FormEvent) {
    event.preventDefault();
    void run('referral', async () => {
      const result = await apiFetch<{ player: PlayerState }>('/api/player/referral', { method: 'POST', body: { code: referralCode.trim() } });
      onPlayer(result.player);
      setReferralCode('');
      notify(t('referral.saved'));
    });
  }

  function deleteAccount(event: FormEvent) {
    event.preventDefault();
    if (deleteConfirm.trim().toUpperCase() !== confirmWord.toUpperCase()) { notify(t('account.deleteTypeWord', { word: confirmWord })); return; }
    void run('delete', async () => {
      const result = await authClient.deleteUser({ password: deletePassword });
      if (result.error) throw new Error(authErrorMessage(t, result.error));
      window.location.replace('/');
    });
  }

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); notify(t('common.copied')); } catch { notify(text); }
  }

  return <>
    <section className="panel settings-panel">
      <span className="eyebrow">{t('account.identityEyebrow')}</span><h3>{t('account.identity')}</h3>
      <form className="settings-form" onSubmit={saveProfile}>
        <label>{t('auth.username')}<input value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={16} pattern="[A-Za-z0-9_]{3,16}" required /><small>{t('auth.usernameHint')}</small></label>
        <label>{t('account.avatar')}<input value={avatar} onChange={(event) => setAvatar(event.target.value)} placeholder="https://…" maxLength={500} type="url" /></label>
        <div className="uuid-line"><span>UUID</span><code>{player.profile.id}</code><button type="button" className="text-link" onClick={() => void copy(player.profile.id)}>{t('common.copy')}</button></div>
        <button className="button button-primary button-small" disabled={busy === 'profile'}>{t('common.save')}</button>
      </form>
    </section>

    <section className="panel settings-panel">
      <span className="eyebrow">{t('account.securityEyebrow')}</span><h3>{t('account.security')}</h3>
      <p>{t('account.signedInAs')} <strong>{email}</strong></p>
      <form className="settings-form" onSubmit={changeEmail}>
        <label>{t('account.newEmail')}<input type="email" autoComplete="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} required /></label>
        <button className="button button-ghost button-small" disabled={busy === 'email'}>{t('account.changeEmail')}</button>
      </form>
      <form className="settings-form" onSubmit={changePassword}>
        <label>{t('account.currentPassword')}<input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /></label>
        <label>{t('account.newPassword')}<input type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={8} maxLength={128} required /></label>
        <button className="button button-ghost button-small" disabled={busy === 'password'}>{t('account.changePassword')}</button>
      </form>
      <div className="settings-actions"><button className="button button-ghost" onClick={async () => { await authClient.signOut(); window.location.reload(); }}>{t('account.signOut')}</button></div>
    </section>

    <section className="panel settings-panel">
      <span className="eyebrow">{t('referral.eyebrow')}</span><h3>{t('referral.title')}</h3>
      <p>{t('referral.text', { count: REFERRAL.questsRequired, coins: REFERRAL.coins, crowns: REFERRAL.crowns })}</p>
      <div className="referral-code"><code>{player.profile.referralCode}</code><button type="button" className="button button-ghost button-small" onClick={() => void copy(player.profile.referralCode)}>{t('common.copy')}</button><button type="button" className="button button-ghost button-small" onClick={() => void copy(shareLink)}>{t('referral.copyLink')}</button></div>
      <div className="storage-note">{t('referral.stats', { rewarded: player.referral.sponsoredRewarded, pending: player.referral.sponsoredPending, max: REFERRAL.maxRewardedPerReferrer })}</div>
      {player.referral.referrerName
        ? <div className="storage-note">{player.referral.rewarded ? t('referral.doneWith', { name: player.referral.referrerName }) : t('referral.pendingWith', { name: player.referral.referrerName })}</div>
        : player.referral.canEnter && <form className="settings-form inline" onSubmit={submitReferral}>
          <label>{t('referral.enter')}<input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} placeholder="ABCD2345" maxLength={8} minLength={8} required /></label>
          <button className="button button-primary button-small" disabled={busy === 'referral'}>{t('common.validate')}</button>
        </form>}
    </section>

    <section className="panel settings-panel danger-panel">
      <span className="eyebrow">{t('account.deleteEyebrow')}</span><h3>{t('account.deleteTitle')}</h3>
      <p>{t('account.deleteText')}</p>
      <form className="settings-form" onSubmit={deleteAccount}>
        <label>{t('account.currentPassword')}<input type="password" autoComplete="current-password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} required /></label>
        <label>{t('account.deleteTypeWord', { word: confirmWord })}<input value={deleteConfirm} onChange={(event) => setDeleteConfirm(event.target.value)} required /></label>
        <button className="button button-danger" disabled={busy === 'delete'}>{t('account.deleteButton')}</button>
      </form>
    </section>
  </>;
}
