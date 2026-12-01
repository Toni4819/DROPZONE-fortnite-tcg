import { useRef, useState } from 'react';
import type { Cosmetic } from '../types';
import { imageOf } from '../data/cosmetics';
import { youtubeEmbed } from '../data/media';
import { useI18n } from '../i18n';

// Musique du salon : lecteur YouTube visible (exigence YouTube), ancré en bas de l'écran.
// La lecture automatique peut être bloquée par le navigateur tant qu'il n'y a pas eu d'interaction.
export default function MusicPlayer({ track, onStop }: { track: Cosmetic; onStop: () => void }) {
  const { t } = useI18n();
  const frame = useRef<HTMLIFrameElement>(null);
  const [playing, setPlaying] = useState(true);
  const videoId = track.showcaseVideo;
  if (!videoId) return null;

  function command(func: 'playVideo' | 'pauseVideo') {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: [] }), '*');
    setPlaying(func === 'playVideo');
  }

  return <aside className="music-player" aria-label={t('music.title')}>
    <iframe ref={frame} key={videoId} src={youtubeEmbed(videoId, { loop: true, api: true })} title={track.name} allow="autoplay; encrypted-media" />
    <div className="music-meta">
      {imageOf(track) && <img src={imageOf(track)} alt="" />}
      <div><small>{t('music.title')}</small><strong title={track.name}>{track.name}</strong></div>
    </div>
    <div className="music-controls">
      <button type="button" onClick={() => command(playing ? 'pauseVideo' : 'playVideo')} aria-label={playing ? t('music.pause') : t('music.play')}>{playing ? '❚❚' : '▶'}</button>
      <button type="button" onClick={onStop} aria-label={t('music.stop')}>×</button>
    </div>
  </aside>;
}
