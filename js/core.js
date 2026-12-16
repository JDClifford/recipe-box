// Shared recipe logic, used by the web app and by the import script (Node).
// No DOM or Node APIs in here.

export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'];

// Words that point to a technique that takes practice. Each match adds a point (max 2).
const HARD_TECHNIQUES = [
  /deep[- ]?fr(y|ied|ying)/i, /\btemper(ing|ed)?\b/i, /\bknead/i, /\bproof(ing|ed)?\b/i,
  /\blaminat/i, /sous[- ]?vide/i, /candy thermometer/i, /\bsoft[- ]ball stage/i,
  /\bemulsif/i, /\bfold in (the )?(beaten )?egg whites/i, /\bstiff peaks\b/i, /\bpuff pastry from scratch/i,
  /\bdebone/i, /\bbutterfl(y|ied)\b/i, /\bflamb/i, /\bjulienne/i, /\broux\b/i, /\bblind[- ]bak/i,
  /\bsourdough starter\b/i, /\bpipe (the|it)|piping bag/i, /\bspatchcock/i
];

/**
 * Works out a difficulty when the source doesn't give one.
 * Points:  total time  ≤30 min 0 · ≤60 min 1 · ≤2 hr 2 · longer 3
 *          ingredients ≤10 0 · ≤18 1 · more 2
 *          steps       ≤6 0 · ≤10 1 · more 2
 *          techniques that take practice (deep frying, kneading, tempering…) +1 each, max 2
 * Easy = 0–2 points, Medium = 3–4, Hard = 5+.
 */
export function deriveDifficulty(r) {
  const total = r.totalMin || ((r.prepMin || 0) + (r.cookMin || 0)) || 0;
  const ings = countIngredients(r);
  const steps = allSteps(r);
  let pts = 0;
  pts += total <= 30 ? 0 : total <= 60 ? 1 : total <= 120 ? 2 : 3;
  pts += ings <= 10 ? 0 : ings <= 18 ? 1 : 2;
  pts += steps.length <= 6 ? 0 : steps.length <= 10 ? 1 : 2;
  const text = steps.join(' ');
  pts += Math.min(2, HARD_TECHNIQUES.filter(re => re.test(text)).length);
  return pts <= 2 ? 'Easy' : pts <= 4 ? 'Medium' : 'Hard';
}

export function countIngredients(r) {
  return (r.ingredientGroups || []).reduce((n, g) => n + (g.items || []).length, 0);
}
export function allIngredients(r) {
  return (r.ingredientGroups || []).flatMap(g => g.items || []);
}
export function allSteps(r) {
  return (r.stepGroups || []).flatMap(g => g.steps || []);
}
export function totalMinutes(r) {
  return r.totalMin || ((r.prepMin || 0) + (r.cookMin || 0)) || 0;
}

// ISO 8601 duration ("PT1H30M", "P0DT0H20M") to minutes.
export function isoToMinutes(v) {
  if (!v || typeof v !== 'string') return 0;
  const m = v.trim().match(/^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!m) return 0;
  const [, d, h, mi, s] = m.map(x => parseFloat(x) || 0);
  return Math.round(d * 1440 + h * 60 + mi + s / 60);
}

export function formatMinutes(min) {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

export function slugify(s) {
  return String(s || 'recipe').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'recipe';
}

// ---------- Quantities, for scaling servings ----------
const UNICODE_FRAC = { '¼': .25, '½': .5, '¾': .75, '⅐': 1 / 7, '⅑': 1 / 9, '⅒': .1, '⅓': 1 / 3, '⅔': 2 / 3, '⅕': .2, '⅖': .4, '⅗': .6, '⅘': .8, '⅙': 1 / 6, '⅚': 5 / 6, '⅛': .125, '⅜': .375, '⅝': .625, '⅞': .875 };
const FRAC_CHARS = Object.keys(UNICODE_FRAC).join('');
// A leading amount: "2", "1 1/2", "1½", "½", "0.5", "1-2", "1 to 2"
const NUM = `(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d+(?:\\.\\d+)?(?:\\s*[${FRAC_CHARS}])?|[${FRAC_CHARS}])`;
const LEAD = new RegExp(`^\\s*(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?`);

function parseNum(s) {
  s = s.trim();
  let v = 0;
  for (const ch of s) if (UNICODE_FRAC[ch] != null) v += UNICODE_FRAC[ch];
  s = s.replace(new RegExp(`[${FRAC_CHARS}]`, 'g'), ' ').trim();
  if (!s) return v;
  const parts = s.split(/\s+/);
  for (const p of parts) {
    if (p.includes('/')) { const [a, b] = p.split('/').map(Number); if (b) v += a / b; }
    else v += parseFloat(p) || 0;
  }
  return v;
}

const NICE = [[1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [3 / 8, '⅜'], [1 / 2, '½'], [5 / 8, '⅝'], [2 / 3, '⅔'], [3 / 4, '¾'], [7 / 8, '⅞']];
export function formatAmount(v) {
  if (v <= 0) return '0';
  const whole = Math.floor(v + 1e-9);
  const frac = v - whole;
  if (frac < 0.06) return String(whole);
  if (frac > 0.94) return String(whole + 1);
  let best = NICE[0];
  for (const n of NICE) if (Math.abs(n[0] - frac) < Math.abs(best[0] - frac)) best = n;
  if (Math.abs(best[0] - frac) > 0.07) return (Math.round(v * 10) / 10).toString();
  return whole ? `${whole}${best[1]}` : best[1];
}

/** Scales the amount at the start of an ingredient line. Lines with no leading amount stay as they are. */
export function scaleLine(line, factor) {
  if (!factor || Math.abs(factor - 1) < 1e-6) return line;
  const m = line.match(LEAD);
  if (!m) return line;
  const a = formatAmount(parseNum(m[1]) * factor);
  const b = m[2] ? formatAmount(parseNum(m[2]) * factor) : null;
  return (b ? `${a}–${b}` : a) + line.slice(m[0].length);
}

// Lowercase words for matching ingredient searches ("beef" matches "2 lb ground beef").
export function normalizeText(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

// Simple plural-insensitive match: "onion" matches "onions", "tomatoes" matches "tomato".
export function stem(w) {
  w = normalizeText(w).trim();
  if (w.length > 4 && w.endsWith('oes')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
