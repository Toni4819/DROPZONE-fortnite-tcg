import type { Cosmetic } from '../types';

export function categoryOf(cosmetic: Cosmetic): string {
  const value = `${cosmetic.type?.value ?? ''} ${cosmetic.type?.displayValue ?? ''} ${cosmetic.type?.backendValue ?? ''}`.toLowerCase();
  if (value.includes('outfit') || value.includes('skin') || value.includes('tenue')) return 'Tenue';
  if (value.includes('pickaxe') || value.includes('outil de collecte')) return 'Pioche';
  if (value.includes('backpack') || value.includes('back bling') || value.includes('accessoire de dos')) return 'Accessoire de dos';
  if (value.includes('glider') || value.includes('planeur')) return 'Planeur';
  if (value.includes('emote') || value.includes('dance') || value.includes('danse')) return 'Emote';
  if (value.includes('wrap') || value.includes('revêtement')) return 'Revêtement';
  if (value.includes('loadingscreen') || value.includes('loading screen')) return 'Écran de chargement';
  if (value.includes('track') || value.includes('jam')) return 'Musique';
  if (value.includes('instrument')) return 'Instrument';
  if (value.includes('car') || value.includes('vehicle')) return 'Véhicule';
  if (value.includes('lego')) return value.includes('kit') ? 'Kit LEGO' : 'LEGO';
  return cosmetic.type?.displayValue || cosmetic.type?.value || 'Cosmétique';
}

export function imageOf(cosmetic: Cosmetic): string {
  const images = cosmetic.images || {};
  return String(images.featured || images.icon || images.large || images.small || images.masterpiece || '');
}
