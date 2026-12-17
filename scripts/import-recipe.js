// Reads a recipe page and adds it to data/recipes.json.
// Run by .github/workflows/import.yml:  node scripts/import-recipe.js
// Inputs come from the environment: RECIPE_URL, ADDED_BY, REQUEST_ID.
// Most recipe sites embed schema.org Recipe data (JSON-LD) for search engines; that is what this reads.

import { readFile, writeFile, appendFile } from 'node:fs/promises';
import { deriveDifficulty, isoToMinutes, slugify, DIFFICULTIES, mealFromText } from '../js/core.js';

const DATA = new URL('../data/recipes.json', import.meta.url);
const MAX_BYTES = 6 * 1024 * 1024;

function fail(msg) {
  console.log(`::error title=Import failed::${msg}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFile(process.env.GITHUB_STEP_SUMMARY, `Import failed: ${msg}\n`).catch(() => {});
  process.exit(1);
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', eacute: 'é', egrave: 'è', ntilde: 'ñ', times: '×' };
function decode(s) {
  return String(s ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z0-9]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/\(\(([^()]*)\)\)/g, '($1)')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/\s*\(\s*\)/g, '')
    .trim();
}
// Site and author names often carry a tagline: "Clean Food Crush | Clean eating made easy".
const firstPart = s => s.split(/\s+[|–—]\s+|\s+-\s+/)[0].trim();
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

function isRecipe(node) {
  const t = node && node['@type'];
  return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'));
}
function findRecipe(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 8) return null;
  if (Array.isArray(node)) {
    for (const n of node) { const r = findRecipe(n, depth + 1); if (r) return r; }
    return null;
  }
  if (isRecipe(node)) return node;
  for (const k of ['@graph', 'mainEntity', 'mainEntityOfPage', 'itemListElement', 'item']) {
    const r = findRecipe(node[k], depth + 1);
    if (r) return r;
  }
  return null;
}

function textOf(v) {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return decode(v);
  if (Array.isArray(v)) return v.map(textOf).filter(Boolean).join(', ');
  return decode(v.name || v.text || v['@value'] || '');
}
function imageOf(v) {
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    // Prefer the widest image when sizes are given; otherwise the first.
    const objs = v.filter(x => x && typeof x === 'object' && x.url);
    if (objs.length) return objs.sort((a, b) => (+b.width || 0) - (+a.width || 0))[0].url;
    return imageOf(v[0]);
  }
  return v.url || v.contentUrl || null;
}
function yieldOf(v) {
  const s = Array.isArray(v) ? v.map(String).join(' ') : String(v ?? '');
  const m = s.match(/\d+/);
  return m ? Math.min(100, parseInt(m[0], 10)) : null;
}

function stepGroupsOf(instr) {
  const groups = [];
  let current = { name: '', steps: [] };
  const push = s => { s = decode(s); if (s) current.steps.push(clip(s, 1200)); };
  const walk = v => {
    if (!v) return;
    if (typeof v === 'string') {
      // Some sites put every step in one string, separated by line breaks or numbers.
      const parts = v.split(/\r?\n+|<br\s*\/?>|<\/p>|<\/li>/i).map(decode).filter(Boolean);
      parts.forEach(push);
      return;
    }
    if (Array.isArray(v)) { v.forEach(walk); return; }
    const t = v['@type'];
    if (t === 'HowToSection' || (Array.isArray(t) && t.includes('HowToSection'))) {
      if (current.steps.length) groups.push(current);
      current = { name: clip(decode(v.name || ''), 80), steps: [] };
      walk(v.itemListElement);
      groups.push(current);
      current = { name: '', steps: [] };
      return;
    }
    if (v.itemListElement) { walk(v.itemListElement); return; }
    push(v.text || v.name || '');
  };
  walk(instr);
  if (current.steps.length) groups.push(current);
  return groups.filter(g => g.steps.length);
}

function normalize(r, url, siteName) {
  const ingredients = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : r.recipeIngredient ? [r.recipeIngredient] : r.ingredients || [])
    .map(decode).filter(Boolean).map(s => clip(s, 300));
  const stepGroups = stepGroupsOf(r.recipeInstructions);
  if (!ingredients.length && !stepGroups.length) return null;

  const prepMin = isoToMinutes(r.prepTime);
  const cookMin = isoToMinutes(r.cookTime);
  const totalMin = isoToMinutes(r.totalTime) || prepMin + cookMin;
  let keywords = Array.isArray(r.keywords) ? r.keywords.map(textOf) : textOf(r.keywords).split(',');
  keywords = keywords.map(k => k.trim().toLowerCase()).filter(k => k && k.length <= 30);

  const recipe = {
    id: '',
    title: clip(decode(r.name) || 'Untitled recipe', 140),
    source: { name: siteName, author: clip(firstPart(textOf(r.author)), 80) || null, url },
    image: imageOf(r.image),
    servings: yieldOf(r.recipeYield),
    prepMin, cookMin, totalMin,
    course: clip(textOf(r.recipeCategory).split(',')[0] || '', 40) || null,
    meals: [mealFromText(textOf(r.recipeCategory)) || mealFromText(textOf(r.name)) || 'Dinner'],
    cuisine: clip(textOf(r.recipeCuisine).split(',')[0] || '', 40) || null,
    difficulty: null,
    difficultyDerived: true,
    tags: [...new Set(keywords)].slice(0, 8),
    ingredientGroups: ingredients.length ? [{ name: '', items: ingredients }] : [],
    stepGroups,
    notes: '',
    favorite: false,
    cooked: { count: 0, last: null },
    addedBy: clip(String(process.env.ADDED_BY || '').trim(), 40) || null,
    addedAt: new Date().toISOString(),
    importRequest: /^[a-z0-9-]{6,40}$/i.test(process.env.REQUEST_ID || '') ? process.env.REQUEST_ID : null
  };
  // Some sites state a difficulty ("Easy"); keep it if it's one of ours.
  const stated = DIFFICULTIES.find(d => d.toLowerCase() === textOf(r.difficulty || r.educationalLevel).toLowerCase());
  if (stated) { recipe.difficulty = stated; recipe.difficultyDerived = false; }
  else recipe.difficulty = deriveDifficulty(recipe);
  if (recipe.image && !/^https:\/\//i.test(recipe.image)) recipe.image = null;
  return recipe;
}

async function main() {
  const url = String(process.env.RECIPE_URL || '').trim();
  let parsed;
  try { parsed = new URL(url); } catch { fail('That is not a valid link.'); }
  if (!/^https?:$/.test(parsed.protocol)) fail('Only web links (http or https) can be imported.');

  const dry = process.env.DRY_RUN === 'true';
  const data = JSON.parse(await readFile(DATA, 'utf8'));
  const clean = u => u.replace(/[?#].*$/, '').replace(/\/+$/, '').toLowerCase();
  if (!dry && data.recipes.some(r => r.source?.url && clean(r.source.url) === clean(parsed.href))) {
    console.log('Already in the recipe box; nothing to do.');
    return;
  }

  let res;
  try {
    res = await fetch(parsed.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(25000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });
  } catch (e) { fail(`Couldn't reach the site (${e.name === 'TimeoutError' ? 'timed out' : e.message}).`); }
  if (!res.ok) fail(`The site answered ${res.status}${res.status === 403 ? ' (it blocks automated readers)' : ''}.`);
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_BYTES) fail('The page is too large to read.');
  const html = new TextDecoder('utf-8').decode(buf);

  let recipe = null;
  const re = /<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    let json;
    try { json = JSON.parse(m[1].trim()); }
    catch { try { json = JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, ' ')); } catch { continue; } }
    const found = findRecipe(json);
    if (found) { recipe = found; break; }
  }
  if (!recipe) fail("That page doesn't include recipe data this importer can read. Add it by hand instead.");

  const site = decode((html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i) || [])[1] || '')
    || parsed.hostname.replace(/^www\./, '');
  const out = normalize(recipe, res.url || parsed.href, clip(firstPart(site), 60));
  if (!out) fail('The recipe data on that page has no ingredients or steps.');

  if (dry) {
    console.log(`Dry run, nothing saved. Read "${out.title}": ${out.difficulty}, ${out.totalMin} min, ` +
      `${out.ingredientGroups[0]?.items.length || 0} ingredients, ${out.stepGroups.reduce((n, g) => n + g.steps.length, 0)} steps.`);
    return;
  }
  let id = slugify(out.title), n = 2;
  while (data.recipes.some(r => r.id === id)) id = `${slugify(out.title)}-${n++}`;
  out.id = id;
  data.recipes.push(out);
  await writeFile(DATA, JSON.stringify(data, null, 2) + '\n');
  console.log(`Added "${out.title}" (${out.difficulty}, ${out.totalMin} min, ${out.ingredientGroups[0]?.items.length || 0} ingredients).`);
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `Added **${out.title}**\n`);
}

main().catch(e => fail(e.message || String(e)));
