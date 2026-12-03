import {
  ArrowLeft, ArrowRight, ArrowUpRight, Backpack, Bean, Bell, Blocks, Car, Check, CircleSlash, Contrast, Crown, Dices,
  Disc3, Download, Eye, Flag, Flame, Footprints, Gamepad2, Gem, Gift, Guitar, Hammer, Heart, HeartOff, House, Image as ImageIcon,
  LayoutGrid, Layers, List, ListChecks, Lock, LogOut, MapPin, Menu, Music, Newspaper, Package, Palette, PawPrint,
  PersonStanding, Pickaxe, Play, Swords, Shield, Bot, Skull, HeartPulse, Recycle, RefreshCw, Search, Send, Settings, Shirt, ShoppingBag, Smile, Sparkle,
  Sparkles, SprayCan, Square, Star, StarOff, Target, Timer, Trophy, User, UserCheck, UserPlus, Users, Wind, X, Zap,
  type LucideIcon,
} from 'lucide-react';
import type { IconName } from '../types';

// Icônes SVG Lucide (licence ISC, https://lucide.dev) : jamais d'emoji dans l'interface.
const ICONS: Record<IconName, LucideIcon> = {
  home: House, booster: Package, quests: ListChecks, collection: Layers, wishlist: Heart, catalogue: LayoutGrid,
  community: Users, leaderboard: Trophy, shop: ShoppingBag, new: Sparkles, news: Newspaper, map: MapPin, modes: Gamepad2,
  profile: User, settings: Settings, menu: Menu, close: X, bell: Bell, logout: LogOut, search: Search, grid: LayoutGrid,
  list: List, coins: Gem, crowns: Crown, flame: Flame, arrowRight: ArrowRight, arrowLeft: ArrowLeft, external: ArrowUpRight,
  refresh: RefreshCw, download: Download, heart: Heart, heartOff: HeartOff, star: Star, starOff: StarOff, lock: Lock,
  check: Check, eye: Eye, gift: Gift, recycle: Recycle, hammer: Hammer, play: Play, stop: Square, userPlus: UserPlus,
  userCheck: UserCheck, sparkle: Sparkle, sparkles: Sparkles, target: Target, unavailable: CircleSlash, theme: Contrast,
  dice: Dices, timer: Timer,
  outfit: Shirt, backpack: Backpack, pickaxe: Pickaxe, glider: Send, emote: PersonStanding, emoji: Smile, spray: SprayCan,
  banner: Flag, wrap: Palette, loadingscreen: ImageIcon, contrail: Wind, music: Music, jamtrack: Disc3, instrument: Guitar,
  vehicle: Car, legokit: Blocks, shoe: Footprints, sidekick: PawPrint, aura: Zap, bean: Bean,
  swords: Swords, shield: Shield, bot: Bot, skull: Skull, heartPulse: HeartPulse,
};

interface Props {
  name: IconName;
  size?: number;
  className?: string;
  /** Texte alternatif : sans lui, l'icône est décorative (aria-hidden). */
  label?: string;
  fill?: boolean;
}

export default function Icon({ name, size = 18, className, label, fill }: Props) {
  const Component = ICONS[name];
  return <Component size={size} strokeWidth={2} className={`icon ${className ?? ''}`} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} fill={fill ? 'currentColor' : 'none'} />;
}
