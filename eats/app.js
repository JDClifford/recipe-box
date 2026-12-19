// Asheville Eats: where John and Breez eat next, and how each of them liked it.
// The shared list lives in eats/data.json in the recipe-box repo. Each phone saves straight
// to that file through the GitHub API with the same key The Clifford Kitchen uses.

const GH = { owner: 'JDClifford', repo: 'recipe-box', branch: 'main', path: 'eats/data.json' };
const KEY = 'rb.key', ME = 'eats.me', THEME = 'rb.theme';
const PEOPLE = { john: 'John', breez: 'Breez' };

const SCALE = [
  { v: 1, label: 'Hard pass', sub: 'I wouldn’t go back', c: 'var(--r1)', icon: 'x' },
  { v: 2, label: 'One and done', sub: 'Glad I tried it, once was enough', c: 'var(--r2)', icon: 'check' },
  { v: 3, label: 'I’d go back', sub: 'Happy to return sometime', c: 'var(--r3)', icon: 'back' },
  { v: 4, label: 'Can’t wait', sub: 'A treat I’m already itching to repeat', c: 'var(--r4)', icon: 'heart' },
  { v: 5, label: 'Hall of fame', sub: 'One of my all-time favorites', c: 'var(--r5)', icon: 'trophy' }
];
const AREAS = ['Downtown', 'South Slope', 'River Arts District', 'West Asheville', 'North Asheville', 'East Asheville', 'Biltmore Village', 'South Asheville', 'Weaverville'];
const RES = {
  resy: { label: 'Resy', book: 'Book on Resy' },
  opentable: { label: 'OpenTable', book: 'Book on OpenTable' },
  tock: { label: 'Tock', book: 'Book on Tock' },
  sevenrooms: { label: 'SevenRooms', book: 'Book on SevenRooms' },
  site: { label: 'Books online', book: 'Book a table' },
  phone: { label: 'Call to book', book: '' },
  walkin: { label: 'Walk-in', book: '' }
};
const VIBES = ['Date night', 'Patio', 'Cocktails', 'Vegetarian-friendly', 'Local favorite', 'Casual', 'Late night', 'Kid-friendly', 'James Beard', 'Tasting menu'];
const MEALS = ['brunch', 'lunch', 'dinner'];

const ICON = {
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  back: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  heart: '<path d="M19.5 12.6 12 20l-7.5-7.4A4.9 4.9 0 0 1 12 6a4.9 4.9 0 0 1 7.5 6.6Z"/>',
  loop: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
  map: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  alert: '<path d="M12 3 2 20h20L12 3Z"/><path d="M12 10v4M12 17.5v.01"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'
};
const svg = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = u => (/^https:\/\/[^\s"'<>]+$/i.test(u || '') ? u : '');
const $ = s => document.querySelector(s);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const fmtDate = s => { const [y, m, d] = s.split('-').map(Number); const dt = new Date(y, m - 1, d); return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: y === new Date().getFullYear() ? undefined : 'numeric' }); };
const hue = s => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };

/* ---------- storage ---------- */
const getKey = () => localStorage.getItem(KEY) || '';
const setKey = k => (k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY));
const getMe = () => localStorage.getItem(ME) || '';

class GhError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(path, { method = 'GET', body, raw = false, key = getKey(), auth = true } = {}) {
  const headers = { Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (auth && key) headers.Authorization = 'Bearer ' + key;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch(`https://api.github.com/repos/${GH.owner}/${GH.repo}${path}`, { method, headers, cache: 'no-store', body: body ? JSON.stringify(body) : undefined }); }
  catch { throw new GhError(0, 'Can’t reach GitHub. Check the connection.'); }
  if (!res.ok) {
    let msg = ''; try { msg = (await res.json()).message || ''; } catch {}
    if (res.status === 401) throw new GhError(401, 'GitHub didn’t accept the key. Add a new one in Settings.');
    if (res.status === 403 && /rate limit/i.test(msg)) throw new GhError(403, 'GitHub is limiting requests for a bit. Try again in a few minutes.');
    if (res.status === 403) throw new GhError(403, 'The key can’t save here. It needs Contents: Read and write on recipe-box.');
    if (res.status === 404) throw new GhError(404, 'GitHub couldn’t find the list. Check that the key can see recipe-box.');
    if (res.status === 409 || res.status === 422) throw new GhError(409, 'Someone else saved at the same moment.');
    throw new GhError(res.status, msg || `GitHub answered ${res.status}.`);
  }
  return raw ? res.text() : res.json();
}
const b64ToText = b64 => { const bin = atob(b64.replace(/\s/g, '')); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new TextDecoder().decode(u); };
const textToB64 = t => { const u = new TextEncoder().encode(t); let bin = ''; for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(bin); };

async function loadRemote() {
  if (getKey()) {
    const f = await api(`/contents/${GH.path}?ref=${GH.branch}`);
    const text = f.content ? b64ToText(f.content) : await api(`/contents/${GH.path}?ref=${GH.branch}`, { raw: true });
    return { data: JSON.parse(text), sha: f.sha };
  }
  try { return { data: JSON.parse(await api(`/contents/${GH.path}?ref=${GH.branch}`, { raw: true, auth: false })), sha: null }; }
  catch {
    const r = await fetch(`data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new GhError(r.status, 'Couldn’t load the list.');
    return { data: await r.json(), sha: null };
  }
}
async function mutate(change, message) {
  if (!getKey()) throw new GhError(401, 'Add your GitHub key in Settings to save.');
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, sha } = await loadRemote();
    norm(data);
    if (change(data) === false) return data;
    try {
      await api(`/contents/${GH.path}`, { method: 'PUT', body: { message, content: textToB64(JSON.stringify(data, null, 1) + '\n'), sha, branch: GH.branch } });
      return data;
    } catch (e) { if (e.status === 409 && attempt < 3) continue; throw e; }
  }
}

/* ---------- state ---------- */
let db = null;
const ui = { tab: 'try', q: '', areas: new Set(), prices: new Set(), meals: new Set(), vibes: new Set(), book: '', sort: 'name' };
const norm = d => { d.places ||= []; d.visits ||= {}; d.want ||= []; return d; };
const CACHE = 'eats.cache';

function setSync(s) { const el = $('#sync'); if (el) el.className = s; }
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }

async function refresh(quiet) {
  setSync('busy');
  try {
    const { data } = await loadRemote();
    db = norm(data);
    localStorage.setItem(CACHE, JSON.stringify(db));
    setSync(getKey() ? 'ok' : '');
    render();
    if (openId && $('#sheet').dataset.kind === 'place') openPlace(openId, true);
  } catch (e) {
    setSync('err');
    if (!quiet) toast(e.message);
  }
}

// Applies a change here at once, then saves it to the shared file.
async function save(change, message) {
  change(db); render();
  localStorage.setItem(CACHE, JSON.stringify(db));
  setSync('busy');
  try {
    const fresh = await mutate(change, message);
    if (fresh) { db = fresh; localStorage.setItem(CACHE, JSON.stringify(db)); }
    setSync('ok'); render();
    return true;
  } catch (e) {
    setSync('err');
    toast(e.status === 401 && !getKey() ? 'Add your GitHub key in Settings so it saves for both of you.' : e.message, 4000);
    if (e.status === 401 && !getKey()) setTimeout(openSettings, 600);
    await refresh(true);
    return false;
  }
}

/* ---------- helpers ---------- */
const visit = id => db.visits[id];
const been = id => { const v = visit(id); return !!(v && ((v.dates && v.dates.length) || v.john || v.breez)); };
const wanted = id => db.want.includes(id);
const score = id => { const v = visit(id) || {}; const a = v.john?.r, b = v.breez?.r; if (a && b) return (a + b) / 2; return a || b || 0; };
const lastDate = id => { const d = visit(id)?.dates || []; return d.length ? d.slice().sort().at(-1) : ''; };
const scaleOf = v => SCALE.find(s => s.v === v);
const priceHtml = p => `<span class="price">${'$'.repeat(p)}<i>${'$'.repeat(4 - p)}</i></span>`;

function resBadge(p) {
  if (p.res === 'resy') return `<span class="badge resy">Resy</span>`;
  if (['opentable', 'tock', 'sevenrooms', 'site'].includes(p.res)) return `<span class="badge book">${esc(RES[p.res].label)}</span>`;
  return `<span class="badge">${esc(RES[p.res]?.label || 'Walk-in')}</span>`;
}
function rPill(person, r) {
  const s = scaleOf(r);
  const ini = PEOPLE[person][0];
  if (!s) return `<span class="rpill none"><span class="who">${ini}</span>Not rated</span>`;
  return `<span class="rpill" style="--c:${s.c}"><span class="who">${ini}</span>${esc(s.label)}</span>`;
}

function filtered(tabOverride) {
  const tab = tabOverride || ui.tab;
  const q = ui.q.trim().toLowerCase();
  let list = db.places.filter(p => !p.hidden);
  if (tab === 'try') list = list.filter(p => !been(p.id));
  if (tab === 'want') list = list.filter(p => wanted(p.id));
  if (tab === 'been') list = list.filter(p => been(p.id));
  if (q) list = list.filter(p => [p.name, p.cuisine, p.area, p.blurb, p.address, ...(p.tags || [])].join(' ').toLowerCase().includes(q));
  if (ui.areas.size) list = list.filter(p => ui.areas.has(p.area));
  if (ui.prices.size) list = list.filter(p => ui.prices.has(p.price));
  if (ui.meals.size) list = list.filter(p => (p.meals || []).some(m => ui.meals.has(m)));
  if (ui.vibes.size) list = list.filter(p => [...ui.vibes].every(v => (p.tags || []).includes(v)));
  if (ui.book === 'resy') list = list.filter(p => p.res === 'resy');
  if (ui.book === 'online') list = list.filter(p => ['resy', 'opentable', 'tock', 'sevenrooms', 'site'].includes(p.res));
  if (ui.book === 'walkin') list = list.filter(p => p.res === 'walkin');
  return list;
}
function sorted(list) {
  const s = ui.tab === 'been' && ui.sort === 'name' ? 'fav' : ui.sort;
  const by = {
    name: (a, b) => a.name.localeCompare(b.name),
    cheap: (a, b) => a.price - b.price || a.name.localeCompare(b.name),
    fancy: (a, b) => b.price - a.price || a.name.localeCompare(b.name),
    area: (a, b) => AREAS.indexOf(a.area) - AREAS.indexOf(b.area) || a.name.localeCompare(b.name),
    fav: (a, b) => score(b.id) - score(a.id) || lastDate(b.id).localeCompare(lastDate(a.id)),
    recent: (a, b) => lastDate(b.id).localeCompare(lastDate(a.id)),
    newest: (a, b) => (b.added || '').localeCompare(a.added || '') || a.name.localeCompare(b.name)
  }[s] || ((a, b) => a.name.localeCompare(b.name));
  return list.slice().sort(by);
}
const filterCount = () => ui.areas.size + ui.prices.size + ui.meals.size + ui.vibes.size + (ui.book ? 1 : 0);

/* ---------- logos ----------
   Each restaurant's own site icon, loaded in the browser: first its apple-touch-icon,
   then the icon Google keeps for the site. Anything too small to look sharp falls back
   to the initial badge. Results are remembered per site so the list doesn't flicker. */
const LOGO_KEY = 'eats.logos';
const logoCache = (() => { try { return JSON.parse(localStorage.getItem(LOGO_KEY) || '{}'); } catch { return {}; } })();
const hostOf = p => { try { return new URL(p.site).hostname; } catch { return ''; } };
const logoSteps = h => [`https://${h}/apple-touch-icon.png`, `https://www.google.com/s2/favicons?domain=${encodeURIComponent(h)}&sz=128`];
const MIN_PX = [96, 64];
function monoHtml(p, extra = '') {
  const h = hostOf(p);
  const ini = esc(p.name.replace(/^The /, '')[0]);
  const cached = h ? logoCache[h] : '';
  let img = '';
  if (h && cached !== '') {
    const src = cached || logoSteps(h)[0];
    img = `<img class="logo${cached ? ' ok' : ''}" alt="" referrerpolicy="no-referrer" data-host="${esc(h)}" data-step="${cached ? 'c' : 0}" src="${esc(src)}">`;
  }
  return `<div class="mono ${extra}" style="--h:${hue(p.cuisine)}"><span>${ini}</span>${img}</div>`;
}
function saveLogo(h, v) { logoCache[h] = v; try { localStorage.setItem(LOGO_KEY, JSON.stringify(logoCache)); } catch {} }
function logoNext(img) {
  const h = img.dataset.host; const st = img.dataset.step;
  const n = st === 'c' ? 0 : Number(st) + 1;
  if (st === 'c') { delete logoCache[h]; }
  const steps = logoSteps(h);
  if (n >= steps.length) { img.remove(); saveLogo(h, ''); document.querySelectorAll(`img.logo[data-host="${CSS.escape(h)}"]`).forEach(x => x.remove()); return; }
  img.dataset.step = n; img.src = steps[n];
}
document.addEventListener('load', e => {
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.classList.contains('logo')) return;
  const st = img.dataset.step; const min = st === 'c' ? 48 : MIN_PX[Number(st)];
  if (img.naturalWidth < min) { logoNext(img); return; }
  img.classList.add('ok'); if (st !== 'c') saveLogo(img.dataset.host, img.src);
}, true);
document.addEventListener('error', e => { const img = e.target; if (img instanceof HTMLImageElement && img.classList.contains('logo')) logoNext(img); }, true);

/* ---------- render ---------- */
function rowHtml(p) {
  const v = visit(p.id) || {};
  const b = been(p.id);
  const ratings = b ? `<div class="tags">${rPill('john', v.john?.r)}${rPill('breez', v.breez?.r)}</div>` : '';
  const wantMark = wanted(p.id) ? `<span class="heart on">${svg('heart', 'i sm')}</span>` : '';
  return `<button class="row" data-open="${esc(p.id)}">
    ${monoHtml(p)}
    <div class="rb">
      <h3>${esc(p.name)}</h3>
      <p class="meta">${esc(p.cuisine)} · ${esc(p.area)}</p>
      ${b ? ratings : `<p class="bl">${esc(p.blurb)}</p>`}
      <div class="tags">${priceHtml(p.price)}${resBadge(p)}${p.check ? '<span class="badge warn">Check hours</span>' : ''}${wantMark}</div>
    </div></button>`;
}

function render() {
  if (!db) return;
  const live = db.places.filter(p => !p.hidden);
  const nBeen = live.filter(p => been(p.id)).length;
  const nWant = live.filter(p => wanted(p.id) && !been(p.id)).length;
  const list = sorted(filtered());
  const fc = filterCount();
  const me = getMe();
  const view = $('#view');
  const keepSearchFocus = document.activeElement?.id === 'q';
  const quick = [
    ['book', 'resy', 'Resy'], ['meal', 'brunch', 'Brunch'], ['vibe', 'Date night', 'Date night'], ['price', 1, 'Cheap eats'], ['vibe', 'Patio', 'Patio'], ['book', 'online', 'Book online'], ['vibe', 'Vegetarian-friendly', 'Vegetarian']
  ];
  const isOn = ([k, v]) => k === 'book' ? ui.book === v : k === 'meal' ? ui.meals.has(v) : k === 'vibe' ? ui.vibes.has(v) : ui.prices.has(v);
  const emptyMsg = ui.tab === 'been'
    ? ['Nowhere yet', 'Open a place and tap “We went” after you eat there. Each of you can rate it.']
    : ui.tab === 'want'
      ? ['Nothing saved yet', 'Tap the heart on a place you both want to try.']
      : ['Nothing matches', 'Try fewer filters.'];
  view.innerHTML = `
    <div class="hello">
      <h1>Asheville Eats</h1>
      <p>${me ? `Hi ${esc(PEOPLE[me])}. ` : ''}${live.length - nBeen} to try · ${nBeen} been${nBeen ? '' : ' so far'}</p>
    </div>
    <div class="seg" role="tablist">
      <button data-tab="try" class="${ui.tab === 'try' ? 'on' : ''}">To try <b>${live.length - nBeen}</b></button>
      <button data-tab="want" class="${ui.tab === 'want' ? 'on' : ''}">Want <b>${nWant}</b></button>
      <button data-tab="been" class="${ui.tab === 'been' ? 'on' : ''}">Been <b>${nBeen}</b></button>
    </div>
    <label class="search">${svg('search')}<input id="q" type="search" placeholder="Name, food, neighborhood" value="${esc(ui.q)}" autocomplete="off" enterkeyhint="search"><button class="clear ${ui.q ? 'on' : ''}" data-act="clearq" aria-label="Clear">${svg('x')}</button></label>
    <div class="chips">
      <button class="chip ${fc ? 'on' : ''}" data-act="filters">${svg('sliders', 'i sm')}Filters${fc ? ` <span class="n">${fc}</span>` : ''}</button>
      <button class="chip ${ui.areas.size ? 'on' : ''}" data-act="areas">${ui.areas.size === 1 ? esc([...ui.areas][0]) : ui.areas.size ? `${ui.areas.size} areas` : 'Any area'} ${svg('chev', 'i sm')}</button>
      ${quick.map(q => `<button class="chip ${isOn(q) ? 'on' : ''}" data-quick="${q[0]}|${q[1]}">${q[2]}</button>`).join('')}
    </div>
    <div class="listhead"><span>${list.length} place${list.length === 1 ? '' : 's'}${fc ? ` · <button class="linkish" data-act="clearf">Clear filters</button>` : ''}</span>
      <select id="sort" aria-label="Sort">
        ${ui.tab === 'been' ? `<option value="name" ${ui.sort === 'name' || ui.sort === 'fav' ? 'selected' : ''}>Our favorites</option><option value="recent" ${ui.sort === 'recent' ? 'selected' : ''}>Most recent</option>` : `<option value="name" ${ui.sort === 'name' ? 'selected' : ''}>A to Z</option>`}
        <option value="area" ${ui.sort === 'area' ? 'selected' : ''}>By area</option>
        <option value="cheap" ${ui.sort === 'cheap' ? 'selected' : ''}>Cheapest first</option>
        <option value="fancy" ${ui.sort === 'fancy' ? 'selected' : ''}>Fanciest first</option>
        <option value="newest" ${ui.sort === 'newest' ? 'selected' : ''}>Newest added</option>
      </select></div>
    ${list.length ? `<div class="list">${list.map(rowHtml).join('')}</div>` : `<div class="empty"><h3>${emptyMsg[0]}</h3><p>${emptyMsg[1]}</p></div>`}
    <p class="sub" style="text-align:center;margin:28px 0 0">List checked against restaurant sites, Michelin and local news in Dec 2026.</p>`;
  if (keepSearchFocus) { const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  $('#pickbtn').style.display = ui.tab === 'been' ? 'none' : '';
}

/* ---------- sheets ---------- */
let openId = null;
function sheet(html, kind) {
  const s = $('#sheet');
  s.dataset.kind = kind || '';
  const wasOpen = s.classList.contains('on');
  s.innerHTML = `<div class="scrim" data-act="close"></div><div class="pane" role="dialog" aria-modal="true"><div class="grab"></div><div class="shead"><span></span><button class="x" data-act="close" aria-label="Close"><span>${svg('x')}</span></button></div>${html}</div>`;
  s.classList.add('on'); document.body.classList.add('locked');
  if (!wasOpen) requestAnimationFrame(() => requestAnimationFrame(() => s.classList.add('show'))); else s.classList.add('show');
  return s.querySelector('.pane');
}
function closeSheet() {
  const s = $('#sheet'); openId = null;
  s.classList.remove('show'); document.body.classList.remove('locked');
  setTimeout(() => { if (!s.classList.contains('show')) { s.classList.remove('on'); s.innerHTML = ''; } }, 300);
}

function mapUrl(p) {
  const where = /Weaverville/.test(p.address) ? `${p.address}, NC` : `${p.address}, Asheville, NC`;
  return `https://maps.apple.com/?q=${encodeURIComponent(p.name)}&address=${encodeURIComponent(where)}`;
}

function googleUrl(p) {
  const where = /Weaverville/.test(p.address) ? `${p.address}, NC` : `${p.address}, Asheville, NC`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name + ', ' + where)}`;
}

function raterHtml(person, v) {
  const r = v?.[person]?.r; const s = scaleOf(r); const me = getMe() === person;
  return `<div class="rater"><div class="who"><span>${PEOPLE[person]}${me ? '<em>You</em>' : ''}</span><span class="lab" style="--c:${s ? s.c : 'var(--faint)'}">${s ? esc(s.label) : 'Not rated yet'}</span></div>
    <div class="scale">${SCALE.map(x => `<button style="--c:${x.c}" class="${r === x.v ? 'on' : ''}" data-rate="${person}|${x.v}" aria-label="${esc(x.label)}: ${esc(x.sub)}" aria-pressed="${r === x.v}">${svg(x.icon)}${esc(x.label)}</button>`).join('')}</div></div>`;
}

const LOGF = [['john', 'John had', 'What you ordered and how it was'], ['breez', 'Breez had', 'What you ordered and how it was'], ['note', 'Notes', 'Sides, service, anything else']];
function visitCard(d, log) {
  return `<div class="card visit"><div class="vhead"><b>${esc(fmtDate(d))}</b><button class="linkish danger" data-undate="${esc(d)}" aria-label="Remove the visit on ${esc(fmtDate(d))}">Remove</button></div>
    ${LOGF.map(([k, label, ph]) => `<label class="vf"><span>${label}</span><textarea rows="2" data-vlog="${esc(d)}|${k}" placeholder="${ph}">${esc(log[k] || '')}</textarea></label>`).join('')}</div>`;
}

function openPlace(id, keepScroll) {
  const p = db.places.find(x => x.id === id); if (!p) return;
  openId = id;
  const v = visit(id) || {};
  const b = been(id);
  const book = safeUrl(p.resUrl); const site = safeUrl(p.site);
  const r = RES[p.res] || RES.walkin;
  const dates = (v.dates || []).slice().sort().reverse();
  const prevScroll = $('#sheet .pane')?.scrollTop || 0;
  const acts = [];
  if (book && r.book) acts.push(`<a class="btn ${p.res === 'resy' ? 'resy' : 'pri'} wide" href="${esc(book)}" target="_blank" rel="noopener">${svg('cal')}${esc(r.book)}</a>`);
  acts.push(`<a class="btn" href="${esc(mapUrl(p))}" target="_blank" rel="noopener">${svg('map')}Directions</a>`);
  acts.push(`<a class="btn" href="${esc(googleUrl(p))}" target="_blank" rel="noopener">${svg('star')}Google reviews</a>`);
  if (site) acts.push(`<a class="btn" href="${esc(site)}" target="_blank" rel="noopener">${svg('link')}Website</a>`);
  acts.push(`<button class="btn ${site ? '' : 'wide'}" data-act="want">${wanted(id) ? `<span class="heart on">${svg('heart')}</span>On our want list` : `${svg('heart')}Want to try`}</button>`);
  const pane = sheet(`
    <div class="dhead">${monoHtml(p, 'lg')}<div><div class="dname">${esc(p.name)}</div>
    <div class="dmeta">${esc(p.cuisine)} · ${esc(p.area)} · ${priceHtml(p.price)}</div></div></div>
    <div class="tags">${resBadge(p)}${(p.meals || []).map(m => `<span class="badge">${m[0].toUpperCase() + m.slice(1)}</span>`).join('')}${(p.tags || []).map(t => `<span class="badge">${esc(t)}</span>`).join('')}</div>
    <p class="dblurb">${esc(p.blurb)}</p>
    ${p.check ? `<div class="note">${svg('alert', 'i sm')}<span>I found less recent proof this one is open. Check its hours before you drive over.</span></div>` : ''}
    ${p.res === 'phone' ? `<p class="sub">${svg('phone', 'i sm')} Takes reservations by phone.</p>` : p.res === 'walkin' ? `<p class="sub">No reservations. Walk in or join the waitlist.</p>` : ''}
    <div class="acts">${acts.join('')}</div>
    <p class="sub">${esc(p.address)}</p>
    <div class="sec">
      <h2>Would you go back?</h2>
      <p class="hint">${b ? 'Each of you picks your own.' : 'Rate it once you’ve been. Each of you picks your own.'}</p>
      <div class="card">${raterHtml('john', v)}${raterHtml('breez', v)}</div>
    </div>
    <div class="sec">
      <h2>Visits</h2>
      <p class="hint">${dates.length ? 'What each of you had and how it was, by visit.' : 'Add a visit to keep notes on what you ordered.'}</p>
      ${dates.map(d => visitCard(d, v.log?.[d] || {})).join('')}
      <div class="visits" style="margin-top:10px">
        ${dates.includes(today()) ? '' : `<button class="btn ${b ? '' : 'pri'}" data-act="wenttoday">${svg('check')}${b ? 'We went again today' : 'We went today'}</button>`}
        <label class="linkish" style="position:relative;display:inline-flex;align-items:center;min-height:44px;padding:0 6px">Add an earlier visit<input type="date" id="adddate" max="${today()}" style="position:absolute;inset:0;opacity:0"></label>
      </div>
    </div>
    <div class="sec">
      <h2>Tips for next time</h2>
      <p class="hint">Anything that holds for every visit: what to order, where to sit.</p>
      <textarea class="notes" id="notes" placeholder="Get the cheese bread. Skip the ranch.">${esc(v.note || '')}</textarea>
    </div>
    <div class="sec" style="text-align:center"><button class="linkish danger" data-act="hide">Closed or not for us? Take it off the list</button></div>
  `, 'place');
  if (keepScroll) pane.scrollTop = prevScroll;
  $('#adddate').addEventListener('change', e => { const d = e.target.value; if (d) addDate(id, d); });
  $('#notes').addEventListener('blur', e => {
    const val = e.target.value.trim(); if (val === (visit(id)?.note || '')) return;
    save(d => { const x = (d.visits[id] ||= {}); if (val) x.note = val; else delete x.note; }, `Note on ${p.name}`).then(ok => ok && toast('Note saved'));
  });
}

function addDate(id, d) {
  const p = db.places.find(x => x.id === id);
  save(db2 => { const x = (db2.visits[id] ||= {}); x.dates ||= []; if (x.dates.includes(d)) return false; x.dates.push(d); }, `Went to ${p.name}`)
    .then(() => openPlace(id, true));
  openPlace(id, true);
}

function openPick() {
  const pool = sorted(filtered(ui.tab === 'want' ? 'want' : 'try'));
  if (!pool.length) { toast('Nothing to pick from. Try fewer filters.'); return; }
  const label = ui.tab === 'want' ? 'from your want list' : 'from places you haven’t been';
  const pane = sheet(`<div class="pickcard" id="pc"></div>
    <p class="sub" style="text-align:center">Picking ${label}${filterCount() ? ' that match your filters' : ''} (${pool.length}).</p>`, 'pick');
  let last = null;
  const show = (p, rolling) => {
    pane.querySelector('#pc').className = 'pickcard' + (rolling ? ' rolling' : '');
    pane.querySelector('#pc').innerHTML = `${monoHtml(p)}
      <div class="dname">${esc(p.name)}</div>
      <div class="dmeta">${esc(p.cuisine)} · ${esc(p.area)} · ${priceHtml(p.price)}</div>
      ${rolling ? '' : `<p class="dblurb">${esc(p.blurb)}</p>
      <div class="pick-opts" style="margin-top:12px">${resBadge(p)}${p.check ? '<span class="badge warn">Check hours</span>' : ''}</div>
      <div class="acts"><button class="btn" data-act="reroll">${svg('dice')}Spin again</button><button class="btn pri" data-open="${esc(p.id)}">Let’s go</button></div>`}`;
  };
  const roll = () => {
    let n = 0; const steps = pool.length > 1 ? 12 : 0;
    const tick = () => {
      let p; do { p = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && p === last);
      if (n++ < steps) { show(p, true); setTimeout(tick, 40 + n * 12); }
      else { last = p; show(p, false); }
    };
    tick();
  };
  pane.addEventListener('click', e => { if (e.target.closest('[data-act=reroll]')) roll(); });
  roll();
}

function openFilters(onlyAreas) {
  const chip = (group, val, label, on) => `<button class="chip ${on ? 'on' : ''}" data-f="${group}|${esc(val)}">${esc(label)}</button>`;
  const body = () => `
    <div class="dname" style="font-size:26px">${onlyAreas ? 'Areas' : 'Filters'}</div>
    <div class="fsec"><h4>Area</h4><div class="chips wrap">${AREAS.map(a => chip('area', a, a, ui.areas.has(a))).join('')}</div></div>
    ${onlyAreas ? '' : `
    <div class="fsec"><h4>Price</h4><div class="chips wrap">${[1, 2, 3, 4].map(n => chip('price', n, '$'.repeat(n), ui.prices.has(n))).join('')}</div></div>
    <div class="fsec"><h4>Meal</h4><div class="chips wrap">${MEALS.map(m => chip('meal', m, m[0].toUpperCase() + m.slice(1), ui.meals.has(m))).join('')}</div></div>
    <div class="fsec"><h4>Booking</h4><div class="chips wrap">${[['resy', 'Resy'], ['online', 'Book online'], ['walkin', 'Walk-in']].map(([k, l]) => chip('book', k, l, ui.book === k)).join('')}</div></div>
    <div class="fsec"><h4>Feel</h4><div class="chips wrap">${VIBES.map(v => chip('vibe', v, v, ui.vibes.has(v))).join('')}</div></div>`}
    <div class="acts"><button class="btn" data-act="clearf2">Clear</button><button class="btn pri" data-act="close">Show ${filtered().length}</button></div>`;
  const pane = sheet(body(), 'filters');
  pane.addEventListener('click', e => {
    const b = e.target.closest('[data-f]'); if (!b) { if (e.target.closest('[data-act=clearf2]')) { clearFilters(); redraw(); } return; }
    const [g, val] = b.dataset.f.split('|');
    toggleFilter(g, val); redraw();
  });
  function redraw() { const keep = pane.scrollTop; [...pane.children].slice(2).forEach(n => n.remove()); pane.insertAdjacentHTML('beforeend', body()); pane.scrollTop = keep; render(); }
}
function toggleFilter(g, val) {
  if (g === 'area') ui.areas.has(val) ? ui.areas.delete(val) : ui.areas.add(val);
  if (g === 'price') { const n = Number(val); ui.prices.has(n) ? ui.prices.delete(n) : ui.prices.add(n); }
  if (g === 'meal') ui.meals.has(val) ? ui.meals.delete(val) : ui.meals.add(val);
  if (g === 'vibe') ui.vibes.has(val) ? ui.vibes.delete(val) : ui.vibes.add(val);
  if (g === 'book') ui.book = ui.book === val ? '' : val;
  persistUi();
}
function clearFilters() { ui.areas.clear(); ui.prices.clear(); ui.meals.clear(); ui.vibes.clear(); ui.book = ''; persistUi(); render(); }
function persistUi() { localStorage.setItem('eats.ui', JSON.stringify({ tab: ui.tab, sort: ui.sort, areas: [...ui.areas], prices: [...ui.prices], meals: [...ui.meals], vibes: [...ui.vibes], book: ui.book })); }
function restoreUi() { try { const s = JSON.parse(localStorage.getItem('eats.ui') || '{}'); ui.tab = s.tab || 'try'; ui.sort = s.sort || 'name'; ui.areas = new Set(s.areas || []); ui.prices = new Set(s.prices || []); ui.meals = new Set(s.meals || []); ui.vibes = new Set(s.vibes || []); ui.book = s.book || ''; } catch {} }

function openSettings() {
  const me = getMe(); const key = getKey();
  const theme = localStorage.getItem(THEME) || 'auto';
  const pane = sheet(`
    <div class="dname" style="font-size:26px">Settings</div>
    <div class="fsec"><h4>Who’s on this phone?</h4>
      <div class="who-pick">${Object.entries(PEOPLE).map(([k, n]) => `<button class="btn ${me === k ? 'on' : ''}" data-me="${k}">${n}</button>`).join('')}</div>
      <p class="sub">Both of you can rate from either phone. This just marks which row is yours.</p></div>
    <div class="fsec"><h4>The rating scale</h4><div class="card legend">${SCALE.map(s => `<div><span class="dot" style="--c:${s.c}">${svg(s.icon)}</span><span><b>${esc(s.label)}</b><span>${esc(s.sub)}</span></span></div>`).join('')}</div></div>
    <div class="fsec"><h4>Saving for both of you</h4>
      <p class="sub" style="margin:0 0 10px">${key ? 'This phone has a GitHub key, so changes save for both of you.' : 'Add the GitHub key you use in The Clifford Kitchen. The same key works here, since this list lives in the same place.'}</p>
      <label class="field"><span>GitHub key</span><input id="keyin" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" value="${esc(key)}"></label>
      <div class="acts" style="margin-top:0"><button class="btn pri wide" data-act="savekey">${key ? 'Check and save key' : 'Save key'}</button></div></div>
    <div class="fsec"><h4>Add a restaurant</h4><button class="btn block" data-act="add">${svg('plus')}Add a place we heard about</button></div>
    <div class="fsec"><h4>Look</h4><div class="seg">${['auto', 'light', 'dark'].map(t => `<button data-theme="${t}" class="${theme === t ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
    <p class="sub" style="text-align:center"><a class="linkish" href="../">Open The Clifford Kitchen</a></p>`, 'settings');
  pane.addEventListener('click', async e => {
    const m = e.target.closest('[data-me]'); if (m) { localStorage.setItem(ME, m.dataset.me); openSettings(); render(); return; }
    const t = e.target.closest('[data-theme]');
    if (t) { const v = t.dataset.theme; if (v === 'auto') { localStorage.removeItem(THEME); delete document.documentElement.dataset.theme; } else { localStorage.setItem(THEME, v); document.documentElement.dataset.theme = v; } openSettings(); return; }
    if (e.target.closest('[data-act=savekey]')) {
      const k = $('#keyin').value.trim();
      if (!k) { setKey(''); toast('Key removed from this phone'); openSettings(); return; }
      try { const repo = await api('', { key: k }); if (!repo.permissions?.push) throw new GhError(403, 'That key can read but can’t save. Set Contents to Read and write.'); setKey(k); toast('Key works. Changes now save for both of you.'); refresh(true); openSettings(); }
      catch (err) { toast(err.message, 4000); }
    }
    if (e.target.closest('[data-act=add]')) openAdd();
  });
}

function openAdd() {
  const pane = sheet(`
    <div class="dname" style="font-size:26px">Add a place</div>
    <p class="sub" style="margin:0 0 14px">Only the name is needed. Fill in what you know.</p>
    <label class="field"><span>Name</span><input id="a-name" autocomplete="off"></label>
    <label class="field"><span>Food</span><input id="a-cuisine" placeholder="Thai, pizza, Southern…" autocomplete="off"></label>
    <label class="field"><span>Area</span><select id="a-area">${AREAS.map(a => `<option>${a}</option>`).join('')}<option>Elsewhere</option></select></label>
    <label class="field"><span>Price</span><select id="a-price"><option value="1">$</option><option value="2" selected>$$</option><option value="3">$$$</option><option value="4">$$$$</option></select></label>
    <label class="field"><span>Reservations</span><select id="a-res">${Object.entries(RES).map(([k, v]) => `<option value="${k}" ${k === 'walkin' ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
    <label class="field"><span>Booking link</span><input id="a-resurl" type="url" placeholder="https://resy.com/…" autocomplete="off"></label>
    <label class="field"><span>Website</span><input id="a-site" type="url" placeholder="https://" autocomplete="off"></label>
    <label class="field"><span>Address</span><input id="a-address" autocomplete="off"></label>
    <label class="field"><span>Why it’s on the list</span><textarea id="a-blurb" placeholder="Friend said the brunch is great"></textarea></label>
    <button class="btn pri block" data-act="doadd">Add to the list</button>`, 'add');
  pane.addEventListener('click', e => {
    if (!e.target.closest('[data-act=doadd]')) return;
    const val = id => pane.querySelector('#' + id).value.trim();
    const name = val('a-name'); if (!name) { toast('Add a name first'); return; }
    let id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'place';
    while (db.places.some(p => p.id === id)) id += '-2';
    const place = { id, name, cuisine: val('a-cuisine') || 'Restaurant', area: val('a-area'), price: Number(val('a-price')), res: val('a-res'), address: val('a-address'), meals: [], tags: [], blurb: val('a-blurb') || 'Added by us.', added: today(), addedBy: getMe() || undefined };
    const ru = safeUrl(val('a-resurl')); const si = safeUrl(val('a-site'));
    if (ru) place.resUrl = ru; if (si) place.site = si;
    save(d => { if (d.places.some(p => p.id === id)) return false; d.places.push(place); }, `Add ${name}`).then(ok => ok && toast(`Added ${name}`));
    openPlace(id);
  });
}

function askWho() {
  const pane = sheet(`<div class="dname">Who’s this?</div><p class="dblurb" style="margin-bottom:18px">So your ratings land in the right row. Either of you can still rate for both.</p>
    <div class="who-pick">${Object.entries(PEOPLE).map(([k, n]) => `<button class="btn" data-me="${k}">${n}</button>`).join('')}</div>`, 'who');
  pane.addEventListener('click', e => { const m = e.target.closest('[data-me]'); if (m) { localStorage.setItem(ME, m.dataset.me); closeSheet(); render(); if (!getKey()) setTimeout(() => toast('Add your GitHub key in Settings so ratings save for both of you.', 4200), 400); } });
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const t = e.target;
  const open = t.closest('[data-open]'); if (open) { openPlace(open.dataset.open); return; }
  const tab = t.closest('[data-tab]'); if (tab && !t.closest('#sheet')) { ui.tab = tab.dataset.tab; if (ui.tab !== 'been' && ['fav', 'recent'].includes(ui.sort)) ui.sort = 'name'; persistUi(); render(); window.scrollTo({ top: 0 }); return; }
  const q = t.closest('[data-quick]'); if (q) { const [g, v] = q.dataset.quick.split('|'); toggleFilter(g, g === 'price' ? Number(v) : v); render(); return; }
  const rate = t.closest('[data-rate]');
  if (rate && openId) {
    const [person, n] = rate.dataset.rate.split('|'); const r = Number(n); const id = openId;
    const p = db.places.find(x => x.id === id);
    const cur = visit(id)?.[person]?.r;
    save(d => {
      const x = (d.visits[id] ||= {});
      if (cur === r) delete x[person]; else x[person] = { r, at: today() };
    }, `${PEOPLE[person]} rated ${p.name}`);
    openPlace(id, true);
    return;
  }
  const und = t.closest('[data-undate]');
  if (und && openId) { const id = openId, d = und.dataset.undate; const lg = visit(id)?.log?.[d]; if (lg && Object.values(lg).some(Boolean) && !confirm(`Remove the ${fmtDate(d)} visit and its notes?`)) return; save(x => { const v = x.visits[id]; if (!v?.dates) return false; v.dates = v.dates.filter(y => y !== d); if (v.log) { delete v.log[d]; if (!Object.keys(v.log).length) delete v.log; } }, 'Remove visit'); openPlace(id, true); return; }
  const act = t.closest('[data-act]')?.dataset.act;
  if (!act) return;
  if (act === 'close') closeSheet();
  if (act === 'clearq') { ui.q = ''; render(); }
  if (act === 'filters') openFilters(false);
  if (act === 'areas') openFilters(true);
  if (act === 'clearf') clearFilters();
  if (act === 'pick') openPick();
  if (act === 'settings') openSettings();
  if (act === 'wenttoday' && openId) addDate(openId, today());
  if (act === 'want' && openId) {
    const id = openId, on = wanted(id), p = db.places.find(x => x.id === id);
    save(d => { const has = d.want.includes(id); if (has !== on) return false; d.want = on ? d.want.filter(x => x !== id) : [...d.want, id]; }, `${on ? 'Unsave' : 'Save'} ${p.name}`);
    openPlace(id, true);
  }
  if (act === 'hide' && openId) {
    const id = openId, p = db.places.find(x => x.id === id);
    if (!confirm(`Take ${p.name} off the list?`)) return;
    save(d => { const x = d.places.find(y => y.id === id); if (!x) return false; x.hidden = true; }, `Hide ${p.name}`);
    closeSheet(); toast(`${p.name} is off the list`);
  }
});
document.addEventListener('focusout', e => {
  const ta = e.target; if (!ta.dataset?.vlog || !openId) return;
  const id = openId; const [d, k] = ta.dataset.vlog.split('|'); const val = ta.value.trim();
  if (val === (visit(id)?.log?.[d]?.[k] || '')) return;
  const p = db.places.find(x => x.id === id);
  save(x => { const v = (x.visits[id] ||= {}); v.log ||= {}; const e2 = (v.log[d] ||= {}); if (val) e2[k] = val; else delete e2[k]; if (!Object.keys(e2).length) delete v.log[d]; if (!Object.keys(v.log).length) delete v.log; }, `Visit notes for ${p.name}`).then(ok => ok && toast('Saved'));
});
document.addEventListener('input', e => { if (e.target.id === 'q') { ui.q = e.target.value; render(); } });
document.addEventListener('change', e => { if (e.target.id === 'sort') { ui.sort = e.target.value; persistUi(); render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').classList.contains('on')) closeSheet(); });
window.addEventListener('scroll', () => $('#top').classList.toggle('scrolled', scrollY > 40), { passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && db) refresh(true); });

/* ---------- start ---------- */
(async function start() {
  $('#top .r').innerHTML = `<span id="sync" title="Sync"></span><button class="ibtn" data-act="settings" aria-label="Settings">${svg('gear')}</button>`;
  $('#pickbtn').innerHTML = `${svg('dice')}Pick for us`;
  restoreUi();
  try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c) { db = norm(c); render(); } } catch {}
  if (!db) $('#view').innerHTML = '<div class="empty"><div class="spin"></div>Loading the list…</div>';
  await refresh(!!db);
  if (!db) { $('#view').innerHTML = '<div class="empty"><h3>Couldn’t load the list</h3><p>Check the connection and pull to refresh.</p></div>'; return; }
  if (!getMe()) askWho();
})();
