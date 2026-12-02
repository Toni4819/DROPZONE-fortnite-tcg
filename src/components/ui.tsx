import type { ReactNode } from 'react';
import type { EndpointState, IconName } from '../types';
import Icon from './Icon';
import { useI18n } from '../i18n';

export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

export function StatCard({ label, value, icon, detail, accent }: { label: string; value: string; icon: IconName; detail: string; accent?: boolean }) {
  return <div className={`stat-card ${accent ? 'stat-accent' : ''}`}><div className="stat-top"><span>{label}</span><Icon name={icon} size={16} /></div><strong>{value}</strong><small>{detail}</small></div>;
}

export function SettingToggle({ label, description, checked, onChange }: { label: string; description: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <div className="setting-row"><div><strong>{label}</strong><small>{description}</small></div><button type="button" className={`toggle ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked} aria-label={label}><i /></button></div>;
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void; label: string }) {
  return <div className="segmented" role="radiogroup" aria-label={label}>{options.map((option) => <button key={option.value} type="button" role="radio" aria-checked={value === option.value} className={value === option.value ? 'active' : ''} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>;
}

export function ApiEmpty({ endpoint, states }: { endpoint: string; states: Record<string, EndpointState> }) {
  const { t } = useI18n();
  const state = states[endpoint];
  return <div className="empty-state api-empty"><span><Icon name="unavailable" size={30} /></span><h3>{state?.loading ? t('api.loading') : t('api.unavailable')}</h3><p>{state?.error || t('api.unavailableDetail')}</p></div>;
}

export function Avatar({ name, src, size = 'md' }: { name: string; src?: string; size?: 'sm' | 'md' | 'lg' }) {
  return <span className={`avatar avatar-${size}`}>{src ? <img src={src} alt="" referrerPolicy="no-referrer" /> : (name.trim()[0] || '?').toUpperCase()}</span>;
}

/** Montant d'une monnaie : Éclats (coins) ou Couronnes (crowns). */
export function Currency({ kind, value, signed }: { kind: 'coins' | 'crowns'; value: string | number; signed?: boolean }) {
  const { t, formatNumber } = useI18n();
  const text = typeof value === 'number' ? `${signed && value > 0 ? '+' : ''}${formatNumber(value)}` : value;
  return <span className={`currency currency-${kind}`} title={t(kind === 'coins' ? 'currency.coins' : 'currency.crowns')}><Icon name={kind} size={14} />{text}</span>;
}

export function EmptyNotice({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) {
  return <div className="notice-panel"><span><Icon name={icon} size={22} /></span><div><strong>{title}</strong><p>{text}</p></div>{action}</div>;
}
