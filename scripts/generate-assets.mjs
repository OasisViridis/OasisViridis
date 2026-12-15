#!/usr/bin/env node
/**
 * Generate art-directed light/dark editorial Bento SVG plates for OasisViridis.
 * Zero external runtime dependencies (Node.js 20+ native fetch).
 * Signature accent: #B4A6BF (lilac-grey) paired with deep slate-ink #1E2433 & warm stone #F4F3EF.
 * Embeds open-source WOFF2 fonts (Instrument Serif, Geist, Geist Mono) directly inside each SVG.
 */

import { execSync } from 'node:child_process';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT, 'assets');
const FONTS_DIR = path.join(__dirname, 'fonts');
const USERNAME = process.env.GITHUB_PROFILE_USER || 'OasisViridis';

const THEMES = {
  light: {
    stone: '#F4F3EF',
    stoneStroke: 'none',
    stoneRule: '#E3E1DB',
    ink: '#1E2433',
    inkSub: '#4E5563',
    inkMute: '#727885',
    // Signature accent: #B4A6BF (paired with AA-safe plum ink #6B5B78 for small text on light paper)
    accent: '#B4A6BF',
    accentBright: '#B4A6BF',
    accentText: '#6B5B78',
    barBase: '#252C3B',
    barPeak: '#B4A6BF',
    // Flagship Left: Pioneer (Deep Slate-Ink Contrast Block)
    pioneerBg: '#1E2433',
    pioneerBgGrad: '#283044',
    pioneerStroke: 'none',
    pioneerInk: '#F7F6F2',
    pioneerSub: '#C5C9D3',
    pioneerMute: '#8D94A5',
    pioneerSeal: '#B4A6BF',
    pioneerSealInk: '#1E2433',
    pioneerRule: 'rgba(255,255,255,0.11)',
    pioneerTickAlt: '#92B0A0',
    // Flagship Right: TheMasterplan (Solid Signature #B4A6BF Lilac-Grey Block with Deep Ink Text)
    masterBg: '#C0B3CA',
    masterBgGrad: '#B4A6BF',
    masterStroke: 'none',
    masterInk: '#1E2433',
    masterSub: '#2E3547',
    masterMute: '#3F4659',
    masterPillBg: 'rgba(30,36,51,0.11)',
    masterPillFg: '#1E2433',
    masterRule: 'rgba(30,36,51,0.16)',
    masterWatermark: '#FFFFFF',
    masterWatermarkOpacity: '0.15',
    // Generative Oasis Dot Art (#B4A6BF crest + deep slate ink)
    dotLow: '#C4C2C9',
    dotMid: '#5D6478',
    dotHigh: '#B4A6BF',
    dotCore: '#1E2433',
    dotCoreHalo: '#B4A6BF',
    langs: {
      TypeScript: '#333C50',
      Python: '#B4A6BF',
      JavaScript: '#C4AF92',
      Other: '#929BA3',
    },
  },
  dark: {
    stone: '#151821',
    stoneStroke: '#232836',
    stoneRule: '#242A38',
    ink: '#F3F2F6',
    inkSub: '#A3A8B6',
    inkMute: '#747B8C',
    // On dark #151821, #B4A6BF achieves 7.8:1 AAA contrast directly for both graphics & text
    accent: '#B4A6BF',
    accentBright: '#CAC0D3',
    accentText: '#B4A6BF',
    barBase: '#282F40',
    barPeak: '#B4A6BF',
    // Flagship Left: Pioneer (Deep Slate-Indigo Block)
    pioneerBg: '#1D2230',
    pioneerBgGrad: '#252B3D',
    pioneerStroke: '#31384D',
    pioneerInk: '#F6F5F9',
    pioneerSub: '#C2C6D4',
    pioneerMute: '#8B92A6',
    pioneerSeal: '#B4A6BF',
    pioneerSealInk: '#1E2433',
    pioneerRule: 'rgba(255,255,255,0.11)',
    pioneerTickAlt: '#94B8A3',
    // Flagship Right: TheMasterplan (Solid Signature #B4A6BF Collector Block with Deep Ink)
    masterBg: '#B4A6BF',
    masterBgGrad: '#A495B0',
    masterStroke: '#C6BBD0',
    masterInk: '#1A202E',
    masterSub: '#272E40',
    masterMute: '#383F54',
    masterPillBg: 'rgba(26,32,46,0.13)',
    masterPillFg: '#1A202E',
    masterRule: 'rgba(26,32,46,0.18)',
    masterWatermark: '#FFFFFF',
    masterWatermarkOpacity: '0.14',
    // Generative Oasis Dot Art (#B4A6BF luminous crest on dark slate)
    dotLow: '#272E3E',
    dotMid: '#5E6780',
    dotHigh: '#B4A6BF',
    dotCore: '#F3F2F6',
    dotCoreHalo: '#B4A6BF',
    langs: {
      TypeScript: '#7486AD',
      Python: '#B4A6BF',
      JavaScript: '#D4BE9E',
      Other: '#697285',
    },
  },
};

const GRAPHQL_QUERY = `
query($login: String!) {
  user(login: $login) {
    name
    location
    repositories(
      first: 30
      ownerAffiliations: OWNER
      isFork: false
      privacy: PUBLIC
      orderBy: { field: PUSHED_AT, direction: DESC }
    ) {
      nodes {
        name
        pushedAt
        stargazerCount
        primaryLanguage { name }
        languages(first: 8, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node { name }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
    }
  }
}
`;

function esc(v) {
  return String(v)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString('en-US');
}

function fmtSyncDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[(m || 1) - 1]} ${d}, ${y}`;
}

async function loadFonts() {
  const load = async (file) => (await readFile(path.join(FONTS_DIR, file))).toString('base64');
  return {
    serif: await load('instrument-serif-400.woff2'),
    serifItalic: await load('instrument-serif-400-italic.woff2'),
    sans: await load('geist-400.woff2'),
    sansMed: await load('geist-500.woff2'),
    mono: await load('geist-mono-400.woff2'),
    monoMed: await load('geist-mono-500.woff2'),
  };
}

function fontCss(fonts, needed) {
  const blocks = [];
  if (needed.includes('serif')) {
    blocks.push(
      `@font-face{font-family:'IS';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${fonts.serif}) format('woff2');}`,
    );
  }
  if (needed.includes('serifItalic')) {
    blocks.push(
      `@font-face{font-family:'IS';font-style:italic;font-weight:400;src:url(data:font/woff2;base64,${fonts.serifItalic}) format('woff2');}`,
    );
  }
  if (needed.includes('sans')) {
    blocks.push(
      `@font-face{font-family:'GS';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${fonts.sans}) format('woff2');}`,
    );
  }
  if (needed.includes('sansMed')) {
    blocks.push(
      `@font-face{font-family:'GS';font-style:normal;font-weight:500;src:url(data:font/woff2;base64,${fonts.sansMed}) format('woff2');}`,
    );
  }
  if (needed.includes('mono')) {
    blocks.push(
      `@font-face{font-family:'GM';font-style:normal;font-weight:400;src:url(data:font/woff2;base64,${fonts.mono}) format('woff2');}`,
    );
  }
  if (needed.includes('monoMed')) {
    blocks.push(
      `@font-face{font-family:'GM';font-style:normal;font-weight:500;src:url(data:font/woff2;base64,${fonts.monoMed}) format('woff2');}`,
    );
  }
  return blocks.join('\n');
}

function resolveToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  try {
    return execSync('gh auth token', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

async function fetchProfileData() {
  const dataArg = process.argv.find((a) => a.startsWith('--data='));
  const offline = process.argv.includes('--offline');

  if (!offline && !dataArg) {
    const token = resolveToken();
    if (token) {
      try {
        const res = await fetch('https://api.github.com/graphql', {
          method: 'POST',
          headers: {
            Authorization: `bearer ${token}`,
            'Content-Type': 'application/json',
            'User-Agent': 'OasisViridis-profile-generator',
          },
          body: JSON.stringify({ query: GRAPHQL_QUERY, variables: { login: USERNAME } }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.data?.user) return { user: json.data.user, source: 'live-graphql' };
        }
      } catch (err) {
        console.warn(`Live GraphQL failed (${err.message}); falling back to cached snapshot.`);
      }
    }
  }

  const snapshotPath = dataArg
    ? path.resolve(dataArg.slice('--data='.length))
    : path.join(ROOT, '.preview', 'gh-live-data.json');
  const raw = (await readFile(snapshotPath, 'utf8')).replace(/^\uFEFF/, '');
  const parsed = JSON.parse(raw);
  if (!parsed?.data?.user) throw new Error(`Invalid snapshot data in ${snapshotPath}`);
  return { user: parsed.data.user, source: snapshotPath };
}

function computeStats(user) {
  const repos = user.repositories?.nodes ?? [];
  const langBytes = new Map();
  for (const r of repos) {
    for (const e of r.languages?.edges ?? []) {
      langBytes.set(e.node.name, (langBytes.get(e.node.name) || 0) + e.size);
    }
  }
  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0) || 1;
  const sorted = [...langBytes.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({ name, pct: (bytes / totalBytes) * 100 }));

  const top3 = sorted.slice(0, 3);
  const restPct = sorted.slice(3).reduce((a, b) => a + b.pct, 0);
  const languages = [...top3];
  if (restPct >= 0.2) languages.push({ name: 'CSS & Shell', key: 'Other', pct: restPct });

  const cc = user.contributionsCollection;
  const allDays = (cc.contributionCalendar.weeks ?? []).flatMap((w) => w.contributionDays);
  let maxStreak = 0;
  let cur = 0;
  for (const d of allDays) {
    if (d.contributionCount > 0) {
      cur += 1;
      if (cur > maxStreak) maxStreak = cur;
    } else {
      cur = 0;
    }
  }

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyMap = new Map();
  for (const d of allDays) {
    const ym = d.date.slice(0, 7);
    monthlyMap.set(ym, (monthlyMap.get(ym) || 0) + d.contributionCount);
  }
  const monthlySeries = [...monthlyMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([ym, count]) => ({
      ym,
      label: monthNames[Number(ym.slice(5, 7)) - 1],
      count,
    }));

  const peakMonth = monthlySeries.reduce(
    (best, m) => (m.count > best.count ? m : best),
    monthlySeries[0] || { ym: '', label: '', count: 0 },
  );

  const lastDate = allDays[allDays.length - 1]?.date || new Date().toISOString().slice(0, 10);

  return {
    publicRepoCount: repos.filter((r) => r.name.toLowerCase() !== USERNAME.toLowerCase()).length,
    commits: cc.totalCommitContributions,
    prs: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    totalContributions: cc.contributionCalendar.totalContributions,
    maxStreak,
    languages,
    monthlySeries,
    peakMonth,
    lastDate,
  };
}

/**
 * Algorithmic Topographic Oasis Dot-Matrix Medallion (Hero right column)
 * Concentric harmonic spring ripples rendered in lilac #B4A6BF & deep slate ink.
 */
function renderOasisField(t) {
  const cx = 710;
  const cy = 165;
  const maxR = 116;
  const spacing = 10.2;
  const dots = [];

  for (let gx = -12; gx <= 12; gx++) {
    for (let gy = -12; gy <= 12; gy++) {
      const x = cx + gx * spacing + (gy % 2 === 0 ? 0 : spacing * 0.5);
      const y = cy + gy * spacing * 0.92;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR || dist < 11) continue;

      const norm = dist / maxR;
      const angle = Math.atan2(dy, dx);
      const wave =
        Math.sin(dist * 0.155 - 0.55) * 0.58 +
        Math.cos(angle * 3 + dist * 0.045) * 0.24 +
        (1 - norm) * 0.42;

      const fade = Math.max(0, 1 - Math.pow(norm, 2.15));
      const intensity = Math.max(0, Math.min(1, (wave + 0.55) * 0.62)) * fade;
      if (intensity < 0.08) continue;

      const r = +(0.9 + intensity * 3.1).toFixed(2);
      let fill = t.dotLow;
      let opacity = +(0.42 + intensity * 0.55).toFixed(2);
      if (intensity > 0.62) {
        fill = t.dotHigh;
        opacity = +(0.78 + intensity * 0.22).toFixed(2);
      } else if (intensity > 0.36) {
        fill = t.dotMid;
      }
      dots.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}" opacity="${opacity}"/>`);
    }
  }

  return `
  <g>
    <circle cx="${cx}" cy="${cy}" r="118" fill="none" stroke="${t.stoneRule}" stroke-width="1" stroke-dasharray="2 5"/>
    <circle cx="${cx}" cy="${cy}" r="70" fill="none" stroke="${t.accent}" stroke-width="1" opacity="0.45"/>
    <circle class="oasis-pulse" cx="${cx}" cy="${cy}" r="32" fill="none" stroke="${t.accent}" stroke-width="1.4"/>
    ${dots.join('\n    ')}
    <!-- Crisp layered core jewel -->
    <circle cx="${cx}" cy="${cy}" r="8.5" fill="${t.dotCoreHalo}" opacity="0.35"/>
    <circle cx="${cx}" cy="${cy}" r="4.2" fill="${t.dotCore}"/>
    <!-- Minimalist print registration axes -->
    <line x1="${cx - 130}" y1="${cy}" x2="${cx - 121}" y2="${cy}" stroke="${t.inkMute}" stroke-width="1"/>
    <line x1="${cx + 121}" y1="${cy}" x2="${cx + 130}" y2="${cy}" stroke="${t.inkMute}" stroke-width="1"/>
    <line x1="${cx}" y1="${cy - 130}" x2="${cx}" y2="${cy - 121}" stroke="${t.inkMute}" stroke-width="1"/>
    <line x1="${cx}" y1="${cy + 121}" x2="${cx}" y2="${cy + 130}" stroke="${t.inkMute}" stroke-width="1"/>
  </g>`;
}

/**
 * Band 1: Hero Editorial Poster (880 x 336 — 6px baked bottom padding + ~6px HTML line-box = 12px uniform gutter)
 */
function renderHero(themeName, fonts) {
  const t = THEMES[themeName];
  const strokeAttr = t.stoneStroke === 'none' ? '' : `stroke="${t.stoneStroke}" stroke-width="1"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="336" viewBox="0 0 880 336" role="img" aria-label="Yifan Liang (@OasisViridis) — Building desktop workspaces, review protocols, and small companions for people who ship software alongside AI every day.">
  <defs>
    <style>
      ${fontCss(fonts, ['serif', 'serifItalic', 'sans', 'mono'])}
      .serif { font-family: 'IS', Georgia, serif; }
      .sans { font-family: 'GS', -apple-system, BlinkMacSystemFont, sans-serif; }
      .mono { font-family: 'GM', ui-monospace, monospace; }
      .oasis-pulse {
        transform-box: fill-box;
        transform-origin: center;
        animation: oasisBreath 6.5s ease-in-out infinite;
      }
      @keyframes oasisBreath {
        0%, 100% { opacity: 0.30; transform: scale(0.95); }
        50% { opacity: 0.78; transform: scale(1.08); }
      }
      @media (prefers-reduced-motion: reduce) {
        .oasis-pulse { animation: none; opacity: 0.50; }
      }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="879" height="329" rx="20" fill="${t.stone}" ${strokeAttr}/>

  <!-- Top Left Coordinate Index -->
  <circle cx="52" cy="48" r="4.5" fill="${t.accent}"/>
  <text x="66" y="52.5" class="mono" font-size="12.5" letter-spacing="0.4" fill="${t.inkMute}">@oasisviridis  /  china</text>

  <!-- Monumental Editorial Masthead -->
  <text x="46" y="150" class="serif" font-size="94" letter-spacing="-1.5" fill="${t.ink}">Yifan</text>
  <text x="46" y="224" class="serif" font-style="italic" font-size="96" letter-spacing="-1.2" fill="${t.ink}">Liang<tspan fill="${t.accent}">.</tspan></text>

  <!-- Fresh, Zero-Jargon Manifesto (well clear of the right medallion) -->
  <text x="48" y="268" class="sans" font-size="16" fill="${t.inkSub}">Desktop workspaces, review protocols, and small companions</text>
  <text x="48" y="293" class="sans" font-size="16" fill="${t.inkSub}">for people who ship software alongside AI every day.</text>

  <!-- Bespoke Generative Lilac Topographic Medallion -->
  ${renderOasisField(t)}
</svg>`;
}

/**
 * Band 2A: Flagship Bento Left — Pioneer (528 x 252 — 60% width, 6px right + 6px bottom baked gutter)
 */
function renderPioneerCard(themeName, fonts) {
  const t = THEMES[themeName];
  const gradId = `pn-bg-${themeName}`;
  const strokeAttr = t.pioneerStroke === 'none' ? '' : `stroke="${t.pioneerStroke}" stroke-width="1"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="528" height="252" viewBox="0 0 528 252" role="img" aria-label="Pioneer — A calm desktop studio for multi-thread agent work">
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.pioneerBg}"/>
      <stop offset="100%" stop-color="${t.pioneerBgGrad}"/>
    </linearGradient>
    <style>
      ${fontCss(fonts, ['serif', 'sans', 'mono', 'monoMed'])}
      .serif { font-family: 'IS', Georgia, serif; }
      .sans { font-family: 'GS', -apple-system, BlinkMacSystemFont, sans-serif; }
      .mono { font-family: 'GM', ui-monospace, monospace; }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="521" height="245" rx="20" fill="url(#${gradId})" ${strokeAttr}/>

  <!-- Subtle architectural inspector vignette tucked cleanly in upper-right whitespace (zero text collision!) -->
  <g transform="translate(340, 26)">
    <line x1="0" y1="0" x2="0" y2="94" stroke="${t.pioneerRule}" stroke-width="1"/>
    <line x1="0" y1="48" x2="148" y2="48" stroke="${t.pioneerRule}" stroke-width="1"/>
    <rect x="14" y="62" width="58" height="4" rx="2" fill="${t.pioneerSeal}" opacity="0.80"/>
    <rect x="14" y="72" width="40" height="4" rx="2" fill="${t.pioneerSeal}" opacity="0.38"/>
    <rect x="14" y="82" width="74" height="4" rx="2" fill="${t.pioneerTickAlt}" opacity="0.58"/>
  </g>

  <!-- Top Meta & Pioneer V22 Signature Lilac Seal -->
  <text x="36" y="42" class="mono" font-size="12" fill="${t.pioneerMute}">thesis  ·  active</text>
  <g transform="translate(454, 24) rotate(-4 18 18)">
    <rect x="0" y="0" width="36" height="36" rx="8" fill="${t.pioneerSeal}"/>
    <text x="18" y="22.5" text-anchor="middle" class="mono" font-size="13.5" font-weight="500" fill="${t.pioneerSealInk}">PN</text>
  </g>

  <!-- Monumental Serif Title -->
  <text x="34" y="114" class="serif" font-size="58" letter-spacing="-0.8" fill="${t.pioneerInk}">Pioneer</text>

  <!-- Fresh Copy (100% unobstructed horizontal runway) -->
  <text x="36" y="151" class="sans" font-size="15.5" fill="${t.pioneerSub}">A calm desktop studio for multi-thread agent work —</text>
  <text x="36" y="174" class="sans" font-size="15.5" fill="${t.pioneerSub}">live diffs, logs, and approval gates beside the chat.</text>

  <!-- Bottom Spec Hairline -->
  <line x1="36" y1="201" x2="486" y2="201" stroke="${t.pioneerRule}" stroke-width="1"/>
  <text x="36" y="225" class="mono" font-size="12" fill="${t.pioneerMute}">Electron 44  ·  React 19  ·  TypeScript 6</text>
  <text x="486" y="225" text-anchor="end" class="mono" font-size="12" fill="${t.pioneerSeal}">v22 baseline  ↗</text>
</svg>`;
}

/**
 * Band 2B: Flagship Bento Right — TheMasterplan (352 x 252 — 40% width, solid #B4A6BF collector slab)
 */
function renderMasterplanCard(themeName, fonts) {
  const t = THEMES[themeName];
  const gradId = `mp-bg-${themeName}`;
  const strokeAttr = t.masterStroke === 'none' ? '' : `stroke="${t.masterStroke}" stroke-width="1"`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="352" height="252" viewBox="0 0 352 252" role="img" aria-label="TheMasterplan — An AGENTS.md router and CI gate for GitHub and Jujutsu">
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${t.masterBg}"/>
      <stop offset="100%" stop-color="${t.masterBgGrad}"/>
    </linearGradient>
    <clipPath id="mp-clip-${themeName}">
      <rect x="6.5" y="0.5" width="345" height="245" rx="20"/>
    </clipPath>
    <style>
      ${fontCss(fonts, ['serif', 'serifItalic', 'sans', 'mono', 'monoMed'])}
      .serif { font-family: 'IS', Georgia, serif; }
      .sans { font-family: 'GS', -apple-system, BlinkMacSystemFont, sans-serif; }
      .mono { font-family: 'GM', ui-monospace, monospace; }
    </style>
  </defs>

  <rect x="6.5" y="0.5" width="345" height="245" rx="20" fill="url(#${gradId})" ${strokeAttr}/>

  <!-- Sculptural oversized italic version numeral tucked cleanly above footer rule -->
  <g clip-path="url(#mp-clip-${themeName})">
    <text x="342" y="196" text-anchor="end" class="serif" font-style="italic" font-size="132" fill="${t.masterWatermark}" opacity="${t.masterWatermarkOpacity}">5.1</text>
  </g>

  <!-- Top Row -->
  <text x="34" y="42" class="mono" font-size="12" fill="${t.masterMute}">protocol</text>
  <rect x="256" y="25" width="66" height="24" rx="12" fill="${t.masterPillBg}"/>
  <text x="289" y="41" text-anchor="middle" class="mono" font-size="11.5" font-weight="500" fill="${t.masterPillFg}">v5.1.2</text>

  <!-- Title -->
  <text x="33" y="106" class="serif" font-size="46" letter-spacing="-0.6" fill="${t.masterInk}">TheMasterplan</text>

  <!-- Fresh Copy -->
  <text x="34" y="140" class="sans" font-size="14.8" fill="${t.masterSub}">An AGENTS.md router and CI gate</text>
  <text x="34" y="162" class="sans" font-size="14.8" fill="${t.masterSub}">that keeps repos small and humans</text>
  <text x="34" y="184" class="sans" font-size="14.8" fill="${t.masterSub}">in charge of the merge button.</text>

  <!-- Bottom Spec -->
  <line x1="34" y1="201" x2="322" y2="201" stroke="${t.masterRule}" stroke-width="1"/>
  <text x="34" y="225" class="mono" font-size="12" fill="${t.masterMute}">Git  ·  Jujutsu  ·  Actions</text>
  <text x="322" y="225" text-anchor="end" class="mono" font-size="12" fill="${t.masterInk}">↗</text>
</svg>`;
}

/**
 * Band 3: 3-Up Editorial Index Card (293.333 x 192 — 33.333% width, uniform 12px gutters)
 */
function renderIndexCard(themeName, fonts, card, pos) {
  const t = THEMES[themeName];
  const strokeAttr = t.stoneStroke === 'none' ? '' : `stroke="${t.stoneStroke}" stroke-width="1"`;
  const W = 293.333;
  const x = pos === 'left' ? 0.5 : pos === 'mid' ? 4.5 : 8.5;
  const rectW = 284.333;
  const padX = x + 26;
  const rightX = x + rectW - 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="192" viewBox="0 0 ${W} 192" role="img" aria-label="${esc(card.title)} — ${esc(card.line1)} ${esc(card.line2)}">
  <defs>
    <style>
      ${fontCss(fonts, ['serif', 'sans', 'mono'])}
      .serif { font-family: 'IS', Georgia, serif; }
      .sans { font-family: 'GS', -apple-system, BlinkMacSystemFont, sans-serif; }
      .mono { font-family: 'GM', ui-monospace, monospace; }
    </style>
  </defs>

  <rect x="${x}" y="0.5" width="${rectW}" height="185" rx="18" fill="${t.stone}" ${strokeAttr}/>

  <text x="${padX}" y="34" class="mono" font-size="11.5" fill="${t.inkMute}">${esc(card.kicker)}</text>
  <text x="${rightX}" y="34" text-anchor="end" class="mono" font-size="12" fill="${t.accentText}">↗</text>

  <text x="${padX - 1}" y="82" class="serif" font-size="35" letter-spacing="-0.4" fill="${t.ink}">${esc(card.title)}</text>

  <text x="${padX}" y="114" class="sans" font-size="13.8" fill="${t.inkSub}">${esc(card.line1)}</text>
  <text x="${padX}" y="135" class="sans" font-size="13.8" fill="${t.inkSub}">${esc(card.line2)}</text>

  <line x1="${padX}" y1="152" x2="${rightX}" y2="152" stroke="${t.stoneRule}" stroke-width="1"/>
  <text x="${padX}" y="172" class="mono" font-size="11.5" fill="${t.inkMute}">${esc(card.footer)}</text>
</svg>`;
}

/**
 * Band 4: Monumental Editorial Activity & Codebase Poster (880 x 332)
 */
function renderActivityPoster(themeName, fonts, stats) {
  const t = THEMES[themeName];
  const strokeAttr = t.stoneStroke === 'none' ? '' : `stroke="${t.stoneStroke}" stroke-width="1"`;

  const maxCount = Math.max(1, ...stats.monthlySeries.map((m) => m.count));
  const chartBaseY = 276;
  const maxBarH = 104;
  const barW = 54;
  const barGap = 24;

  const barsMarkup = stats.monthlySeries
    .map((m, i) => {
      const ratio = m.count > 0 ? Math.pow(m.count / maxCount, 0.68) : 0;
      const h = m.count > 0 ? Math.max(10, Math.round(ratio * maxBarH)) : 4;
      const x = 48 + i * (barW + barGap);
      const y = chartBaseY - h;
      const isPeak = m.ym === stats.peakMonth.ym;
      const fill = isPeak ? t.barPeak : t.barBase;
      const countColor = isPeak ? t.accentText : t.inkMute;
      return `<g>
      <text x="${x + barW / 2}" y="${y - 8}" text-anchor="middle" class="mono" font-size="11" fill="${countColor}">${esc(fmtNum(m.count))}</text>
      <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="9" fill="${fill}"/>
      <text x="${x + barW / 2}" y="299" text-anchor="middle" class="mono" font-size="11.5" fill="${isPeak ? t.accentText : t.inkMute}">${esc(m.label)}</text>
    </g>`;
    })
    .join('\n    ');

  const langX = 572;
  const langW = 262;
  const segGap = 3;
  const usableW = langW - segGap * Math.max(0, stats.languages.length - 1);
  let cursor = langX;
  const langSegments = stats.languages
    .map((lang, idx) => {
      const w =
        idx === stats.languages.length - 1
          ? Math.max(6, langX + langW - cursor)
          : Math.max(6, (lang.pct / 100) * usableW);
      const color = t.langs[lang.key || lang.name] || t.langs.Other;
      const rect = `<rect x="${cursor.toFixed(1)}" y="176" width="${w.toFixed(1)}" height="9" rx="4.5" fill="${color}"/>`;
      cursor += w + segGap;
      return rect;
    })
    .join('\n    ');

  const langRows = stats.languages
    .map((lang, idx) => {
      const y = 211 + idx * 22;
      const color = t.langs[lang.key || lang.name] || t.langs.Other;
      return `<g>
      <circle cx="${langX + 5}" cy="${y - 4}" r="3.8" fill="${color}"/>
      <text x="${langX + 18}" y="${y}" class="sans" font-size="13.5" fill="${t.inkSub}">${esc(lang.name)}</text>
      <text x="${langX + langW}" y="${y}" text-anchor="end" class="mono" font-size="12.5" fill="${t.ink}">${lang.pct.toFixed(1)}%</text>
    </g>`;
    })
    .join('\n    ');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="880" height="332" viewBox="0 0 880 332" role="img" aria-label="OasisViridis GitHub activity: ${fmtNum(stats.totalContributions)} contributions, ${fmtNum(stats.prs)} pull requests, ${stats.maxStreak} day streak">
  <defs>
    <style>
      ${fontCss(fonts, ['serif', 'serifItalic', 'sans', 'mono'])}
      .serif { font-family: 'IS', Georgia, serif; }
      .sans { font-family: 'GS', -apple-system, BlinkMacSystemFont, sans-serif; }
      .mono { font-family: 'GM', ui-monospace, monospace; }
    </style>
  </defs>

  <rect x="0.5" y="0.5" width="879" height="331" rx="20" fill="${t.stone}" ${strokeAttr}/>

  <!-- Top Hairline Metadata -->
  <text x="48" y="42" class="mono" font-size="12" fill="${t.inkMute}">last twelve months on github</text>
  <text x="834" y="42" text-anchor="end" class="mono" font-size="12" fill="${t.inkMute}">${esc(fmtNum(stats.commits))} commits  ·  ${esc(fmtNum(stats.issues))} issues</text>

  <!-- Monumental Editorial Stat Headline -->
  <text x="46" y="106" class="serif" font-size="56" letter-spacing="-0.8" fill="${t.ink}">${esc(fmtNum(stats.totalContributions))} <tspan font-style="italic" fill="${t.inkSub}">contributions</tspan></text>

  <!-- Single Right-Aligned Secondary Stat Lockup (mathematically collision-proof!) -->
  <text x="834" y="102" text-anchor="end" class="serif" font-size="38" fill="${t.ink}">${esc(fmtNum(stats.prs))} <tspan font-style="italic" font-size="33" fill="${t.inkSub}">PRs</tspan><tspan dx="18" font-size="24" fill="${t.stoneRule}">/</tspan><tspan dx="18" fill="${t.accentText}">${esc(stats.maxStreak)}</tspan> <tspan font-style="italic" font-size="33" fill="${t.inkSub}">day streak</tspan></text>

  <line x1="48" y1="128" x2="834" y2="128" stroke="${t.stoneRule}" stroke-width="1"/>

  <!-- Left 60%: Sculptural Monthly Columns -->
  <g>
    ${barsMarkup}
  </g>

  <!-- Subtle Vertical Divider -->
  <line x1="544" y1="152" x2="544" y2="302" stroke="${t.stoneRule}" stroke-width="1"/>

  <!-- Right 36%: Codebase Proportions -->
  <text x="${langX}" y="162" class="mono" font-size="11.5" fill="${t.inkMute}">public codebase</text>
  <text x="${langX + langW}" y="162" text-anchor="end" class="mono" font-size="11.5" fill="${t.inkMute}">${esc(stats.publicRepoCount)} repos</text>
  <g>
    ${langSegments}
  </g>
  <g>
    ${langRows}
  </g>
  <text x="${langX + langW}" y="306" text-anchor="end" class="mono" font-size="10.5" fill="${t.inkMute}">synced ${esc(fmtSyncDate(stats.lastDate))}</text>
</svg>`;
}

const INDEX_CARDS = [
  {
    key: 'hazel',
    pos: 'left',
    kicker: 'plugin  ·  dsh + codex',
    title: 'Persona Hazel',
    line1: 'Voice distilled into a static card',
    line2: 'and anchor recall — no vector DB.',
    footer: 'Python  ·  70-case eval',
  },
  {
    key: 'manqu',
    pos: 'mid',
    kicker: 'v0.3.1  ·  bundle',
    title: 'Manqu Pet',
    line1: 'A tiny desk companion that tracks',
    line2: 'your cursor and reacts to live runs.',
    footer: 'JavaScript  ·  CodexPet v2',
  },
  {
    key: 'supersonic',
    pos: 'right',
    kicker: 'frozen  ·  g5',
    title: 'Supersonic',
    line1: 'Six-screen cockpit HMI driven by',
    line2: 'WebSocket snapshots & audit logs.',
    footer: 'React  ·  FastAPI  ·  Postgres',
  },
];

async function cleanStaleAssets(validFiles) {
  try {
    const existing = await readdir(ASSETS_DIR);
    for (const f of existing) {
      if (f.endsWith('.svg') && !validFiles.has(f)) {
        await unlink(path.join(ASSETS_DIR, f));
      }
    }
  } catch {
    // ignore
  }
}

async function main() {
  const [{ user, source }, fonts] = await Promise.all([fetchProfileData(), loadFonts()]);
  const stats = computeStats(user);
  await mkdir(ASSETS_DIR, { recursive: true });

  const written = new Set();
  for (const theme of ['light', 'dark']) {
    const files = [
      [`hero-${theme}.svg`, renderHero(theme, fonts)],
      [`bento-pioneer-${theme}.svg`, renderPioneerCard(theme, fonts)],
      [`bento-masterplan-${theme}.svg`, renderMasterplanCard(theme, fonts)],
      ...INDEX_CARDS.map((c) => [`bento-${c.key}-${theme}.svg`, renderIndexCard(theme, fonts, c, c.pos)]),
      [`activity-${theme}.svg`, renderActivityPoster(theme, fonts, stats)],
    ];

    for (const [name, svg] of files) {
      await writeFile(path.join(ASSETS_DIR, name), svg, 'utf8');
      written.add(name);
    }
  }

  await cleanStaleAssets(written);
  console.log(`Generated ${written.size} editorial Bento SVGs from ${source}:`);
  console.log(
    `  contributions=${stats.totalContributions}, commits=${stats.commits}, prs=${stats.prs}, issues=${stats.issues}, synced=${stats.lastDate}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
