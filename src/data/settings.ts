import { useSyncExternalStore } from 'react';
import type { Language, Settings, ThemeSetting } from '../types';

// Réglages locaux à l'appareil (non stockés en base) : langue, thème, animations, musique.
const KEY = 'dropzone_settings_v1';
const LEGACY_PLAYER_KEY = 'dropzone_player_v1';
const listeners = new Set<() => void>();

function browserLanguage(): Language {
  try { return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en'; } catch { return 'fr'; }
}

function defaults(): Settings {
  return { sound: true, reduceMotion: false, language: browserLanguage(), theme: 'auto', lobbyMusic: '', musicEnabled: false };
}

function load(): Settings {
  const base = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    // Reprise des réglages de l'ancienne sauvegarde locale du joueur.
    const legacy = raw ? null : localStorage.getItem(LEGACY_PLAYER_KEY);
    const parsed = raw ? JSON.parse(raw) as Partial<Settings> : legacy ? (JSON.parse(legacy) as { settings?: Partial<Settings> }).settings ?? {} : {};
    return {
      sound: parsed.sound !== false,
      reduceMotion: parsed.reduceMotion === true,
      language: parsed.language === 'en' || parsed.language === 'fr' ? parsed.language : base.language,
      theme: (['auto', 'light', 'dark'] as ThemeSetting[]).includes(parsed.theme as ThemeSetting) ? parsed.theme as ThemeSetting : 'auto',
      lobbyMusic: typeof parsed.lobbyMusic === 'string' ? parsed.lobbyMusic.slice(0, 100) : '',
      musicEnabled: parsed.musicEnabled === true,
    };
  } catch { return base; }
}

let current: Settings = load();

const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

/** Applique le thème résolu (auto → clair/sombre selon le système) et la langue sur <html>. */
export function applyDocumentSettings(): void {
  const root = document.documentElement;
  root.dataset.theme = current.theme === 'auto' ? (media?.matches ? 'light' : 'dark') : current.theme;
  root.lang = current.language;
}

media?.addEventListener('change', () => { if (current.theme === 'auto') applyDocumentSettings(); });

export function getSettings(): Settings {
  return current;
}

export function subscribeSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function updateSettings(patch: Partial<Settings>): void {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* Stockage facultatif. */ }
  applyDocumentSettings();
  listeners.forEach((listener) => listener());
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribeSettings, getSettings);
}
