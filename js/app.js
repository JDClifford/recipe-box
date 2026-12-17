import {
  deriveDifficulty, allIngredients, allSteps, totalMinutes, formatMinutes, slugify,
  scaleLine, normalizeText, stem, DIFFICULTIES, MEALS, mealsOf, findDurations, formatSeconds
} from './core.js?v=7';
import { initTimers, startTimer, setBaseTitle, silenceTimers } from './timers.js?v=7';
import { voiceSupported, speechSupported, standalone, createListener, speak, primeSpeech, hush } from './voice.js?v=7';
import {
  GH, getKey, setKey, loadRemote, mutate, checkKey, startImport, findImportRun,
  importFailureReason, repoUrl
} from './github.js?v=7';

// ---------- state ----------
const LS = {
  data: 'rb.data', name: 'rb.name', filters: 'rb.filters', sort: 'rb.sort', meal: 'rb.meal', theme: 'rb.theme', cookVoice: 'rb.cookVoice', cookSpeak: 'rb.cookSpeak'
};
const state = {
  data: readJSON(LS.data) || { version: 1, recipes: [] },
  loaded: false,
  syncing: false,
  syncError: '',
  lastSync: 0,
  q: '',
  filters: Object.assign(defaultFilters(), readJSON(LS.filters) || {}),
  sort: localStorage.getItem(LS.sort) || 'recent',
  meal: localStorage.getItem(LS.meal) || 'All',
  servings: {},      // recipeId -> chosen servings (this visit only)
  checked: {},       // recipeId -> Set of checked ingredient keys
  doneSteps: {},     // recipeId -> Set of done step keys
  homeScroll: 0,
  depth: 0,
  wake: null,
  cook: null,        // { id, i } while cook mode is open
  cookWake: null
};
function defaultFilters() {
  return { diff: [], maxTime: 0, course: [], cuisine: [], have: [], without: [], fav: false };
}
state.filters.course = []; // replaced by the meal tabs
function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function saveLocal() { localStorage.setItem(LS.data, JSON.stringify(state.data)); }
const recipes = () => state.data.recipes || [];
const byId = id => recipes().find(r => r.id === id);
const myName = () => localStorage.getItem(LS.name) || '';

// ---------- helpers ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https?:\/\//i.test(String(u || '')) ? String(u) : '');
const safeImg = u => (/^https:\/\//i.test(String(u || '')) ? String(u) : '');
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } }
// Warm food tones only (tomato, terracotta, saffron), so placeholders never come out purple or blue.
const BRAND = 'The Clifford Kitchen';
const MARK = `<svg class="mark" aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="currentColor"/><circle cx="50" cy="50" r="43" fill="none" style="stroke:var(--acc-ink)" stroke-opacity=".6" stroke-width="1.4"/><path style="fill:var(--acc-ink)" transform="translate(51.2 50.5) scale(0.07309941520467836 -0.07309941520467836) translate(-278 -332)" d="M25 325Q25 498 97.5 586.0Q170 674 312 674Q372 674 418.5 657.5Q465 641 491.0 611.0Q517 581 517 542Q517 506 494.0 481.0Q471 456 437 456Q413 456 391.5 469.0Q370 482 360 502Q376 529 376 555Q376 585 357.5 603.0Q339 621 308 621Q190 621 190 342Q190 201 227.0 129.5Q264 58 346 58Q386 58 425.0 77.0Q464 96 498 133L531 101Q484 48 426.5 19.0Q369 -10 313 -10Q172 -10 98.5 75.0Q25 160 25 325Z"/></svg>`;

function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return (h % 60) - 12; }
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

function agoText(iso) {
  if (!iso) return '';
  const days = Math.round((new Date(new Date().toDateString()) - new Date(new Date(iso).toDateString())) / 864e5);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30.4)} months ago`;
  return days < 730 ? 'a year ago' : `${Math.floor(days / 365)} years ago`;
}
const isToday = iso => !!iso && new Date(iso).toDateString() === new Date().toDateString();
/** Every logged cook, newest first. Older entries only kept a count and the last date. */
function cookDates(r) {
  const d = Array.isArray(r.cooked?.dates) ? r.cooked.dates.slice() : [];
  if (!d.length && r.cooked?.last) d.push(r.cooked.last);
  return d.sort((a, b) => String(b).localeCompare(String(a)));
}
const cookCount = r => Math.max(r.cooked?.count || 0, cookDates(r).length);

// ---------- appearance ----------
const THEMES = [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']];
const themePref = () => localStorage.getItem(LS.theme) || 'auto';
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (themePref() === 'auto' ? darkMQ.matches : themePref() === 'dark');
function applyTheme() {
  const t = themePref();
  document.documentElement.dataset.theme = t;
  for (const m of document.querySelectorAll('meta[name=theme-color]')) {
    if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
    if (t === 'auto') m.setAttribute('media', m.dataset.media); else m.removeAttribute('media');
    if (t !== 'auto') m.setAttribute('content', t === 'dark' ? '#111412' : '#f6f1e6');
    else m.setAttribute('content', /dark/.test(m.dataset.media) ? '#111412' : '#f6f1e6');
  }
  const b = $('[data-a=themeFlip]');
  if (b) { b.innerHTML = icon(isDark() ? 'sun' : 'moon'); b.setAttribute('aria-label', isDark() ? 'Switch to light mode' : 'Switch to dark mode'); }
}
function setTheme(t) { localStorage.setItem(LS.theme, t); applyTheme(); }
darkMQ.addEventListener?.('change', applyTheme);

const ICON = {
  search: '<path d="m21 21-4.3-4.3"/><circle cx="11" cy="11" r="7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.3.1 1.6 1.2 2.8 2.5 2.8z"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7z"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  minus: '<path d="M5 12h14"/>',
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  bowl: '<path d="M3 11h18a9 9 0 0 1-18 0z"/><path d="M8 7c0-1.5 1-1.5 1-3M12 7c0-1.5 1-1.5 1-3M16 7c0-1.5 1-1.5 1-3"/>',
  moon: '<path d="M20.5 14.1A8.5 8.5 0 1 1 9.9 3.5a6.6 6.6 0 0 0 10.6 10.6z"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M19 6l1.5-1.5"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  play: '<path d="M7 4.5v15l12-7.5z" style="fill:currentColor;stroke:none"/>',
  fwd: '<path d="m9 18 6-6-6-6"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  micoff: '<path d="m2 2 20 20M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V5a3 3 0 0 0-5.7-1.3M19 11a7 7 0 0 1-1.1 3.8M5 11a7 7 0 0 0 11.2 5.6M12 18v4"/>',
  speaker: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1.2"/><circle cx="4" cy="12" r="1.2"/><circle cx="4" cy="18" r="1.2"/>',
  refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>'
};
const icon = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}
function haptic() { try { navigator.vibrate?.(8); } catch {} }

// ---------- sync ----------
async function sync({ quiet = false } = {}) {
  if (state.syncing) return;
  state.syncing = true; renderSync();
  try {
    const { data } = await loadRemote();
    if (data && Array.isArray(data.recipes)) { state.data = data; saveLocal(); }
    state.syncError = ''; state.lastSync = Date.now(); state.loaded = true;
  } catch (e) {
    state.syncError = e.message;
    if (!quiet) toast(e.message);
  } finally {
    state.syncing = false;
    route(true);
  }
}
async function save(change, message, okMsg) {
  if (!getKey()) { openSettings('To save changes, this phone needs a GitHub key first.'); return false; }
  state.syncing = true; renderSync();
  try {
    const { data } = await mutate(change, message);
    state.data = data; saveLocal(); state.syncError = ''; state.lastSync = Date.now();
    if (okMsg) toast(okMsg);
    return true;
  } catch (e) {
    toast(e.message); state.syncError = e.message;
    return false;
  } finally {
    state.syncing = false; renderSync();
  }
}
function renderSync() {
  const el = $('#sync');
  if (!el) return;
  el.className = state.syncing ? 'busy' : state.syncError ? 'err' : getKey() ? 'ok' : 'ro';
  el.title = state.syncing ? 'Syncing…' : state.syncError || (getKey() ? 'Synced with GitHub' : 'View only on this phone');
}

// ---------- search ----------
const HAY = new WeakMap();
function hay(r) {
  let h = HAY.get(r);
  if (!h) {
    h = {
      all: normalizeText([r.title, mealsOf(r).join(' '), r.cuisine, (r.tags || []).join(' '), allIngredients(r).join(' '), r.source?.name].join(' | ')),
      ing: normalizeText(allIngredients(r).join(' | '))
    };
    HAY.set(r, h);
  }
  return h;
}
function wordMatch(text, term) {
  const t = stem(term);
  if (!t) return true;
  return text.includes(t);
}
function filtered() {
  const f = state.filters;
  const terms = normalizeText(state.q).split(/[\s,]+/).filter(Boolean);
  let list = recipes().filter(r => {
    if (state.meal !== 'All' && !mealsOf(r).includes(state.meal)) return false;
    const h = hay(r);
    if (!terms.every(t => wordMatch(h.all, t))) return false;
    if (f.diff.length && !f.diff.includes(r.difficulty)) return false;
    if (f.maxTime) { const t = totalMinutes(r); if (!t || t > f.maxTime) return false; }
    if (f.course.length && !f.course.includes(r.course)) return false;
    if (f.cuisine.length && !f.cuisine.includes(r.cuisine)) return false;
    if (f.fav && !r.favorite) return false;
    if (f.have.length && !f.have.every(i => normalizeText(i).split(/\s+/).every(w => wordMatch(h.ing, w)))) return false;
    if (f.without.length && f.without.some(i => normalizeText(i).split(/\s+/).every(w => wordMatch(h.ing, w)))) return false;
    return true;
  });
  const by = {
    recent: (a, b) => String(b.addedAt).localeCompare(String(a.addedAt)),
    cooked: (a, b) => cookCount(b) - cookCount(a) || String(cookDates(b)[0] || '').localeCompare(String(cookDates(a)[0] || '')),
    stale: (a, b) => String(cookDates(a)[0] || '').localeCompare(String(cookDates(b)[0] || '')) || a.title.localeCompare(b.title),
    quick: (a, b) => (totalMinutes(a) || 1e9) - (totalMinutes(b) || 1e9),
    az: (a, b) => a.title.localeCompare(b.title)
  }[state.sort] || (() => 0);
  return list.sort(by);
}
function filterCount() {
  const f = state.filters;
  return f.diff.length + (f.maxTime ? 1 : 0) + f.cuisine.length + f.have.length + f.without.length + (f.fav ? 1 : 0);
}
function persistFilters() { localStorage.setItem(LS.filters, JSON.stringify(state.filters)); }
const distinct = key => [...new Set(recipes().map(r => r[key]).filter(Boolean))].sort();

// ---------- views ----------
function setTop({ title = '', back = false, backLabel = 'Recipes', right = '', large = false } = {}) {
  $('#top').classList.toggle('always', !large);
  $('#top .l').innerHTML = back
    ? `<button class="back" data-a="back" aria-label="Back">${icon('back')}<span>${esc(backLabel)}</span></button>`
    : `<button class="ibtn" data-a="settings" aria-label="Settings">${icon('gear')}</button><span id="sync" aria-hidden="true"></span>`;
  $('#ttl').textContent = title;
  $('#top .r').innerHTML = right;
  renderSync();
}

function thumb(r, cls = 'ph') {
  const img = safeImg(r.image);
  const h = hue(r.title);
  const ph = `<div class="${cls}" style="--h:${h}"><span>${icon('bowl')}</span></div>`;
  if (!img) return ph;
  return `<div class="${cls} has-img" style="--h:${h}"><span>${icon('bowl')}</span><img src="${esc(img)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()"></div>`;
}

function card(r) {
  const t = totalMinutes(r);
  return `<a class="card" href="#/r/${encodeURIComponent(r.id)}">
    ${thumb(r)}
    ${r.favorite ? `<span class="fav-dot" aria-label="Favorite">${icon('heart')}</span>` : ''}
    <div class="cb">
      <h3>${esc(r.title)}</h3>
      <p class="meta">${[t ? formatMinutes(t) : '', r.difficulty].filter(Boolean).map(esc).join(' · ')}</p>
      ${cookCount(r) ? `<p class="made">Made ${cookCount(r)}× · ${esc(agoText(cookDates(r)[0]))}</p>` : state.sort === 'stale' ? '<p class="made none">Not logged yet</p>' : ''}
    </div>
  </a>`;
}

function chip(label, { on = false, a = '', v = '', x = false } = {}) {
  return `<button class="chip${on ? ' on' : ''}" data-a="${a}" data-v="${esc(v)}" aria-pressed="${on}">${esc(label)}${x ? icon('close', 'i x') : ''}</button>`;
}

const TIME_OPTS = [[0, 'Any time'], [20, '20 min or less'], [30, '30 min or less'], [45, '45 min or less'], [60, '1 hr or less'], [90, '1½ hr or less']];

function renderHome() {
  setTop({ title: BRAND, large: true, right: `<button class="ibtn" data-a="themeFlip" aria-label="${isDark() ? 'Switch to light mode' : 'Switch to dark mode'}">${icon(isDark() ? 'sun' : 'moon')}</button><button class="ibtn acc" data-a="add" aria-label="Add a recipe">${icon('plus')}</button>` });
  const f = state.filters;
  const list = filtered();
  const n = filterCount();
  const total = recipes().length;
  const quick = [
    chip(n ? `Filters · ${n}` : 'Filters', { on: n > 0, a: 'filters' }),
    chip('30 min or less', { on: f.maxTime === 30, a: 'qtime', v: 30 }),
    ...DIFFICULTIES.map(d => chip(d, { on: f.diff.includes(d), a: 'qdiff', v: d })),
    chip('Favorites', { on: f.fav, a: 'qfav' })
  ];
  const active = [
    ...f.have.map(i => chip(`With ${i}`, { on: true, a: 'rmHave', v: i, x: true })),
    ...f.without.map(i => chip(`Without ${i}`, { on: true, a: 'rmWithout', v: i, x: true })),
    ...f.cuisine.map(i => chip(i, { on: true, a: 'rmCuisine', v: i, x: true }))
  ];
  $('#view').innerHTML = `
    <section class="home">
      <header class="brand">${MARK}<div><h1 class="wordmark">${BRAND}</h1><p class="tagline">Recipes from our table</p></div></header>
      <nav class="meals" aria-label="Meal type">${['All', ...MEALS].map(m => {
        const n = m === 'All' ? total : recipes().filter(r => mealsOf(r).includes(m)).length;
        return `<button class="mtab${state.meal === m ? ' on' : ''}" data-a="meal" data-v="${m}" aria-pressed="${state.meal === m}">${m}${n ? `<small>${n}</small>` : ''}</button>`;
      }).join('')}</nav>
      <label class="search">${icon('search')}
        <input id="q" type="search" placeholder="Search recipes, ingredients, tags" value="${esc(state.q)}" autocomplete="off" autocorrect="off" enterkeyhint="search" aria-label="Search">
        <button class="clear${state.q ? ' on' : ''}" data-a="clearQ" aria-label="Clear search">${icon('close')}</button>
      </label>
      <div class="chips scroll">${quick.join('')}</div>
      ${active.length ? `<div class="chips wrap">${active.join('')}</div>` : ''}
      <div class="listhead">
        <span class="count">${countText(list.length)}</span>
        <label class="sort">Sort
          <select id="sort" aria-label="Sort recipes">
            ${[['recent', 'Recently added'], ['stale', 'Longest since made'], ['cooked', 'Most made'], ['quick', 'Quickest'], ['az', 'A to Z']].map(([v, l]) => `<option value="${v}"${state.sort === v ? ' selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
      </div>
      <div class="grid">${list.map(card).join('')}</div>
      ${!list.length ? emptyState(total) : ''}
    </section>`;
  const q = $('#q');
  q.addEventListener('input', () => {
    state.q = q.value;
    $('.clear').classList.toggle('on', !!q.value);
    const l = filtered();
    $('.grid').innerHTML = l.map(card).join('');
    $('.count').textContent = countText(l.length);
    const e = $('.empty'); if (e) e.remove();
    if (!l.length) $('.grid').insertAdjacentHTML('afterend', emptyState(total));
  });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') q.blur(); });
  $('#sort').addEventListener('change', e => { state.sort = e.target.value; localStorage.setItem(LS.sort, state.sort); renderHome(); });
  requestAnimationFrame(() => {
    window.scrollTo(0, state.homeScroll);
    $('.mtab.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
}
function mealTotal() { return state.meal === 'All' ? recipes().length : recipes().filter(r => mealsOf(r).includes(state.meal)).length; }
function countText(n) {
  const all = mealTotal();
  if (!recipes().length) return '';
  const word = state.meal === 'All' ? 'recipe' : `${state.meal.toLowerCase().replace(/s$/, '')} recipe`;
  return n === all ? plural(all, word) : `${n} of ${all}`;
}
function emptyState(total) {
  if (!total && !state.loaded) return `<div class="empty"><div class="spin"></div><p>Loading recipes…</p></div>`;
  if (!total) return `<div class="empty">${icon('bowl', 'i big')}<h3>No recipes yet</h3><p>Add one from a link or type it in.</p><button class="btn pri" data-a="add">Add a recipe</button></div>`;
  if (state.meal !== 'All' && !mealTotal()) return `<div class="empty">${icon('bowl', 'i big')}<h3>No ${esc(state.meal.toLowerCase())} yet</h3><p>Add one here, or tag a recipe as ${esc(state.meal)} when you edit it.</p><button class="btn pri" data-a="add">Add a recipe</button></div>`;
  return `<div class="empty">${icon('search', 'i big')}<h3>Nothing matches</h3><p>Try fewer words or clear a filter.</p><button class="btn" data-a="resetAll">Clear search and filters</button></div>`;
}

function renderRecipe(id, keep = false) {
  const r = byId(id);
  if (!r) {
    setTop({ back: true });
    $('#view').innerHTML = state.loaded
      ? `<div class="empty">${icon('bowl', 'i big')}<h3>Recipe not found</h3><p>It may have been deleted on the other phone.</p><button class="btn" data-a="back">Back to recipes</button></div>`
      : `<div class="empty"><div class="spin"></div></div>`;
    return;
  }
  setTop({
    back: true, title: r.title,
    right: `<button class="ibtn" data-a="timerSheet" data-v="${esc(r.id)}" aria-label="Start a timer">${icon('timer')}</button>
            <button class="ibtn${r.favorite ? ' fav' : ''}" data-a="fav" data-v="${esc(r.id)}" aria-label="${r.favorite ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${!!r.favorite}">${icon('heart')}</button>
            <button class="ibtn" data-a="edit" data-v="${esc(r.id)}" aria-label="Edit recipe">${icon('pen')}</button>`
  });
  const base = r.servings || 0;
  const sv = state.servings[r.id] || base;
  const factor = base && sv ? sv / base : 1;
  const checked = state.checked[r.id] || (state.checked[r.id] = new Set());
  const done = state.doneSteps[r.id] || (state.doneSteps[r.id] = new Set());
  const t = totalMinutes(r);
  const src = r.source || {};
  const srcUrl = safeUrl(src.url);
  const dates = cookDates(r), made = cookCount(r);
  let stepNo = 0;

  $('#view').innerHTML = `
    <article class="recipe">
      <div class="rhead">
        ${thumb(r, 'hero')}
        <div class="rintro">
          <h1 class="rtitle">${esc(r.title)}</h1>
          ${srcUrl || src.name ? `<a class="credit" ${srcUrl ? `href="${esc(srcUrl)}" target="_blank" rel="noopener noreferrer"` : ''}>
              From ${esc(src.name || hostOf(srcUrl))}${src.author ? ` · ${esc(src.author)}` : ''}${srcUrl ? icon('ext', 'i sm') : ''}</a>` : ''}
          <div class="stats">
            <div><b>${t ? esc(formatMinutes(t)) : '—'}</b><span>Total</span></div>
            <div><b>${r.prepMin ? esc(formatMinutes(r.prepMin)) : '—'}</b><span>Prep</span></div>
            <div><b>${r.cookMin ? esc(formatMinutes(r.cookMin)) : '—'}</b><span>Cook</span></div>
            <div><b class="d-${esc((r.difficulty || '').toLowerCase())}">${esc(r.difficulty || '—')}</b><span>${r.difficultyDerived ? '<button class="linkish" data-a="diffInfo">Estimated</button>' : 'Difficulty'}</span></div>
          </div>
          <div class="chips wrap tags">${mealsOf(r).map(m => `<button class="chip sm meal" data-a="gotoMeal" data-v="${esc(m)}">${esc(m)}</button>`).join('')}${[r.cuisine, ...(r.tags || [])].filter(Boolean).map(x => `<button class="chip sm" data-a="searchTag" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
          <div class="made-row">
            <button class="made-info" data-a="madeLog" data-v="${esc(r.id)}" aria-label="When we made this">
              <b>${made ? `Made ${plural(made, 'time')}` : 'Not logged yet'}</b>
              <span>${dates[0] ? `Last made ${esc(agoText(dates[0]))}` : 'Tap the button when you cook it'}${made ? ' · <u>History</u>' : ''}</span>
            </button>
            ${isToday(dates[0])
              ? `<button class="btn sm okbtn" data-a="madeLog" data-v="${esc(r.id)}">${icon('check')} Made today</button>`
              : `<button class="btn pri sm" data-a="cooked" data-v="${esc(r.id)}">${icon('check')} We made this</button>`}
          </div>
        </div>
      </div>
      <div class="rbody">
        <div class="rcols">
          <section class="blk ingblk">
            <div class="blkhead">
              <h2>Ingredients</h2>
              ${base ? `<div class="stepper" role="group" aria-label="Servings">
                <button data-a="serv" data-v="-1" aria-label="Fewer servings"${sv <= 1 ? ' disabled' : ''}>${icon('minus')}</button>
                <span class="num"><b>${sv}</b> ${sv === 1 ? 'serving' : 'servings'}</span>
                <button data-a="serv" data-v="1" aria-label="More servings">${icon('plus')}</button>
              </div>` : ''}
            </div>
            ${factor !== 1 ? `<p class="hint">Amounts scaled from ${base}. <button class="linkish" data-a="servReset">Reset</button></p>` : ''}
            ${(r.ingredientGroups || []).map((g, gi) => `
              ${g.name ? `<h3 class="grp">${esc(g.name)}</h3>` : ''}
              <ul class="ings">${(g.items || []).map((it, ii) => {
                const k = `${gi}.${ii}`;
                return `<li><button class="ing${checked.has(k) ? ' on' : ''}" data-a="ing" data-v="${k}" aria-pressed="${checked.has(k)}"><span class="box">${icon('check')}</span><span>${esc(scaleLine(it, factor))}</span></button></li>`;
              }).join('')}</ul>`).join('')}
          </section>

          <section class="blk stepblk">
            <div class="blkhead"><h2>Steps</h2>
              <label class="wake"><input type="checkbox" id="wake"${state.wake ? ' checked' : ''}><span>Keep screen on</span></label>
            </div>
            ${allSteps(r).length ? `<button class="cookbtn" data-a="cook" data-v="${esc(r.id)}">
              <span class="cki">${icon('play')}</span><span><b>Start cook mode</b><small>One big step at a time. Say “next”, “back” or “repeat”.</small></span>${icon('fwd', 'i chev')}</button>` : ''}
            ${(r.stepGroups || []).map((g, gi) => `
              ${g.name ? `<h3 class="grp">${esc(g.name)}</h3>` : ''}
              <ol class="steps">${(g.steps || []).map((s, si) => {
                const k = `${gi}.${si}`; stepNo++;
                const on = done.has(k);
                return `<li class="step${on ? ' on' : ''}" data-a="step" data-v="${k}">
                  <button class="n" data-a="step" data-v="${k}" aria-pressed="${on}" aria-label="Step ${stepNo}${on ? ', done' : ''}">${on ? icon('check') : stepNo}</button>
                  <p class="tx">${stepWithTimers(s, stepNo)}</p></li>`;
              }).join('')}</ol>`).join('')}
          </section>
        </div>

        ${r.notes ? `<section class="blk"><h2>Notes</h2><p class="notes">${esc(r.notes)}</p></section>` : ''}
        <p class="foot">${r.addedBy ? `Added by ${esc(r.addedBy)} · ` : ''}${r.addedAt ? esc(new Date(r.addedAt).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })) : ''}</p>
      </div>
    </article>`;
  if (!keep) window.scrollTo(0, 0);
  $('#wake')?.addEventListener('change', e => toggleWake(e.target.checked));
}

/** Step text with each time in it ("3–5 minutes") turned into a button that starts a timer. */
function stepWithTimers(text, n) {
  let out = '', at = 0;
  for (const d of findDurations(text)) {
    out += esc(text.slice(at, d.start));
    out += `<button class="tm" data-a="stepTimer" data-v="${d.seconds}|${d.maxSeconds}|${n}" aria-label="Start a ${esc(formatSeconds(d.seconds))} timer">${icon('timer', 'i tmi')}${esc(text.slice(d.start, d.end))}</button>`;
    at = d.end;
  }
  return out + esc(text.slice(at));
}

async function toggleWake(on) {
  try {
    if (on) {
      if (!('wakeLock' in navigator)) { toast('This browser can’t keep the screen on.'); $('#wake').checked = false; return; }
      state.wake = await navigator.wakeLock.request('screen');
      state.wake.addEventListener('release', () => { if (state.wake?.released) state.wake = null; });
      toast('Screen will stay on while this is open');
    } else { await state.wake?.release(); state.wake = null; }
  } catch { toast('Couldn’t keep the screen on.'); const w = $('#wake'); if (w) w.checked = false; }
}

// ---------- editing ----------
function linesFromGroups(groups, key) {
  const out = [];
  (groups || []).forEach((g, i) => {
    if (g.name) { if (i > 0 || out.length) out.push(''); out.push(`# ${g.name}`); }
    (g[key] || []).forEach(x => out.push(x));
  });
  return out.join('\n');
}
function groupsFromLines(text, key) {
  const groups = [];
  let cur = { name: '', [key]: [] };
  for (let line of String(text || '').split('\n')) {
    line = line.trim();
    if (!line) continue;
    const head = line.match(/^#+\s*(.+)$/) || (line.length < 50 && line.match(/^(.+):$/));
    if (head) {
      if (cur[key].length || cur.name) groups.push(cur);
      cur = { name: head[1].trim(), [key]: [] };
      continue;
    }
    if (key === 'steps') line = line.replace(/^(step\s*)?\d+[.):]\s*/i, '');
    else line = line.replace(/^[-•*▢□]\s*/, '');
    cur[key].push(line);
  }
  if (cur[key].length) groups.push(cur);
  return groups;
}

function renderEdit(id, prefill = {}) {
  const r = id ? byId(id) : null;
  if (id && !r) { location.hash = ''; return; }
  const v = r || { meals: prefill.meals || [state.meal !== 'All' ? state.meal : 'Dinner'], title: '', source: { url: prefill.url || '' }, servings: '', prepMin: '', cookMin: '', totalMin: '', course: '', cuisine: '', tags: [], difficulty: '', difficultyDerived: true, ingredientGroups: [], stepGroups: [], notes: '', image: '' };
  setTop({ back: true, backLabel: r ? 'Recipe' : 'Recipes', title: r ? 'Edit recipe' : 'New recipe', right: `<button class="tbtn" data-a="saveEdit" data-v="${esc(r?.id || '')}">Save</button>` });
  const field = (name, label, val, attrs = '') => `<label class="f"><span>${label}</span><input name="${name}" value="${esc(val ?? '')}" ${attrs}></label>`;
  $('#view').innerHTML = `
    <form class="edit" id="editForm" autocomplete="off">
      <h1 class="large">${r ? 'Edit recipe' : 'New recipe'}</h1>
      <div class="group">
        ${field('title', 'Name', v.title, 'required placeholder="Weeknight chili"')}
        ${field('url', 'Link', v.source?.url, 'type="url" inputmode="url" placeholder="Where it came from (optional)"')}
        ${field('image', 'Photo link', v.image, 'type="url" inputmode="url" placeholder="Optional"')}
      </div>
      <div class="f block"><span>Meal</span><small>Pick every one that fits.</small>
        <div class="chips wrap mealpick">${MEALS.map(m => chip(m, { on: mealsOf(v).includes(m), a: 'mealPick', v: m })).join('')}</div>
        <input type="hidden" name="meals" value="${esc(mealsOf(v).join(','))}">
      </div>
      <div class="group cols">
        ${field('servings', 'Servings', v.servings, 'inputmode="numeric" pattern="[0-9]*"')}
        ${field('prepMin', 'Prep (min)', v.prepMin || '', 'inputmode="numeric" pattern="[0-9]*"')}
        ${field('cookMin', 'Cook (min)', v.cookMin || '', 'inputmode="numeric" pattern="[0-9]*"')}
        ${field('totalMin', 'Total (min)', v.totalMin || '', 'inputmode="numeric" pattern="[0-9]*" placeholder="Prep + cook"')}
      </div>
      <div class="group">
        <label class="f"><span>Difficulty</span>
          <select name="difficulty">
            <option value="">Estimate it for me</option>
            ${DIFFICULTIES.map(d => `<option${!v.difficultyDerived && v.difficulty === d ? ' selected' : ''}>${d}</option>`).join('')}
          </select>
        </label>
        ${field('cuisine', 'Cuisine', v.cuisine, 'placeholder="Thai, Italian…" list="cuisines"')}
        ${field('tags', 'Tags', (v.tags || []).join(', '), 'placeholder="weeknight, freezer, soup"')}
      </div>
      <datalist id="cuisines">${distinct('cuisine').map(c => `<option value="${esc(c)}">`).join('')}</datalist>
      <label class="f block"><span>Ingredients</span>
        <small>One per line. Start a line with # to make a section, like “# Sauce”.</small>
        <textarea name="ingredients" rows="10" placeholder="2 lb ground beef&#10;1 onion, diced">${esc(linesFromGroups(v.ingredientGroups, 'items'))}</textarea>
      </label>
      <label class="f block"><span>Steps</span>
        <small>One step per line. Sections work the same way.</small>
        <textarea name="steps" rows="10" placeholder="Brown the beef.&#10;Add the onion and cook until soft.">${esc(linesFromGroups(v.stepGroups, 'steps'))}</textarea>
      </label>
      <label class="f block"><span>Notes</span><textarea name="notes" rows="3">${esc(v.notes || '')}</textarea></label>
      <button class="btn pri wide" type="submit">${r ? 'Save changes' : 'Add recipe'}</button>
      ${r ? `<button class="btn danger wide" type="button" data-a="delete" data-v="${esc(r.id)}">${icon('trash')} Delete recipe</button>` : ''}
    </form>`;
  window.scrollTo(0, 0);
  $('#editForm').addEventListener('submit', e => { e.preventDefault(); saveEdit(r?.id || ''); });
}

async function saveEdit(id) {
  const fd = new FormData($('#editForm'));
  const g = k => String(fd.get(k) || '').trim();
  const num = k => { const n = parseInt(g(k), 10); return Number.isFinite(n) && n > 0 ? n : 0; };
  const title = g('title');
  if (!title) { toast('Give the recipe a name'); $('[name=title]').focus(); return; }
  const url = safeUrl(g('url'));
  const prepMin = num('prepMin'), cookMin = num('cookMin');
  const rec = {
    title,
    image: safeImg(g('image')) || null,
    servings: num('servings') || null,
    prepMin, cookMin,
    totalMin: num('totalMin') || prepMin + cookMin,
    meals: g('meals').split(',').filter(m => MEALS.includes(m)),
    cuisine: g('cuisine') || null,
    tags: g('tags').split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 12),
    ingredientGroups: groupsFromLines(g('ingredients'), 'items'),
    stepGroups: groupsFromLines(g('steps'), 'steps'),
    notes: g('notes')
  };
  if (!rec.meals.length) rec.meals = ['Dinner'];
  rec.course = rec.meals[0];
  const chosen = g('difficulty');
  rec.difficulty = chosen || deriveDifficulty(rec);
  rec.difficultyDerived = !chosen;
  let newId = id;
  const ok = await save(data => {
    if (id) {
      const cur = data.recipes.find(x => x.id === id);
      if (!cur) throw new Error('That recipe was deleted on the other phone.');
      Object.assign(cur, rec);
      cur.source = { ...(cur.source || {}), url: url || null };
      if (!url) cur.source = cur.source.name ? cur.source : null;
    } else {
      let base = slugify(title), n = 2; newId = base;
      while (data.recipes.some(x => x.id === newId)) newId = `${base}-${n++}`;
      data.recipes.push({
        id: newId, ...rec,
        source: url ? { name: hostOf(url), author: null, url } : null,
        favorite: false, cooked: { count: 0, last: null },
        addedBy: myName() || null, addedAt: new Date().toISOString()
      });
    }
  }, id ? `Edit ${title}` : `Add ${title}`, id ? 'Saved' : 'Recipe added');
  if (!ok) return;
  if (id && state.depth > 0) history.back();
  else location.replace(`#/r/${encodeURIComponent(newId)}`);
}

// ---------- sheets ----------
function sheet(html, { onClose } = {}) {
  const s = $('#sheet');
  s.innerHTML = `<div class="scrim" data-a="close"></div><div class="panel" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  s.classList.add('open');
  document.body.classList.add('locked');
  s._onClose = onClose;
  setTimeout(() => s.querySelector('[autofocus]')?.focus(), 250);
}
function closeSheet() {
  const s = $('#sheet');
  if (!s.classList.contains('open')) return;
  s.classList.remove('open');
  document.body.classList.remove('locked');
  s._onClose?.(); s._onClose = null;
  setTimeout(() => { if (!s.classList.contains('open')) s.innerHTML = ''; }, 300);
}

function openFilters() {
  const f = state.filters;
  const keepTop = $('#sheet.open .sbody')?.scrollTop || 0;
  const multi = (key, opts) => opts.map(o => chip(o, { on: f[key].includes(o), a: 'fToggle', v: `${key}|${o}` })).join('');
  const tokens = key => f[key].map(i => chip(i, { on: true, a: 'fRemove', v: `${key}|${i}`, x: true })).join('');
  sheet(`
    <div class="shead"><button class="tbtn plain" data-a="fReset">Reset</button><h2>Filters</h2><button class="tbtn" data-a="close">Done</button></div>
    <div class="sbody">
      <h4>Difficulty</h4><div class="chips wrap">${multi('diff', DIFFICULTIES)}</div>
      <h4>Total time</h4><div class="chips wrap">${TIME_OPTS.map(([m, l]) => chip(l, { on: f.maxTime === m, a: 'fTime', v: m })).join('')}</div>
      <h4>Has these ingredients</h4>
      <div class="tokin"><div class="chips wrap">${tokens('have')}</div>
        <input id="haveIn" placeholder="Add an ingredient, like chicken" enterkeyhint="done" autocapitalize="off"></div>
      <h4>Leave out</h4>
      <div class="tokin"><div class="chips wrap">${tokens('without')}</div>
        <input id="withoutIn" placeholder="Like peanuts or cilantro" enterkeyhint="done" autocapitalize="off"></div>
      ${distinct('cuisine').length ? `<h4>Cuisine</h4><div class="chips wrap">${multi('cuisine', distinct('cuisine'))}</div>` : ''}
      <h4>Other</h4><div class="chips wrap">${chip('Favorites only', { on: f.fav, a: 'fFav' })}</div>
      <button class="btn pri wide" data-a="close">Show ${plural(filtered().length, 'recipe')}</button>
    </div>`, { onClose: () => { persistFilters(); if (!location.hash || location.hash === '#/') renderHome(); } });
  if (keepTop) $('#sheet .sbody').scrollTop = keepTop;
  for (const key of ['have', 'without']) {
    const inp = $(`#${key}In`);
    const add = () => {
      const v = inp.value.trim().toLowerCase();
      if (v && !f[key].includes(v)) { f[key].push(v); persistFilters(); openFilters(); setTimeout(() => $(`#${key}In`)?.focus(), 30); }
      else inp.value = '';
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } });
    inp.addEventListener('blur', () => { if (inp.value.trim()) add(); });
  }
}

function openAdd(prefillUrl = '') {
  const hasKey = !!getKey();
  sheet(`
    <div class="shead"><span></span><h2>Add a recipe</h2><button class="tbtn" data-a="close">Cancel</button></div>
    <div class="sbody">
      <div class="addopt">
        <div class="ao-h">${icon('link')}<div><b>From a link</b><p>Paste the recipe page’s address. It usually takes under a minute.</p></div></div>
        <form id="importForm" class="linkrow">
          <input id="importUrl" type="url" inputmode="url" placeholder="https://…" value="${esc(prefillUrl)}" autocapitalize="off" autocorrect="off" required ${hasKey ? 'autofocus' : ''}>
          <button type="button" class="btn sm" data-a="paste">Paste</button>
        </form>
        <button class="btn pri wide" data-a="import">Import recipe</button>
      </div>
      <div class="or"><span>or</span></div>
      <button class="addopt row" data-a="manual">
        <div class="ao-h">${icon('pen')}<div><b>Type it in</b><p>For family recipes, cookbooks, or a page that won’t import.</p></div></div>
      </button>
      ${hasKey ? '' : `<p class="warn">This phone can’t save yet. <button class="linkish" data-a="settings">Add a GitHub key</button> first.</p>`}
    </div>`);
  $('#importForm').addEventListener('submit', e => { e.preventDefault(); doImport(); });
}

async function doImport() {
  const raw = $('#importUrl')?.value.trim() || '';
  const url = safeUrl(raw.startsWith('http') ? raw : (raw ? `https://${raw}` : ''));
  if (!url) { toast('Paste a link that starts with https://'); return; }
  if (!getKey()) { openSettings('To import, this phone needs a GitHub key first.'); return; }
  const clean = u => u.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
  const dupe = recipes().find(r => r.source?.url && clean(r.source.url) === clean(url));
  if (dupe) { closeSheet(); toast('Already in your recipes'); location.hash = `#/r/${encodeURIComponent(dupe.id)}`; return; }

  const requestId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const steps = ['Sending the link', 'Reading the recipe page', 'Saving it to your recipes'];
  let stage = 0, cancelled = false;
  const paint = (err = '', reason = '') => {
    $('#sheet .panel').innerHTML = `<div class="grab"></div>
      <div class="shead"><span></span><h2>Importing</h2><button class="tbtn" data-a="close">${err ? 'Close' : 'Hide'}</button></div>
      <div class="sbody">
        <p class="impurl">${esc(hostOf(url))}</p>
        <ol class="progress">${steps.map((s, i) => `<li class="${err && i === stage ? 'err' : i < stage ? 'done' : i === stage ? 'now' : ''}">
          <span class="dot">${i < stage ? icon('check') : err && i === stage ? icon('close') : ''}</span>${s}</li>`).join('')}</ol>
        ${err ? `<div class="errbox"><b>${esc(err)}</b>${reason ? `<p>${esc(reason)}</p>` : ''}</div>
          <button class="btn pri wide" data-a="manualFrom" data-v="${esc(url)}">Type it in instead</button>
          <button class="btn wide" data-a="retryImport" data-v="${esc(url)}">Try again</button>` : `<p class="hint center">You can close this. The recipe shows up on both phones when it’s done.</p>`}
      </div>`;
  };
  $('#sheet')._onClose = () => { cancelled = true; };
  paint();
  try {
    await startImport({ url, addedBy: myName(), requestId });
  } catch (e) { paint('Couldn’t start the import', e.message); return; }
  stage = 1; paint();

  const started = Date.now();
  let run = null;
  while (Date.now() - started < 4 * 60 * 1000) {
    await new Promise(res => setTimeout(res, run ? 4000 : 2500));
    try { run = await findImportRun(requestId); } catch { continue; }
    if (!run || run.status !== 'completed') continue;
    if (run.conclusion === 'success') {
      stage = 2; if (!cancelled) paint();
      await sync({ quiet: true });
      const rec = recipes().find(r => r.importRequest === requestId) || recipes().find(r => r.source?.url && clean(r.source.url) === clean(url));
      if (cancelled) { toast(rec ? `Added ${rec.title}` : 'Import finished'); return; }
      closeSheet();
      if (rec) { toast('Recipe added'); location.hash = `#/r/${encodeURIComponent(rec.id)}`; }
      else toast('Import finished');
      return;
    }
    const reason = await importFailureReason(run);
    if (cancelled) { toast('That link didn’t import. Try typing it in.'); return; }
    paint('That page didn’t import', reason || 'The site may block automated readers, or the page may not include recipe data.');
    return;
  }
  if (!cancelled) paint('This is taking longer than usual', 'GitHub may be busy. The recipe will still appear if the import finishes.');
}

function openSettings(note = '') {
  const key = getKey();
  sheet(`
    <div class="shead"><span></span><h2>Settings</h2><button class="tbtn" data-a="close">Done</button></div>
    <div class="sbody">
      ${note ? `<p class="warn">${esc(note)}</p>` : ''}
      <h4>Appearance</h4>
      <div class="seg" role="radiogroup" aria-label="Appearance">${THEMES.map(([v, l]) => `<button role="radio" aria-checked="${themePref() === v}" class="${themePref() === v ? 'on' : ''}" data-a="theme" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="d">Automatic follows your phone’s setting. The moon button on the home screen switches too.</p>
      <h4>Your name</h4>
      <div class="fr"><input id="nameIn" value="${esc(myName())}" placeholder="Shown on recipes you add" autocomplete="given-name"></div>
      <h4>Sync with GitHub</h4>
      <p class="d">${key ? 'This phone can view and save recipes. Both phones share the same list.' : 'Without a key this phone can view and search, but can’t save or import. Each phone needs its own key.'}</p>
      ${key ? `<div class="keyrow"><span class="okpill">${icon('check')} Key saved on this phone</span><button class="linkish danger" data-a="clearKey">Remove</button></div>` : `
      <ol class="ghsteps">
        <li>On GitHub, open Settings, then Developer settings, then Fine-grained tokens, and tap Generate new token.</li>
        <li>Name it “Clifford Kitchen” and pick an expiration.</li>
        <li>Under Repository access, choose Only select repositories and pick <b>${esc(GH.repo)}</b>.</li>
        <li>Under Permissions, set <b>Contents</b> to Read and write and <b>Actions</b> to Read and write. Leave the rest as is.</li>
        <li>Generate it, copy it, and paste it below.</li>
      </ol>
      <div class="fr"><input id="keyIn" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-label="GitHub key"></div>
      <p class="d" id="keyMsg" role="status"></p>
      <button class="btn pri wide" data-a="saveKey">Save key</button>`}
      <h4>About</h4>
      <p class="d">Recipes are saved in the <a href="${esc(repoUrl())}" target="_blank" rel="noopener">${esc(GH.repo)}</a> repository on GitHub. Your key stays in this browser and is only sent to GitHub.</p>
      <button class="linkish" data-a="diffInfo">How difficulty is estimated</button>
      <button class="btn wide" data-a="refresh">${icon('refresh')} Refresh recipes</button>
    </div>`, {
    onClose: () => {
      const n = $('#nameIn')?.value.trim();
      if (n != null) localStorage.setItem(LS.name, n);
    }
  });
}
async function saveKeyFromSheet() {
  const k = $('#keyIn').value.trim();
  const msg = $('#keyMsg');
  if (!k) { msg.textContent = 'Paste the key first.'; return; }
  msg.textContent = 'Checking the key…';
  try {
    await checkKey(k);
    setKey(k);
    const n = $('#nameIn')?.value.trim(); if (n != null) localStorage.setItem(LS.name, n);
    toast('Key saved');
    openSettings();
    sync({ quiet: true });
  } catch (e) { msg.textContent = e.message; }
}

function openMadeLog(id) {
  const r = byId(id); if (!r) return;
  const dates = cookDates(r);
  const today = new Date(); today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  sheet(`
    <div class="shead"><span></span><h2>Times we made it</h2><button class="tbtn" data-a="close">Done</button></div>
    <div class="sbody">
      <p class="d center">${esc(r.title)}</p>
      ${dates.length ? `<ul class="loglist">${dates.map(d => `<li><span>${esc(new Date(d).toLocaleDateString(undefined, { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' }))}</span><small>${esc(agoText(d))}</small>
          <button class="linkish danger" data-a="unlog" data-v="${esc(r.id)}|${esc(d)}" aria-label="Remove this date">Remove</button></li>`).join('')}</ul>`
        : `<p class="d center">Nothing logged yet.</p>`}
      ${cookCount(r) > dates.length ? `<p class="hint">${plural(cookCount(r) - dates.length, 'earlier time')} without a date.</p>` : ''}
      <h4>Add a day</h4>
      <div class="fr daterow"><input id="logDate" type="date" max="${today.toISOString().slice(0, 10)}" value="${today.toISOString().slice(0, 10)}" aria-label="Day we made it">
        <button class="btn pri sm" data-a="logDate" data-v="${esc(r.id)}">Add</button></div>
    </div>`);
}
async function logCook(id, iso) {
  const r = byId(id); if (!r) return false;
  return save(d => {
    const x = d.recipes.find(y => y.id === id); if (!x) return false;
    const dates = [iso, ...cookDates(x)].sort((a, b) => String(b).localeCompare(String(a))).slice(0, 200);
    x.cooked = { count: cookCount(x) + 1, last: dates[0], dates };
  }, `Made ${r.title}`, isToday(iso) ? 'Logged for today' : `Logged ${new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`);
}
async function unlogCook(id, iso) {
  const r = byId(id); if (!r) return false;
  return save(d => {
    const x = d.recipes.find(y => y.id === id); if (!x) return false;
    const all = cookDates(x); const i = all.indexOf(iso); if (i < 0) return false;
    all.splice(i, 1);
    x.cooked = { count: Math.max(0, cookCount(x) - 1), last: all[0] || null, dates: all };
  }, `Unlog ${r.title}`, 'Removed');
}

const TIMER_PRESETS = [1, 2, 3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60, 90];
function openTimerSheet(id) {
  const r = byId(id);
  sheet(`
    <div class="shead"><span></span><h2>Timer</h2><button class="tbtn" data-a="close">Cancel</button></div>
    <div class="sbody">
      <p class="d">Tap a time to start. You can also tap any time written in the steps.</p>
      <div class="presets">${TIMER_PRESETS.map(m => `<button class="preset" data-a="quickTimer" data-v="${m * 60}|${esc(r?.id || '')}"><b>${m < 60 ? m : m / 60}</b><span>${m < 60 ? 'min' : m === 60 ? 'hour' : 'hours'}</span></button>`).join('')}</div>
      <h4>Other</h4>
      <form class="fr daterow" id="customTimer"><input id="tMin" type="number" inputmode="decimal" min="0" step="any" placeholder="Minutes" aria-label="Minutes">
        <button class="btn pri sm" type="submit">Start</button></form>
    </div>`);
  $('#customTimer').addEventListener('submit', e => {
    e.preventDefault();
    const m = parseFloat($('#tMin').value);
    if (!(m > 0)) { toast('Type the minutes first'); return; }
    actions.quickTimer(`${Math.round(m * 60)}|${r?.id || ''}`);
  });
}
function timerStarted(sec, extra = '') { haptic(); toast(`Timer set for ${formatSeconds(sec)}${extra}`); }

function diffInfo() {
  sheet(`
    <div class="shead"><span></span><h2>Difficulty</h2><button class="tbtn" data-a="close">Done</button></div>
    <div class="sbody">
      <p class="d">When a recipe doesn’t say how hard it is, the app scores it. You can always set it yourself in Edit.</p>
      <table class="scoretab">
        <tr><th>Total time</th><td>30 min or less 0 · 1 hr 1 · 2 hr 2 · longer 3</td></tr>
        <tr><th>Ingredients</th><td>Up to 10 0 · up to 18 1 · more 2</td></tr>
        <tr><th>Steps</th><td>Up to 6 0 · up to 10 1 · more 2</td></tr>
        <tr><th>Techniques</th><td>+1 for each one that takes practice, like deep frying, kneading or tempering (up to 2)</td></tr>
      </table>
      <p class="d"><b>Easy</b> is 0 to 2 points, <b>Medium</b> 3 to 4, and <b>Hard</b> 5 or more.</p>
    </div>`);
}

// ---------- actions ----------
// ---------- cook mode: one big step at a time, hands-free ----------
let cookCameFromRecipe = false, pendingRead = false, heard = '', heardT = 0, cookWakeBusy = false;
let heardRaw = '', heardRawT = 0, heardDraw = 0, reading = false;
const listener = createListener({
  onCommand: cmd => onVoice(cmd),
  onStatus: st => {
    if (pendingRead && st !== 'starting') { pendingRead = false; readStep(); }
    drawVoice();
  },
  // Show what the microphone picks up, so it's easy to tell whether it hears anything at all.
  onHeard: text => {
    heardRaw = text.split(/\s+/).slice(-5).join(' ');
    clearTimeout(heardRawT); heardRawT = setTimeout(() => { heardRaw = ''; drawVoice(); }, 3500);
    if (!heardDraw) heardDraw = requestAnimationFrame(() => { heardDraw = 0; drawVoice(); });
  }
});
const voicePref = () => localStorage.getItem(LS.cookVoice) !== '0';
const speakOn = () => speechSupported && localStorage.getItem(LS.cookSpeak) !== '0';

function cookSteps(r) {
  const out = []; let n = 0;
  (r?.stepGroups || []).forEach((g, gi) => (g.steps || []).forEach((text, si) =>
    out.push({ text, group: g.name || '', n: ++n, key: `${gi}.${si}` })));
  return out;
}
function firstOpenStep(r) {
  const done = state.doneSteps[r.id];
  const i = cookSteps(r).findIndex(s => !done?.has(s.key));
  return i < 0 ? 0 : i;
}

/** Starts from a tap, so the browser can ask for the microphone and let the page talk. */
function startCook(id) {
  const r = byId(id); if (!r) return;
  state.cook = { id, i: firstOpenStep(r), fresh: true };
  if (speakOn()) primeSpeech();
  if (voiceSupported && voicePref()) listener.start();
  cookCameFromRecipe = location.hash.startsWith('#/r/');
  location.hash = `#/cook/${encodeURIComponent(id)}`;
}

function endCook() {
  listener.stop(); hush(); holdCookWake(false);
  pendingRead = false; heard = ''; heardRaw = ''; reading = false; state.cook = null;
  document.body.classList.remove('cooking');
}

function renderCook(id) {
  const r = byId(id);
  if (!r) { renderRecipe(id); return; }
  const steps = cookSteps(r);
  if (!steps.length) { location.replace(`#/r/${encodeURIComponent(id)}`); return; }
  if (!state.cook || state.cook.id !== id) state.cook = { id, i: firstOpenStep(r), fresh: true };
  state.checked[id] = state.checked[id] || new Set();
  state.doneSteps[id] = state.doneSteps[id] || new Set();
  const c = state.cook;
  c.i = Math.min(Math.max(0, c.i), steps.length - 1);
  const s = steps[c.i], nx = steps[c.i + 1];
  $('#view').innerHTML = `
    <section class="cook" aria-label="Cook mode">
      <header class="ck-top">
        <button class="ck-x" data-a="cookExit" aria-label="Leave cook mode">${icon('close')}</button>
        <div class="ck-title"><b>${esc(r.title)}</b><span>Step ${s.n} of ${steps.length}${s.group ? ` · ${esc(s.group)}` : ''}</span></div>
        <button class="ck-ib" data-a="cookIngs">${icon('list')}<span>Ingredients</span></button>
      </header>
      <div class="ck-bar" aria-hidden="true"><i style="width:${((c.i + 1) / steps.length) * 100}%"></i></div>
      <div class="ck-main" id="ckMain">
        <p class="ck-step" id="ckStep" aria-live="polite">${stepWithTimers(s.text, s.n)}</p>
        <p class="ck-next">${nx ? `<span>Next${nx.group && nx.group !== s.group ? ` · ${esc(nx.group)}` : ''}</span>${esc(nx.text)}` : '<span>Last step</span>Say “next” or tap Done when you’re finished.'}</p>
      </div>
      <div class="ck-voice" id="ckVoice"></div>
      <nav class="ck-nav">
        <button class="ck-btn" data-a="cookPrev"${c.i === 0 ? ' disabled' : ''}>${icon('back')}<span>Back</span></button>
        <button class="ck-btn sq" data-a="cookRepeat" aria-label="Read this step aloud">${icon('speaker')}</button>
        <button class="ck-btn pri" data-a="cookNext">${nx ? `<span>Next</span>${icon('fwd')}` : `${icon('check')}<span>Done</span>`}</button>
      </nav>
    </section>`;
  drawVoice();
  holdCookWake(true);
  const main = $('#ckMain'); let sx = 0, sy = 0;
  main.addEventListener('touchstart', e => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  main.addEventListener('touchend', e => {
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 60) (dx < 0 ? cookNext : cookPrev)();
  }, { passive: true });
  if (c.fresh) {
    c.fresh = false;
    if (listener.status === 'starting') pendingRead = true; // wait for the microphone question first
    else readStep();
  }
}

function cookGo(delta) {
  const c = state.cook; if (!c) return;
  const steps = cookSteps(byId(c.id)); const to = c.i + delta;
  if (delta > 0 && steps[c.i]) state.doneSteps[c.id]?.add(steps[c.i].key);
  if (to >= steps.length) { finishCook(); return; }
  if (to < 0) return;
  if (delta < 0) state.doneSteps[c.id]?.delete(steps[to].key);
  c.i = to; haptic();
  renderCook(c.id);
  readStep();
}
function cookNext() { cookGo(1); }
function cookPrev() {
  if (!state.cook) return;
  if (state.cook.i === 0) { toast('This is the first step'); readStep(); return; }
  cookGo(-1);
}
function finishCook() {
  const r = byId(state.cook.id);
  hush();
  toast(isToday(cookDates(r)[0]) ? 'That’s every step. Enjoy!' : 'That’s every step. Tap “We made this” to log it.');
  actions.cookExit();
}

/** Reads the current step. Without force, only when reading aloud is on. */
function readStep(force = false) {
  const c = state.cook; if (!c) return;
  const s = cookSteps(byId(c.id))[c.i]; if (!s) return;
  const el = $('#ckStep'); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  if (!speechSupported) { if (force) toast('This browser can’t read aloud.'); return; }
  if (!force && !speakOn()) return;
  // Keep listening while it talks, but ignore what's heard, so it can't hear itself.
  // (Stopping and restarting the microphone without a tap fails on iPhone and iPad.)
  listener.deafen(true); reading = true;
  drawVoice();
  speak(`Step ${s.n}. ${s.text}`, latest => {
    if (!latest) return;
    reading = false;
    setTimeout(() => { if (!reading) listener.deafen(false); }, 350);
    drawVoice();
  });
}

function onVoice(cmd) {
  if (!state.cook) return;
  heard = cmd; clearTimeout(heardT);
  heardT = setTimeout(() => { heard = ''; drawVoice(); }, 2500);
  if (cmd === 'next') cookNext();
  else if (cmd === 'back') cookPrev();
  else if (cmd === 'repeat') readStep(true);
  else if (cmd === 'stop') {
    const n = silenceTimers(); hush(); reading = false; listener.deafen(false);
    toast(n ? `Stopped ${plural(n, 'timer')}` : 'Stopped');
  }
  drawVoice();
}

const home = standalone ? ' Voice can be unreliable from the Home Screen icon. If it keeps stopping, open the site in Safari instead.' : '';
const VOICE_TEXT = {
  listening: ['Listening. Say <b>next</b>, <b>back</b>, <b>repeat</b> or <b>stop</b>.', '<button class="vbtn" data-a="cookVoiceOff">Turn off</button>'],
  starting: ['Turning on the microphone… If Safari asks, tap Allow.', '<button class="vbtn" data-a="cookVoiceOff">Cancel</button>'],
  paused: ['Voice is paused.', '<button class="vbtn pri" data-a="cookVoiceOn">Restart voice</button>'],
  off: ['Voice commands are off.', '<button class="vbtn pri" data-a="cookVoiceOn">Turn on voice</button>'],
  stopped: ['Voice stopped listening. Tap to start it again.' + home, '<button class="vbtn pri" data-a="cookVoiceOn">Restart voice</button>'],
  blocked: ['The microphone is blocked. In Safari, tap <b>aA</b>, then Website Settings, set Microphone to Allow, then try again.', '<button class="vbtn pri" data-a="cookVoiceOn">Try again</button>'],
  nosiri: ['Speech recognition is turned off on this device. Turn on Siri in Settings, then try again.' + home, '<button class="vbtn pri" data-a="cookVoiceOn">Try again</button>'],
  nomic: ['No microphone was found.', '<button class="vbtn" data-a="cookVoiceOn">Try again</button>'],
  unsupported: [standalone ? 'Voice isn’t available from the Home Screen icon here. Open the site in Safari to use voice, or tap the buttons and swipe.' : 'Voice commands don’t work in this browser. Tap the buttons or swipe instead.', '']
};
function drawVoice() {
  const box = $('#ckVoice'); if (!box) return;
  const st = voiceSupported ? listener.status : 'unsupported';
  let [msg, btn] = VOICE_TEXT[st] || VOICE_TEXT.off;
  const live = st === 'listening' || st === 'starting';
  if (st === 'listening' && reading) msg = 'Reading the step aloud…';
  let line = '';
  if (heard) line = `<span class="heard">Heard “${esc(heard)}”</span>`;
  else if (live && heardRaw && !reading) line = `<span class="heard raw">Hearing “${esc(heardRaw)}”</span>`;
  const code = !live && st !== 'off' && st !== 'unsupported' && listener.error ? ` <small class="verr">(${esc(listener.error)})</small>` : '';
  const sp = speakOn();
  box.innerHTML = `<div class="vb ${st}${reading && st === 'listening' ? ' reading' : ''}"><span class="vdot">${icon(live ? 'mic' : 'micoff')}</span>
      <p>${line}${msg}${code}</p>${btn}</div>
    ${speechSupported ? `<button class="vspk${sp ? ' on' : ''}" data-a="cookSpeak" aria-pressed="${sp}">${icon('speaker')}<span>${sp ? 'Reading aloud' : 'Read aloud'}</span></button>` : ''}`;
}

function openCookIngredients() {
  const r = byId(state.cook?.id); if (!r) return;
  const base = r.servings || 0, sv = state.servings[r.id] || base, factor = base && sv ? sv / base : 1;
  const checked = state.checked[r.id] || (state.checked[r.id] = new Set());
  sheet(`
    <div class="shead"><span></span><h2>Ingredients</h2><button class="tbtn" data-a="close">Done</button></div>
    <div class="sbody ckings">
      ${base ? `<p class="d">For ${plural(sv, 'serving')}.</p>` : ''}
      ${(r.ingredientGroups || []).map((g, gi) => `
        ${g.name ? `<h3 class="grp">${esc(g.name)}</h3>` : ''}
        <ul class="ings">${(g.items || []).map((it, ii) => {
          const k = `${gi}.${ii}`;
          return `<li><button class="ing${checked.has(k) ? ' on' : ''}" data-a="ing" data-v="${k}" aria-pressed="${checked.has(k)}"><span class="box">${icon('check')}</span><span>${esc(scaleLine(it, factor))}</span></button></li>`;
        }).join('')}</ul>`).join('')}
    </div>`);
}

async function holdCookWake(on) {
  if (cookWakeBusy) return;
  cookWakeBusy = true;
  try {
    if (on && !state.cookWake && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      state.cookWake = await navigator.wakeLock.request('screen');
      state.cookWake.addEventListener('release', () => { state.cookWake = null; });
      if (!state.cook) { const w = state.cookWake; state.cookWake = null; w.release(); }
    } else if (!on && state.cookWake) { const w = state.cookWake; state.cookWake = null; await w.release(); }
  } catch { state.cookWake = null; }
  cookWakeBusy = false;
}

const actions = {
  back: () => (state.depth > 0 ? history.back() : (location.hash = '#/')),
  settings: () => openSettings(),
  add: () => openAdd(),
  close: () => closeSheet(),
  filters: () => openFilters(),
  clearQ: () => { state.q = ''; renderHome(); $('#q').focus(); },
  resetAll: () => { state.q = ''; state.filters = defaultFilters(); persistFilters(); renderHome(); },
  qtime: () => { state.filters.maxTime = state.filters.maxTime === 30 ? 0 : 30; persistFilters(); renderHome(); },
  qdiff: v => { toggleIn(state.filters.diff, v); persistFilters(); renderHome(); },
  qfav: () => { state.filters.fav = !state.filters.fav; persistFilters(); renderHome(); },
  rmHave: v => { remove(state.filters.have, v); persistFilters(); renderHome(); },
  rmWithout: v => { remove(state.filters.without, v); persistFilters(); renderHome(); },
  meal: v => { state.meal = v; localStorage.setItem(LS.meal, v); state.homeScroll = 0; renderHome(); },
  gotoMeal: v => { state.meal = v; localStorage.setItem(LS.meal, v); state.q = ''; state.homeScroll = 0; location.hash = ''; },
  mealPick: (v, el) => {
    const inp = $('[name=meals]'); const cur = inp.value.split(',').filter(Boolean);
    toggleIn(cur, v);
    if (!cur.length) { toast('Pick at least one'); return; }
    inp.value = MEALS.filter(m => cur.includes(m)).join(',');
    el.classList.toggle('on'); el.setAttribute('aria-pressed', el.classList.contains('on'));
  },
  themeFlip: () => { setTheme(isDark() ? 'light' : 'dark'); haptic(); },
  theme: v => { setTheme(v); openSettings(); },
  madeLog: v => openMadeLog(v),
  logDate: async v => {
    const val = $('#logDate')?.value; if (!val) return;
    const iso = new Date(`${val}T12:00:00`).toISOString();
    if (new Date(iso) > new Date(Date.now() + 864e5)) { toast('Pick today or an earlier day'); return; }
    if (await logCook(v, iso)) { openMadeLog(v); if (currentId() === v) renderRecipe(v, true); }
  },
  unlog: async v => {
    const [id, iso] = splitOnce(v);
    if (await unlogCook(id, iso)) { openMadeLog(id); if (currentId() === id) renderRecipe(id, true); }
  },
  stepTimer: v => {
    const [lo, hi, n] = v.split('|').map(Number); const r = byId(currentId());
    startTimer({ seconds: lo, label: `Step ${n}`, sub: r?.title || '', recipeId: r?.id || '' });
    timerStarted(lo, hi > lo ? `. The recipe says up to ${formatSeconds(hi)}.` : '');
  },
  timerSheet: v => openTimerSheet(v),
  quickTimer: v => {
    const [sec, id] = splitOnce(v); const r = id ? byId(id) : null;
    startTimer({ seconds: Number(sec), label: `${formatSeconds(Number(sec))} timer`, sub: r?.title || '', recipeId: r?.id || '' });
    closeSheet(); timerStarted(Number(sec));
  },
  rmCuisine: v => { remove(state.filters.cuisine, v); persistFilters(); renderHome(); },
  fToggle: v => { const [k, x] = splitOnce(v); toggleIn(state.filters[k], x); openFilters(); },
  fRemove: v => { const [k, x] = splitOnce(v); remove(state.filters[k], x); openFilters(); },
  fTime: v => { state.filters.maxTime = Number(v); openFilters(); },
  fFav: () => { state.filters.fav = !state.filters.fav; openFilters(); },
  fReset: () => { state.filters = defaultFilters(); openFilters(); },
  searchTag: v => { state.q = v; state.homeScroll = 0; location.hash = ''; },
  ing: (v, el) => { const s = state.checked[currentId()]; s.has(v) ? s.delete(v) : s.add(v); el.classList.toggle('on'); el.setAttribute('aria-pressed', s.has(v)); haptic(); },
  step: (v, el) => {
    const s = state.doneSteps[currentId()]; s.has(v) ? s.delete(v) : s.add(v); haptic();
    renderRecipe(currentId(), true);
  },
  serv: v => {
    const r = byId(currentId()); const cur = state.servings[r.id] || r.servings;
    state.servings[r.id] = Math.max(1, cur + Number(v)); renderRecipe(r.id, true);
  },
  servReset: () => { delete state.servings[currentId()]; renderRecipe(currentId(), true); },
  fav: async v => {
    const r = byId(v); const to = !r.favorite;
    const ok = await save(d => { const x = d.recipes.find(y => y.id === v); if (!x) return false; x.favorite = to; }, `${to ? 'Favorite' : 'Unfavorite'} ${r.title}`, to ? 'Added to favorites' : 'Removed from favorites');
    if (ok) renderRecipe(v, true);
  },
  cooked: async v => {
    if (await logCook(v, new Date().toISOString())) renderRecipe(v, true);
  },
  edit: v => { location.hash = `#/edit/${encodeURIComponent(v)}`; },
  saveEdit: v => saveEdit(v),
  delete: async v => {
    const r = byId(v);
    if (!confirm(`Delete “${r.title}” from both phones?`)) return;
    const ok = await save(d => { d.recipes = d.recipes.filter(x => x.id !== v); }, `Delete ${r.title}`, 'Recipe deleted');
    if (ok) location.replace('#/');
  },
  paste: async () => {
    try { const t = await navigator.clipboard.readText(); const m = t.match(/https?:\/\/\S+/); $('#importUrl').value = m ? m[0] : t.trim(); }
    catch { toast('Tap the box and paste the link'); $('#importUrl').focus(); }
  },
  import: () => doImport(),
  retryImport: v => { openAdd(v); doImport(); },
  manual: () => { closeSheet(); location.hash = '#/new'; },
  manualFrom: v => { closeSheet(); state.prefill = { url: v }; location.hash = '#/new'; },
  saveKey: () => saveKeyFromSheet(),
  clearKey: () => { if (confirm('Remove the GitHub key from this phone?')) { setKey(''); openSettings(); renderSync(); } },
  refresh: () => { closeSheet(); sync(); },
  diffInfo: () => diffInfo(),
  cook: v => startCook(v),
  cookExit: () => {
    const id = state.cook?.id;
    if (state.depth > 0 && cookCameFromRecipe) history.back();
    else location.hash = id ? `#/r/${encodeURIComponent(id)}` : '#/';
  },
  cookNext: () => cookNext(),
  cookPrev: () => cookPrev(),
  cookRepeat: () => { primeSpeech(); readStep(true); },
  cookIngs: () => openCookIngredients(),
  cookVoiceOn: () => { localStorage.setItem(LS.cookVoice, '1'); primeSpeech(); listener.start(); drawVoice(); },
  cookVoiceOff: () => { localStorage.setItem(LS.cookVoice, '0'); listener.stop(); drawVoice(); },
  cookSpeak: () => {
    const on = !speakOn(); localStorage.setItem(LS.cookSpeak, on ? '1' : '0');
    if (on) { primeSpeech(); readStep(true); } else { hush(); reading = false; listener.deafen(false); }
    drawVoice();
  }
};
function toggleIn(arr, v) { const i = arr.indexOf(v); i >= 0 ? arr.splice(i, 1) : arr.push(v); }
function remove(arr, v) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); }
function splitOnce(s) { const i = s.indexOf('|'); return [s.slice(0, i), s.slice(i + 1)]; }
const currentId = () => decodeURIComponent((location.hash.match(/^#\/(?:r|cook)\/(.+)$/) || [])[1] || '');

document.addEventListener('click', e => {
  // In cook mode, tapping a timer for this recipe shouldn't leave cook mode.
  const tl = e.target.closest('.tmr-info');
  if (tl && state.cook && tl.getAttribute('href') === `#/r/${encodeURIComponent(state.cook.id)}`) { e.preventDefault(); return; }
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (!fn) return;
  e.preventDefault();
  fn(el.dataset.v, el);
});
document.addEventListener('keydown', e => {
  if (state.cook && !$('#sheet').classList.contains('open') && !e.target.closest?.('input,textarea,select')) {
    if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); cookNext(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); cookPrev(); return; }
    if (e.key === 'Escape') { actions.cookExit(); return; }
  }
  if (e.key === 'Escape') closeSheet();
});

// ---------- routing ----------
let lastRoute = '';
function route(soft = false) {
  const h = location.hash || '#/';
  if (soft && (h.startsWith('#/edit') || h === '#/new')) { renderSync(); return; } // don't wipe a form being typed
  if (lastRoute === '#/' && h !== '#/') state.homeScroll = scrollY;
  lastRoute = h;
  let m;
  if (soft && h === '#/') state.homeScroll = scrollY;
  const cookM = h.match(/^#\/cook\/(.+)$/);
  if (!cookM && state.cook) endCook();
  document.body.classList.toggle('cooking', !!cookM);
  if (cookM) renderCook(decodeURIComponent(cookM[1]), soft);
  else if ((m = h.match(/^#\/r\/(.+)$/))) renderRecipe(decodeURIComponent(m[1]), soft);
  else if ((m = h.match(/^#\/edit\/(.+)$/))) renderEdit(decodeURIComponent(m[1]));
  else if (h === '#/new') { renderEdit('', state.prefill || {}); state.prefill = null; }
  else renderHome();
}
window.addEventListener('hashchange', () => {
  state.depth = (location.hash || '#/') === '#/' ? 0 : (state.depth || 0) + 1;
  closeSheet(); route();
});
window.addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 30), { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (Date.now() - state.lastSync > 60000) sync({ quiet: true });
    if ($('#wake')?.checked && !state.wake) toggleWake(true);
    if (state.cook) { holdCookWake(true); if (listener.on) listener.resume(); }
  } else if (state.cook && listener.on) listener.pause();
});

// A link shared into the app (for an iPhone Shortcut): …/?add=https://site/recipe
const shared = new URLSearchParams(location.search).get('add');
if (shared) history.replaceState(null, '', location.pathname + location.hash);

applyTheme();
initTimers($('#timers'), { changed: () => document.body.style.setProperty('--tray', `${$('#timers').offsetHeight}px`) });
setBaseTitle(BRAND);
route();
sync({ quiet: recipes().length > 0 });
if (shared && safeUrl(shared)) setTimeout(() => openAdd(shared), 300);
