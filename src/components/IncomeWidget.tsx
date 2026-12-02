import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Icon from './Icon';
import { Currency } from './ui';
import { INCOME, incomeStatus } from '../data/economy';
import { useI18n } from '../i18n';
import type { IncomeState } from '../types';

interface Props {
  income: IncomeState;
  onClaim: () => Promise<void>;
  /** `panel` : carte de l'accueil ; `pill` : bouton compact de la barre du haut. */
  variant: 'panel' | 'pill';
}

function formatDuration(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

// Ravitaillement : compteur en direct des Éclats accumulés. Le montant affiché est indicatif,
// le serveur recalcule tout lors de la récupération.
export default function IncomeWidget({ income, onClaim, variant }: Props) {
  const { t, formatNumber } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  // Décalage entre l'horloge du serveur et celle du navigateur.
  const skew = useRef(0);

  useEffect(() => { skew.current = Date.parse(income.serverTime) - Date.now(); }, [income.serverTime]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + skew.current), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const status = incomeStatus(Date.parse(income.since), now);
  const canClaim = status.coins > 0 && !busy;
  const fill = status.ticks / INCOME.maxTicks;

  async function claim() {
    if (!canClaim) return;
    setBusy(true);
    try { await onClaim(); } finally { setBusy(false); }
  }

  if (variant === 'pill') {
    return <button className={`income-pill ${status.coins > 0 ? 'ready' : ''} ${status.full ? 'full' : ''}`} onClick={() => void claim()} disabled={!canClaim} title={status.coins > 0 ? t('income.ready') : t('income.next')} style={{ '--tick': status.tickProgress } as CSSProperties}>
      <Icon name="timer" size={14} />
      <b key={status.coins} className="income-pop">+{formatNumber(status.coins)}</b>
      {!status.full && <span className="income-pill-time">{formatDuration(status.msToNextTick)}</span>}
    </button>;
  }

  return <section className={`panel income-panel ${status.full ? 'full' : ''}`}>
    <div className="income-orb" style={{ '--tick': status.tickProgress } as CSSProperties}><Icon name="timer" size={26} /></div>
    <div className="income-content">
      <span className="eyebrow">{t('income.eyebrow')}</span>
      <h3>{t('income.title')}</h3>
      <p>{t('income.text', { coins: INCOME.coinsPerTick, minutes: INCOME.intervalMinutes, max: INCOME.coinsPerTick * INCOME.maxTicks })}</p>
      <div className="income-amount"><span key={status.coins} className="income-pop"><Currency kind="coins" value={status.coins} signed /></span><small>/ {formatNumber(INCOME.coinsPerTick * INCOME.maxTicks)}</small></div>
      <div className="income-bar"><i style={{ width: `${fill * 100}%` }} /></div>
      <div className="income-timers">
        {status.full ? <strong>{t('income.full')}</strong> : <>
          <span>{t('income.next')} <b>{formatDuration(status.msToNextTick)}</b></span>
          <span>{t('income.fullIn', { time: formatDuration(status.msToFull) })}</span>
        </>}
      </div>
      <div className="hero-actions"><button className="button button-primary button-small" disabled={!canClaim} onClick={() => void claim()}>{status.coins > 0 ? t('income.claim', { coins: formatNumber(status.coins) }) : t('income.empty')}</button></div>
    </div>
  </section>;
}
