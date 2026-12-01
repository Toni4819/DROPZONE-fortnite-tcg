// Lecteur YouTube intégré (vidéos de présentation des cosmétiques, musiques du salon).
export function youtubeEmbed(videoId: string, options: { autoplay?: boolean; loop?: boolean; api?: boolean } = {}): string {
  const params = new URLSearchParams({ autoplay: options.autoplay === false ? '0' : '1', rel: '0', modestbranding: '1', playsinline: '1' });
  if (options.loop) { params.set('loop', '1'); params.set('playlist', videoId); }
  if (options.api) params.set('enablejsapi', '1');
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}
