// Фирменный набор Near Client: орбита-«N», словесный логотип, эмблемы загрузчиков и источников модов.
// Компоненты самодостаточны: только React, инлайновые стили и SVG; внешние CSS и шрифты не нужны.
// Палитра: тёплая сумеречная графика — чернильный фон, янтарно-оранжевая орбита, слоновая кость и фиолетовая дымка.
//
// Источники эмблем (использованы как узнаваемые обозначения соответствующих проектов;
// права на товарные знаки принадлежат их владельцам):
//   Fabric      — официальный пиксель-арт https://fabricmc.net/assets/logo.png (сетка 13×14, палитра оригинала)
//   Quilt       — упрощённая версия официального логотипа https://quiltmc.org/assets/img/logo.svg
//                 (цвета оригинала; 3×3 лоскутных плиток со стежками + ромб-хвост)
//   Forge       — официальный силуэт наковальни https://files.minecraftforge.net/static/images/safari-pinned-tab.svg
//   NeoForge    — официальный пиксель-арт https://raw.githubusercontent.com/neoforged/NeoForge/26.4.x/.idea/icon.svg
//   Modrinth    — путь из Simple Icons (CC0) https://simpleicons.org/icons/modrinth.svg
//   CurseForge  — путь из Simple Icons (CC0) https://simpleicons.org/icons/curseforge.svg
//   Vanilla     — фирменная изометрическая эмблема блока травы (тёплый закатный свет, новая палитра)
//
// Публичный API:
//   <BrandMark size title tile className style/>         — орбита с «N» и маяком; title="" → декоративный
//   <Wordmark size showMark subtitle markSize/>          — логотип «Near Client» (+ опциональный подзаголовок)
//   <BrandLockup size subtitle wordSize/>                — вертикальный hero-лок-ап для заставки/промо
//   <LoaderLogo loader size mono title/>                 — эмблемы vanilla/fabric/quilt/forge/neoforge
//   <SourceLogo source size mono color title/>           — Modrinth / CurseForge
//   BRAND, BRAND_FONT, LOADER_COLORS, LOADER_LABELS, SOURCE_COLORS, SOURCE_LABELS,
//   normalizeLoader(), normalizeSource()
import React, { useId } from 'react';

export const BRAND_FONT = "'Bahnschrift', 'Segoe UI Variable Display', 'Segoe UI', 'Inter', system-ui, -apple-system, 'Helvetica Neue', Arial, sans-serif";
export const BRAND_SERIF = "'Georgia', 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif";

export const BRAND = {
  ember: '#ff7a45',
  emberBright: '#ffb27a',
  gold: '#ffc47d',
  violet: '#a78bfa',
  teal: '#ff7a45',
  mint: '#ff7a45',
  mintBright: '#ffb27a',
  ink: '#0b0a12',
  graphite: '#141220',
  paper: '#fff8ef',
  font: BRAND_FONT,
  serif: BRAND_SERIF,
};

// Цвета загрузчиков согласованы с src/renderer/src/lib/constants.js.
export const LOADER_COLORS = {
  vanilla: '#7fe08e',
  fabric: '#e8c39e',
  quilt: '#b49bff',
  forge: '#ffb454',
  neoforge: '#ff8a52',
};

export const LOADER_LABELS = {
  vanilla: 'Minecraft',
  fabric: 'Fabric',
  quilt: 'Quilt',
  forge: 'Forge',
  neoforge: 'NeoForge',
};

export const SOURCE_COLORS = {
  // Рабочий зелёный Modrinth; в метаданных Simple Icons указан #00AF5C.
  modrinth: '#1bd96a',
  curseforge: '#f16436',
};

export const SOURCE_LABELS = {
  modrinth: 'Modrinth',
  curseforge: 'CurseForge',
};

const cx = (...parts) => parts.filter(Boolean).join(' ');

// Уникальные id для <defs>: несколько инстансов на странице не конфликтуют.
function useSvgId(prefix) {
  const raw = useId();
  return prefix + '-' + (String(raw).replace(/[^a-zA-Z0-9_-]/g, '') || 'x');
}

/* ============================== BrandMark ============================== */

// Знак Near Client: разомкнутая янтарная орбита с маяком и слоновая «N» на сумеречной плитке.
export function BrandMark({ size = 28, title = 'Near Client', tile = true, className = '', style, ...rest }) {
  const id = useSvgId('near-mark');
  const labelled = Boolean(title);
  const g = (name) => 'url(#' + id + '-' + name + ')';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cx('brand-mark', className)}
      style={{ display: 'block', flex: '0 0 auto', ...style }}
      {...rest}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled ? <title>{title}</title> : null}
      <defs>
        <linearGradient id={id + '-bg'} x1="5.06" y1="2.81" x2="42.75" y2="45.56" gradientUnits="userSpaceOnUse">
          <stop stopColor="#281c3d" />
          <stop offset=".46" stopColor="#151121" />
          <stop offset="1" stopColor="#090810" />
        </linearGradient>
        <radialGradient id={id + '-warm'} cx=".19" cy=".88" r=".68">
          <stop stopColor="#ff7a45" stopOpacity=".4" />
          <stop offset=".52" stopColor="#ff7a45" stopOpacity=".13" />
          <stop offset="1" stopColor="#ff7a45" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + '-cool'} cx=".82" cy=".12" r=".7">
          <stop stopColor="#7c5cff" stopOpacity=".38" />
          <stop offset=".5" stopColor="#7c5cff" stopOpacity=".12" />
          <stop offset="1" stopColor="#7c5cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + '-orbit'} x1="36.75" y1="13.1" x2="11.45" y2="37.86" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffd38f" />
          <stop offset=".48" stopColor="#ff9a5a" />
          <stop offset="1" stopColor="#ff6832" />
        </linearGradient>
        <linearGradient id={id + '-glyph'} x1="24" y1="13.7" x2="24" y2="34.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#fffbf5" />
          <stop offset=".55" stopColor="#ffeedb" />
          <stop offset="1" stopColor="#f6d3b4" />
        </linearGradient>
        <radialGradient id={id + '-bead'} cx=".38" cy=".34" r=".72">
          <stop stopColor="#fffbf0" />
          <stop offset=".52" stopColor="#ffd596" />
          <stop offset="1" stopColor="#ff9a4d" />
        </radialGradient>
        <linearGradient id={id + '-rim'} x1="24" y1="0" x2="24" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffe8d2" stopOpacity=".38" />
          <stop offset=".42" stopColor="#ffe8d2" stopOpacity=".05" />
          <stop offset="1" stopColor="#ffb27a" stopOpacity=".2" />
        </linearGradient>
      </defs>

      {tile ? (
        <>
          <rect width="48" height="48" rx="10.875" fill={g('bg')} />
          <rect width="48" height="48" rx="10.875" fill={g('warm')} />
          <rect width="48" height="48" rx="10.875" fill={g('cool')} />
        </>
      ) : (
        <circle cx="24" cy="24" r="23.4" fill={g('cool')} opacity=".8" />
      )}

      {/* дальние орбиты */}
      <path d="M9.38 15.57 A16.875 16.875 0 0 1 18.23 8.15" stroke="#a78bfa" strokeOpacity=".45" strokeWidth=".75" strokeLinecap="round" />
      <path d="M40.38 29.96 A17.44 17.44 0 0 1 34.0 38.28" stroke="#ffc47d" strokeOpacity=".4" strokeWidth=".66" strokeLinecap="round" />

      {/* разомкнутая орбита */}
      <path d="M37.2 21.2 A13.5 13.5 0 1 1 28.17 11.17" stroke={g('orbit')} strokeWidth="2.25" strokeLinecap="round" />

      {/* маяк */}
      <circle cx="34.03" cy="15" r="3.2" fill="#ff8f4d" opacity=".22" />
      <circle cx="34.03" cy="15" r="1.875" fill={g('bead')} stroke="#2a1620" strokeOpacity=".5" strokeWidth=".28" />

      {/* монограмма N */}
      <path d="M17.06 32.81 V17.44 L30.94 32.81 V17.06" stroke="#05040a" strokeOpacity=".42" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.06 31.88 V16.5 L30.94 31.88 V16.13" stroke={g('glyph')} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />

      {tile ? <rect x=".14" y=".14" width="47.72" height="47.72" rx="10.74" fill="none" stroke={g('rim')} strokeWidth=".28" /> : null}
    </svg>
  );
}

/* ============================== Wordmark ============================== */

// Горизонтальный логотип: [знак] Near Client (+ подзаголовок).
// «Near» — плотный гротеск слоновой кости, «Client» — тёплая курсивная антиква.
// Знак слева декоративный (title=""), текст читается скринридером как обычный текст.
export function Wordmark({ size = 18, showMark = true, subtitle = '', markSize, className = '', style }) {
  const mark = Math.max(12, Math.round(markSize ?? size * 1.72));
  return (
    <span
      className={cx('brand-wordmark', className)}
      style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.46), fontFamily: BRAND_FONT, color: BRAND.paper, lineHeight: 1, ...style }}
    >
      {showMark ? <BrandMark size={mark} title="" style={{ filter: 'drop-shadow(0 4px 10px rgba(6, 4, 12, .5))' }} /> : null}
      <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: subtitle ? Math.max(3, Math.round(size * 0.27)) : 0, minWidth: 0 }}>
        <span style={{ display: 'inline-flex', alignItems: 'baseline', justifyContent: 'flex-start', fontSize: size, lineHeight: 0.96, whiteSpace: 'nowrap' }}>
          <span style={{ fontWeight: 700, color: '#fff8ef', letterSpacing: '-0.035em' }}>Near</span>
          <span style={{ marginLeft: Math.max(3, Math.round(size * 0.23)), fontFamily: BRAND_SERIF, fontStyle: 'italic', fontWeight: 500, color: '#ffbd86', letterSpacing: '0.008em' }}>Client</span>
        </span>
        {subtitle ? (
          <span style={{ fontSize: Math.max(9, Math.round(size * 0.45)), fontWeight: 600, color: '#9d92ae', letterSpacing: '0.17em', textTransform: 'uppercase', lineHeight: 1.05, whiteSpace: 'nowrap' }}>
            {subtitle}
          </span>
        ) : null}
      </span>
    </span>
  );
}

/* ============================== BrandLockup ============================== */

// Вертикальный лок-ап для заставки/промо: крупный знак, под ним Wordmark с подзаголовком.
export function BrandLockup({ size = 64, subtitle = '', wordSize, className = '', style }) {
  const ws = wordSize ?? Math.max(15, Math.round(size * 0.42));
  return (
    <span
      className={cx('brand-lockup', className)}
      style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: Math.round(size * 0.28), fontFamily: BRAND_FONT, ...style }}
    >
      <BrandMark size={size} title="" style={{ filter: 'drop-shadow(0 18px 38px rgba(255, 122, 69, .24))' }} />
      <Wordmark size={ws} showMark={false} subtitle={subtitle} />
    </span>
  );
}

/* ============================== LoaderLogo ============================== */

const LOADER_ALIASES = {
  vanilla: 'vanilla', minecraft: 'vanilla', mc: 'vanilla', none: 'vanilla', default: 'vanilla',
  fabric: 'fabric', 'fabric-loader': 'fabric', fabricmc: 'fabric',
  quilt: 'quilt', 'quilt-loader': 'quilt', quiltmc: 'quilt',
  forge: 'forge', minecraftforge: 'forge', 'minecraft-forge': 'forge',
  neoforge: 'neoforge', neo: 'neoforge', 'neo-forge': 'neoforge', neoforged: 'neoforge',
};

export function normalizeLoader(loader) {
  const key = String(loader ?? 'vanilla').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return LOADER_ALIASES[key] || 'vanilla';
}

const FABRIC_PALETTE = [{ "ch": "#","color": "#38342a","mono": 0.6,"d": "M7 0h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM6 2h1v1h-1zM9 2h1v1h-1zM5 3h1v1h-1zM7 3h1v1h-1zM10 3h1v1h-1zM4 4h1v1h-1zM8 4h1v1h-1zM11 4h1v1h-1zM3 5h1v1h-1zM9 5h1v1h-1zM11 5h2v1h-2zM2 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM1 7h1v1h-1zM10 7h2v1h-2zM0 8h1v1h-1zM9 8h1v1h-1zM0 9h1v1h-1zM8 9h1v1h-1zM1 10h1v1h-1zM7 10h1v1h-1zM2 11h1v1h-1zM6 11h1v1h-1zM3 12h1v1h-1zM5 12h2v1h-2zM4 13h2v1h-2z" },{ "ch": "a","color": "#dbd0b4","mono": 1,"d": "M7 1h1v1h-1zM8 2h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM6 4h2v1h-2zM10 4h1v1h-1zM4 5h2v1h-2zM7 5h2v1h-2zM3 6h4v1h-4zM2 7h2v1h-2zM5 7h3v1h-3zM2 8h3v1h-3zM7 8h1v1h-1zM3 9h3v1h-3zM4 10h2v1h-2z" },{ "ch": "c","color": "#c6bca5","mono": 0.9,"d": "M7 2h1v1h-1zM5 4h1v1h-1zM6 5h1v1h-1zM7 6h2v1h-2zM4 7h1v1h-1zM5 8h2v1h-2z" },{ "ch": "b","color": "#bcb29c","mono": 0.82,"d": "M8 3h1v1h-1zM9 4h1v1h-1zM10 5h1v1h-1zM9 6h1v1h-1zM8 7h2v1h-2zM8 8h1v1h-1zM6 9h2v1h-2zM6 10h1v1h-1zM5 11h1v1h-1z" },{ "ch": "d","color": "#aea694","mono": 0.72,"d": "M1 8h1v1h-1zM2 9h1v1h-1zM3 10h1v1h-1zM4 11h1v1h-1z" },{ "ch": "e","color": "#9a927e","mono": 0.62,"d": "M1 9h1v1h-1zM2 10h1v1h-1zM3 11h1v1h-1zM4 12h1v1h-1z" },{ "ch": "f","color": "#807a6d","mono": 0.55,"d": "M11 6h1v1h-1z" }];

const QUILT_COLS = [1.7, 8.3, 14.9];
const QUILT_TILE = 5.6;
const QUILT_GAP = 1.0;
const QUILT_MONO = { '#9722ff': 1, '#dc29dd': 0.84, '#27a2fd': 0.68, '#3344ff': 0.52 };
const QUILT_TILES = [
  [0, 0, '#9722ff'], [0, 1, '#dc29dd'], [0, 2, '#27a2fd'],
  [1, 0, '#dc29dd'], [1, 1, '#27a2fd'], [1, 2, '#3344ff'],
  [2, 0, '#9722ff'], [2, 1, '#27a2fd'],
];
const quiltHas = (r, c) => QUILT_TILES.some(([rr, cc]) => rr === r && cc === c);
const QUILT_BRIDGES = [];
for (const [r, c, color] of QUILT_TILES) {
  if (quiltHas(r, c + 1)) {
    for (const off of [1.35, 3.1]) {
      QUILT_BRIDGES.push({ x: QUILT_COLS[c] + QUILT_TILE - 0.55, y: QUILT_COLS[r] + off, w: QUILT_GAP + 1.1, h: 1.15, color });
    }
  }
  if (quiltHas(r + 1, c)) {
    for (const off of [1.35, 3.1]) {
      QUILT_BRIDGES.push({ x: QUILT_COLS[c] + off, y: QUILT_COLS[r] + QUILT_TILE - 0.55, w: 1.15, h: QUILT_GAP + 1.1, color });
    }
  }
}

const NEO_PATHS = [["#d7742f",1,"M15 64h14V43H15v-7h14v-7h7v21h7v-7h7V29h7v7h14v7H57v21h14v7H15Zm21 0h14v-7H36ZM7 43h8v7H7Zm72 7h-8v-7h8zm-64 7v7H7v-7zm56 7v-7h8v7z"],["#a44e37",0.78,"M57 86v7H29v-7ZM7 64h8v15H7Zm72 15h-8V64h8zM36 22v-8h14v8zM15 36H7V22h8zm56-14h8v14h-8ZM29 79v7H15v-7zm28 7v-7h14v7zM29 29v-7h7v7zm28-7v7h-7v-7ZM0 57h7v7H0Zm86 7h-7v-7h7z"],["#bf6134",0.88,"M29 71v8H15v-8zm42 0v8H57v-8ZM36 22h14v7H36ZM15 36v-7h14v7zm42 0v-7h14v7zM36 64v-7h14v7zM15 43H7v-7h8zm58 0h-2v-7h8v7h-3ZM7 57v-7h8v7zm64 0v-7h8v7zM0 43h7v7H0Zm86 7h-7v-7h7z"],["#66534d",0.52,"M29 22V7h-7V0h14v22ZM50 0h14v7h-7v15h-7ZM7 22v-8h8v8zm72-8v8h-8v-8Zm-64 0V7h7v7zm49 0V7h7v7zM15 29v-7h7v7zm56 0h-7v-7h7z"],["#e7d9d3",0.92,"M50 79v7H36v-7h4zM22 22v-8h7v8zm42 0h-7v-8h7zM22 50v-7h7v7zm35 0v-7h7v7zM22 64h-7v-7h7zm49 0h-7v-7h7z"],["#f9f4f4",1,"M36 71v15h-7V71h1zm21 0v15h-7V71ZM22 57h-7V43h7zm42-14h7v14h-7z"],["#e68c37",0.96,"M43 43v7h-7V29h14v14z"],["#8d7168",0.45,"M22 22h-7v-8h7zm49-8v8h-7v-8ZM29 7v7h-7V7Zm35 0v7h-7V7Z"],["#13151a",0.36,"M36 79v-8h14v8zM22 64v-7h7v7zm42-7v7h-7v-7z"],["#c7a3b9",0.72,"M22 29v-7h7v7zm35 0v-7h7v7z"],["#262a33",0.4,"M22 50h7v7h-7zm35 7v-7h7v7z"]];
const FORGE_ANVIL_PATH = "M1017 1773 c-2 -5 -3 -68 -2 -141 0 -73 -2 -135 -5 -137 -3 -2 -7 8 -8 23 -1 15 -9 65 -17 112 -8 47 -15 88 -15 91 0 3 -24 5 -52 5 l-53 -2 0 -117 c1 -64 -3 -117 -7 -117 -4 0 -8 8 -9 18 0 9 -3 28 -5 42 -7 39 -24 144 -24 150 0 3 -155 5 -345 5 -190 0 -345 -2 -345 -6 0 -14 249 -208 361 -281 148 -96 196 -110 436 -122 46 -3 95 -12 112 -20 43 -23 74 -71 78 -125 8 -87 -47 -146 -162 -172 -45 -10 -56 -19 -105 -80 l-55 -69 -1 -80 -1 -80 132 0 131 0 2 67 c1 37 4 74 7 83 3 8 43 41 89 72 l84 57 -57 -77 c-56 -74 -111 -169 -94 -160 112 55 184 71 308 71 96 0 195 -21 258 -53 20 -11 37 -17 37 -14 0 23 -92 165 -135 208 -36 36 -7 22 65 -31 41 -30 79 -59 84 -63 9 -9 13 -48 15 -127 l1 -33 123 0 123 0 -1 78 c0 84 -5 95 -69 167 -20 22 -36 43 -36 46 0 3 -30 11 -68 18 -137 24 -187 80 -187 207 0 60 5 80 33 135 38 75 100 142 178 194 68 45 166 90 230 106 68 16 72 24 11 25 -58 1 -286 11 -452 20 -61 3 -131 7 -158 8 -26 2 -49 5 -51 7 -3 2 204 4 460 4 l464 0 0 47 0 48 -649 0 c-358 0 -652 -3 -654 -7z m363 -89 c0 -8 -19 -13 -24 -6 -3 5 1 9 9 9 8 0 15 -2 15 -3z";
const MODRINTH_PATH = "M12.252.004a11.78 11.768 0 0 0-8.92 3.73 11 10.999 0 0 0-2.17 3.11 11.37 11.359 0 0 0-1.16 5.169c0 1.42.17 2.5.6 3.77.24.759.77 1.899 1.17 2.529a12.3 12.298 0 0 0 8.85 5.639c.44.05 2.54.07 2.76.02.2-.04.22.1-.26-1.7l-.36-1.37-1.01-.06a8.5 8.489 0 0 1-5.18-1.8 5.34 5.34 0 0 1-1.3-1.26c0-.05.34-.28.74-.5a37.572 37.545 0 0 1 2.88-1.629c.03 0 .5.45 1.06.98l1 .97 2.07-.43 2.06-.43 1.47-1.47c.8-.8 1.48-1.5 1.48-1.52 0-.09-.42-1.63-.46-1.7-.04-.06-.2-.03-1.02.18-.53.13-1.2.3-1.45.4l-.48.15-.53.53-.53.53-.93.1-.93.07-.52-.5a2.7 2.7 0 0 1-.96-1.7l-.13-.6.43-.57c.68-.9.68-.9 1.46-1.1.4-.1.65-.2.83-.33.13-.099.65-.579 1.14-1.069l.9-.9-.7-.7-.7-.7-1.95.54c-1.07.3-1.96.53-1.97.53-.03 0-2.23 2.48-2.63 2.97l-.29.35.28 1.03c.16.56.3 1.16.31 1.34l.03.3-.34.23c-.37.23-2.22 1.3-2.84 1.63-.36.2-.37.2-.44.1-.08-.1-.23-.6-.32-1.03-.18-.86-.17-2.75.02-3.73a8.84 8.839 0 0 1 7.9-6.93c.43-.03.77-.08.78-.1.06-.17.5-2.999.47-3.039-.01-.02-.1-.02-.2-.03Zm3.68.67c-.2 0-.3.1-.37.38-.06.23-.46 2.42-.46 2.52 0 .04.1.11.22.16a8.51 8.499 0 0 1 2.99 2 8.38 8.379 0 0 1 2.16 3.449 6.9 6.9 0 0 1 .4 2.8c0 1.07 0 1.27-.1 1.73a9.37 9.369 0 0 1-1.76 3.769c-.32.4-.98 1.06-1.37 1.38-.38.32-1.54 1.1-1.7 1.14-.1.03-.1.06-.07.26.03.18.64 2.56.7 2.78l.06.06a12.07 12.058 0 0 0 7.27-9.4c.13-.77.13-2.58 0-3.4a11.96 11.948 0 0 0-5.73-8.578c-.7-.42-2.05-1.06-2.25-1.06Z";
const CURSEFORGE_PATH = "M18.326 9.2145S23.2261 8.4418 24 6.1882h-7.5066V4.4H0l2.0318 2.3576V9.173s5.1267-.2665 7.1098 1.2372c2.7146 2.516-3.053 5.917-3.053 5.917L5.0995 19.6c1.5465-1.4726 4.494-3.3775 9.8983-3.2857-2.0565.65-4.1245 1.6651-5.7344 3.2857h10.9248l-1.0288-3.2726s-7.918-4.6688-.8336-7.1127z";

function VanillaArt({ id, mono }) {
  const paint = (name, fallback) => (mono ? 'currentColor' : 'url(#' + id + '-' + name + ')');
  return (
    <g>
      {!mono ? (
        <defs>
          <linearGradient id={id + '-vg-top'} x1="8" y1="4" x2="16.5" y2="13.5" gradientUnits="userSpaceOnUse">
            <stop stopColor="#9aeb72" />
            <stop offset=".52" stopColor="#78d65b" />
            <stop offset="1" stopColor="#58bd43" />
          </linearGradient>
          <linearGradient id={id + '-vg-ld'} x1="7" y1="9" x2="7" y2="23" gradientUnits="userSpaceOnUse">
            <stop stopColor="#a6764e" />
            <stop offset=".55" stopColor="#8c5e3a" />
            <stop offset="1" stopColor="#70482a" />
          </linearGradient>
          <linearGradient id={id + '-vg-rd'} x1="17" y1="9" x2="17" y2="23" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8a5d3a" />
            <stop offset=".55" stopColor="#744a2c" />
            <stop offset="1" stopColor="#5b3a22" />
          </linearGradient>
          <linearGradient id={id + '-vg-lg'} x1="4" y1="9" x2="10" y2="16" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8ee368" />
            <stop offset="1" stopColor="#5dc045" />
          </linearGradient>
          <linearGradient id={id + '-vg-rg'} x1="13" y1="15.5" x2="20" y2="9.5" gradientUnits="userSpaceOnUse">
            <stop stopColor="#5fc44a" />
            <stop offset="1" stopColor="#7bda5e" />
          </linearGradient>
        </defs>
      ) : null}

      {/* земляные грани */}
      <path d="M2.75 8.55 L12 13.65 L12 22.95 L2.75 17.85 Z" fill={paint('ld')} fillOpacity={mono ? 0.62 : 1} />
      <path d="M21.25 8.55 L21.25 17.85 L12 22.95 L12 13.65 Z" fill={paint('rd')} fillOpacity={mono ? 0.44 : 1} />

      {/* ступенчатая травяная бахрома */}
      <path d="M2.75 8.57 L12 13.65 L12 15.4 L9.6 15.4 L9.6 13.8 L7.3 13.8 L7.3 12.3 L2.75 12.3 Z" fill={mono ? 'currentColor' : 'url(#' + id + '-vg-lg)'} fillOpacity={mono ? 0.9 : 1} />
      <path d="M21.25 8.57 L21.25 12.3 L16.7 12.3 L16.7 13.8 L14.4 13.8 L14.4 15.4 L12 15.4 L12 13.65 Z" fill={mono ? 'currentColor' : 'url(#' + id + '-vg-rg)'} fillOpacity={mono ? 0.8 : 1} />

      {/* верхняя грань */}
      <path d="M12 3.45 L21.25 8.55 L12 13.65 L2.75 8.55 Z" fill={mono ? 'currentColor' : 'url(#' + id + '-vg-top)'} />
      {!mono ? <path d="M12 4.85 L18.55 8.55 L12 12.25 L5.45 8.55 Z" fill="#ffffff" opacity=".1" /> : null}

      {/* пиксельные пятна земли */}
      {!mono ? (
        <g>
          <rect x="4.9" y="14.9" width="1.5" height="1.3" rx=".12" fill="#5c3b22" opacity=".55" />
          <rect x="8.1" y="17" width="1.6" height="1.3" rx=".12" fill="#5c3b22" opacity=".5" />
          <rect x="15.4" y="15.5" width="1.5" height="1.3" rx=".12" fill="#3d2716" opacity=".5" />
          <rect x="18.1" y="15.9" width="1.35" height="1.2" rx=".12" fill="#3d2716" opacity=".45" />
        </g>
      ) : null}

      {/* контур и светлые рёбра */}
      {!mono ? (
        <path d="M12 3.45 L21.25 8.55 L21.25 17.85 L12 22.95 L2.75 17.85 L2.75 8.55 Z" fill="none" stroke="#07150f" strokeOpacity=".4" strokeWidth=".55" strokeLinejoin="round" />
      ) : null}
      <g fill="none" stroke={mono ? 'currentColor' : '#f2ffe8'} strokeOpacity={mono ? 0.28 : 0.3} strokeWidth=".35" strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 3.45 L21.25 8.55 L12 13.65 L2.75 8.55 Z" />
        <path d="M12 13.65 L12 22.95 M2.75 8.55 L12 13.65 L21.25 8.55" />
      </g>
    </g>
  );
}

function FabricArt({ mono }) {
  return (
    <g transform="translate(2.575 1.85) scale(1.45)" shapeRendering="crispEdges">
      {FABRIC_PALETTE.map((p) => (
        <path key={p.ch} d={p.d} fill={mono ? 'currentColor' : p.color} fillOpacity={mono ? p.mono : 1} />
      ))}
    </g>
  );
}

function QuiltArt({ mono }) {
  const paint = (color) => ({ fill: mono ? 'currentColor' : color, fillOpacity: mono ? (QUILT_MONO[color] ?? 0.8) : 1 });
  return (
    <g>
      {QUILT_TILES.map(([r, c, color]) => (
        <rect key={'t' + r + c} x={QUILT_COLS[c]} y={QUILT_COLS[r]} width={QUILT_TILE} height={QUILT_TILE} rx=".8" {...paint(color)} />
      ))}
      {QUILT_BRIDGES.map((b, i) => (
        <rect key={'b' + i} x={b.x} y={b.y} width={b.w} height={b.h} rx=".3" {...paint(b.color)} />
      ))}
      {/* ромб-«хвост» Quilt */}
      <rect x="16.5" y="16.5" width="5" height="5" rx=".85" transform="rotate(45 19 19)" {...paint('#9722ff')} />
    </g>
  );
}

function ForgeArt({ id, mono }) {
  return (
    <g>
      {!mono ? (
        <defs>
          <linearGradient id={id + '-forge'} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="#ffe8c2" />
            <stop offset=".5" stopColor="#f6bc70" />
            <stop offset="1" stopColor="#e99b47" />
          </linearGradient>
        </defs>
      ) : null}
      {/* официальная наковальня Forge; bbox 219×111 из viewBox 260 вписан в 24×24 */}
      <g transform="translate(0.03 -1.443) scale(0.09772)">
        <g transform="translate(0 260) scale(0.1 -0.1)">
          <path d={FORGE_ANVIL_PATH} fill={mono ? 'currentColor' : 'url(#' + id + '-forge)'} />
        </g>
      </g>
    </g>
  );
}

function NeoForgeArt({ mono }) {
  return (
    <g transform="translate(1.68 0.84) scale(0.24)" shapeRendering="crispEdges">
      {NEO_PATHS.map(([color, monoOpacity, d], i) => (
        <path key={i} d={d} fill={mono ? 'currentColor' : color} fillOpacity={mono ? monoOpacity : 1} />
      ))}
    </g>
  );
}

export function LoaderLogo({ loader = 'vanilla', size = 20, mono = false, title = '', className = '', style, ...rest }) {
  const key = normalizeLoader(loader);
  const id = useSvgId('nl-loader');
  const labelled = Boolean(title);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cx('brand-loader-logo', 'brand-loader-' + key, className)}
      style={{ display: 'block', flex: '0 0 auto', ...style }}
      {...rest}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled ? <title>{title}</title> : null}
      {key === 'vanilla' ? <VanillaArt id={id} mono={mono} /> : null}
      {key === 'fabric' ? <FabricArt mono={mono} /> : null}
      {key === 'quilt' ? <QuiltArt mono={mono} /> : null}
      {key === 'forge' ? <ForgeArt id={id} mono={mono} /> : null}
      {key === 'neoforge' ? <NeoForgeArt mono={mono} /> : null}
    </svg>
  );
}

/* ============================== SourceLogo ============================== */

const SOURCE_ALIASES = {
  modrinth: 'modrinth', mr: 'modrinth', 'modrinth.com': 'modrinth',
  curseforge: 'curseforge', cf: 'curseforge', curse: 'curseforge', 'curse-forge': 'curseforge', 'curseforge.com': 'curseforge',
};

export function normalizeSource(source) {
  const key = String(source ?? 'modrinth').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return SOURCE_ALIASES[key] || 'modrinth';
}

export function SourceLogo({ source = 'modrinth', size = 16, mono = false, color, title = '', className = '', style, ...rest }) {
  const key = normalizeSource(source);
  const labelled = Boolean(title);
  const fill = mono ? 'currentColor' : (color || SOURCE_COLORS[key]);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cx('brand-source-logo', 'brand-source-' + key, className)}
      style={{ display: 'block', flex: '0 0 auto', ...style }}
      {...rest}
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? title : undefined}
      aria-hidden={labelled ? undefined : true}
      focusable="false"
    >
      {labelled ? <title>{title}</title> : null}
      <path d={key === 'curseforge' ? CURSEFORGE_PATH : MODRINTH_PATH} fill={fill} />
    </svg>
  );
}

const Brand = { BrandMark, Wordmark, BrandLockup, LoaderLogo, SourceLogo, normalizeLoader, normalizeSource, BRAND, BRAND_FONT, LOADER_COLORS, LOADER_LABELS, SOURCE_COLORS, SOURCE_LABELS };
export default Brand;
