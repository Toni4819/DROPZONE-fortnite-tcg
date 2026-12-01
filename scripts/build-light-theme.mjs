// Génère src/theme-light.css à partir de src/styles.css.
// Le thème sombre est la référence : chaque déclaration liée à la couleur est recopiée sous
// `:root[data-theme=light]` avec des couleurs converties (fonds sombres → clairs, textes clairs → foncés,
// accents assombris pour rester lisibles). À relancer après toute modification de styles.css :
//   npm run theme:light
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(`${root}src/styles.css`, 'utf8');
const SCOPE = ':root[data-theme=light]';
const COLOR_PROPS = /^(color|background(-color|-image)?|border(-(top|right|bottom|left))?(-color)?|box-shadow|text-shadow|outline(-color)?|fill|stroke|caret-color|accent-color|filter|-webkit-text-fill-color)$/;
const SHADOW_PROPS = /shadow|filter/;
const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)/g;
// Version non globale pour .test() (un regex /g garde lastIndex entre deux appels).
const HAS_COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(/;

function parse(css) {
  const nodes = [];
  let i = 0;
  const skipComment = () => { if (css.startsWith('/*', i)) { const end = css.indexOf('*/', i + 2); i = end < 0 ? css.length : end + 2; return true; } return false; };
  function block(endChar) {
    const out = [];
    while (i < css.length) {
      if (skipComment()) continue;
      if (css[i] === endChar) { i++; return out; }
      if (/\s/.test(css[i])) { i++; continue; }
      let prelude = '';
      while (i < css.length && css[i] !== '{' && css[i] !== '}' && css[i] !== ';') { if (skipComment()) continue; prelude += css[i++]; }
      if (css[i] === ';') { i++; continue; }
      if (css[i] === '}') { i++; return out; }
      i++;
      prelude = prelude.trim();
      if (prelude.startsWith('@media') || prelude.startsWith('@supports')) out.push({ type: 'at', prelude, children: block('}') });
      else if (prelude.startsWith('@')) { let depth = 1; while (i < css.length && depth) { if (css[i] === '{') depth++; else if (css[i] === '}') depth--; i++; } }
      else {
        let body = '', quote = '';
        while (i < css.length) {
          const c = css[i];
          if (quote) { if (c === quote) quote = ''; body += c; i++; continue; }
          if (c === '"' || c === "'") { quote = c; body += c; i++; continue; }
          if (c === '}') { i++; break; }
          body += c; i++;
        }
        out.push({ type: 'rule', selector: prelude, body });
      }
    }
    return out;
  }
  nodes.push(...block(null));
  return nodes;
}

function splitDecls(body) {
  const decls = [];
  let current = '', depth = 0, quote = '';
  for (const c of body) {
    if (quote) { if (c === quote) quote = ''; current += c; continue; }
    if (c === '"' || c === "'") quote = c;
    if (c === '(') depth++;
    if (c === ')') depth--;
    if (c === ';' && depth === 0) { decls.push(current); current = ''; continue; }
    current += c;
  }
  if (current.trim()) decls.push(current);
  return decls.map((decl) => { const index = decl.indexOf(':'); return index < 0 ? null : [decl.slice(0, index).trim(), decl.slice(index + 1).trim()]; }).filter(Boolean);
}

function parseColor(text) {
  if (text.startsWith('#')) {
    let hex = text.slice(1);
    if (hex.length <= 4) hex = [...hex].map((c) => c + c).join('');
    const n = (k) => parseInt(hex.slice(k, k + 2), 16);
    return [n(0), n(2), n(4), hex.length === 8 ? n(6) / 255 : 1];
  }
  const parts = text.slice(text.indexOf('(') + 1, -1).split(/[\s,/]+/).filter(Boolean).map(Number);
  return [parts[0], parts[1], parts[2], parts[3] ?? 1];
}

function toHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function fromHsl(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function convert(text, prop) {
  const [r, g, b, a] = parseColor(text);
  const [h, s, l] = toHsl(r, g, b);
  // Chroma (max - min) : plus fiable que la saturation HSL près du blanc et du noir.
  const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  let nl, ns = s;
  if (SHADOW_PROPS.test(prop) && l < 0.15) {
    // Ombres : toujours sombres, mais plus discrètes sur fond clair.
    return `rgba(15,23,42,${+(a * 0.35).toFixed(3)})`;
  }
  const neutral = chroma < 0.16;
  if (neutral) {
    ns = Math.min(s, 0.22);
    nl = l <= 0.3 ? clamp(0.935 + (l - 0.05) * 0.55, 0.9, 1) : clamp(1 - l, 0.1, 0.62);
    if (l > 0.85) nl = Math.min(nl, 0.13);
  } else if (l < 0.35) {
    nl = clamp(0.88 + l * 0.25, 0.88, 0.97);
  } else if (l > 0.7) {
    nl = clamp(l - 0.3, 0.35, 0.55);
    ns = Math.min(1, s + 0.1);
  } else {
    nl = clamp(l - 0.1, 0.3, 0.6);
  }
  const [nr, ng, nb] = fromHsl(h, ns, nl);
  return a >= 1 ? `rgb(${nr},${ng},${nb})` : `rgba(${nr},${ng},${nb},${+a.toFixed(3)})`;
}

function scopeSelector(selector) {
  return selector.split(',').map((part) => {
    const sel = part.trim();
    if (sel.startsWith(':root')) return SCOPE + sel.slice(5);
    if (sel.startsWith('html')) return `html[data-theme=light]${sel.slice(4)}`;
    return `${SCOPE} ${sel}`;
  }).join(',');
}

function render(nodes) {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'at') {
      const inner = render(node.children);
      if (inner) out += `${node.prelude}{${inner}}\n`;
      continue;
    }
    // Retouches manuelles déjà ciblées sur un thème (dans styles.css) : appliquées telles quelles, jamais converties.
    if (node.selector.includes('[data-theme')) continue;
    const decls = splitDecls(node.body).filter(([prop, value]) => COLOR_PROPS.test(prop) || (prop.startsWith('--') && HAS_COLOR.test(value)));
    if (!decls.length) continue;
    const body = decls.map(([prop, value]) => `${prop}:${value.replace(COLOR_RE, (match) => convert(match, prop))}`).join(';');
    out += `${scopeSelector(node.selector)}{${body}}\n`;
  }
  return out;
}

const header = '/* Fichier GÉNÉRÉ par scripts/build-light-theme.mjs à partir de styles.css : ne pas modifier à la main.\n   Les retouches manuelles du thème clair vont dans la section « Retouches » de styles.css. */\n';
writeFileSync(`${root}src/theme-light.css`, header + `${SCOPE}{color-scheme:light}\n` + render(parse(source)));
console.log('src/theme-light.css généré.');
