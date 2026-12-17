// Hands-free cook mode: listens for a few short commands and reads steps aloud.
// Uses the browser's own speech recognition (Safari and Chrome call it webkitSpeechRecognition).
// Nothing is recorded or stored; the browser turns speech into text and we only look for the commands.

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
export const voiceSupported = !!SR;
export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

// Most specific first. Only short phrases count, so talk in the kitchen doesn't turn pages.
const COMMANDS = [
  ['stop', /\b(stop|quiet|silence|shush|hush)\b/],
  ['back', /\b(back|previous|last step|go back)\b/],
  ['repeat', /\b(repeat|again|read it|read that|what was that|say that)\b/],
  ['next', /\b(next|necks|nex|forward|continue|keep going|go on)\b/]
];
const MAX_WORDS = 4;

/** The command in a bit of heard speech ("Next step." → "next"), or '' if it isn't one. */
export function commandFrom(text) {
  const t = String(text || '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.split(' ').length > MAX_WORDS) return '';
  for (const [cmd, re] of COMMANDS) if (re.test(t)) return cmd;
  return '';
}

const norm = t => String(t || '').toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = t => { const n = norm(t); return n ? n.split(' ') : []; };
export const standalone = typeof navigator !== 'undefined' &&
  (navigator.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches));

/**
 * A listener that stays on and keeps restarting itself, because phones end recognition after a pause.
 * It never stops on purpose between commands: on iPhone and iPad a restart that isn't from a tap can fail.
 * While a step is read aloud it keeps listening but ignores what it hears (deaf), so it can't hear itself.
 * status: off | starting | listening | paused | stopped | blocked | nosiri | nomic | unsupported
 */
export function createListener({ onCommand = () => {}, onStatus = () => {}, onHeard = () => {} } = {}) {
  let rec = null, want = false, paused = false, running = false, deaf = false;
  let fails = 0, startedAt = 0, heardAny = false, everStarted = false, lastAct = 0, retry = 0, startGuard = 0;
  let status = voiceSupported ? 'off' : 'unsupported', lastError = '';
  let cursor = [], seenAt = [], lastResults = null;
  const set = s => { if (s !== status) { status = s; onStatus(s); } };

  // Everything heard so far counts as used, so nothing old fires later.
  function skipAll() {
    if (!lastResults) return;
    for (let i = 0; i < lastResults.length; i++) cursor[i] = words(lastResults[i][0]?.transcript);
  }

  function make() {
    const r = new SR();
    const lang = navigator.language || 'en-US';
    r.lang = /^en\b/i.test(lang) ? lang : 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    cursor = []; seenAt = []; lastResults = null;
    r.onstart = () => {
      if (r !== rec) return;
      clearTimeout(startGuard); everStarted = true; lastError = '';
      if (want && !paused) set('listening');
    };
    r.onresult = e => {
      if (r !== rec) return;
      heardAny = true; fails = 0; lastResults = e.results;
      const latest = e.results[e.results.length - 1]?.[0]?.transcript || '';
      if (latest.trim()) onHeard(latest.trim());
      if (deaf) { skipAll(); return; }
      for (let i = e.resultIndex; i < e.results.length; i++) {
        // Safari can keep growing one result ("next … next … back"), so only look at the words
        // after the part already used. If the result was rewritten, compare with what was used.
        const w = words(e.results[i][0]?.transcript);
        const used = cursor[i] || [];
        const gap = Date.now() - (seenAt[i] || 0); seenAt[i] = Date.now();
        let from = 0;
        while (from < used.length && from < w.length && used[from] === w[from]) from++;
        // The same words again after a pause is a new "next", not the old one sent twice.
        if (from === w.length && w.length === used.length && gap > 1200) from = 0;
        const fresh = w.slice(from);
        if (!fresh.length) continue;
        if (fresh.length > MAX_WORDS) { cursor[i] = w; continue; } // just talking
        const cmd = commandFrom(fresh.join(' '));
        if (!cmd) continue; // maybe the first half of "go back": wait for more
        cursor[i] = w;
        if (Date.now() - lastAct < 700) continue;
        lastAct = Date.now();
        onCommand(cmd);
        break;
      }
    };
    r.onerror = e => {
      if (r !== rec) return;
      lastError = e.error || '';
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        want = false;
        // Worked before? Then the phone only refused a restart without a tap.
        set(everStarted ? 'stopped' : e.error === 'service-not-allowed' ? 'nosiri' : 'blocked');
      } else if (e.error === 'audio-capture') { want = false; set('nomic'); }
    };
    r.onend = () => {
      if (r !== rec) return; // an older session that was already replaced
      clearTimeout(startGuard);
      running = false; rec = null;
      if (!want) { if (status === 'listening' || status === 'starting' || status === 'paused') set('off'); return; }
      if (paused) { set('paused'); return; }
      const quick = Date.now() - startedAt < 1500 && !heardAny;
      fails = quick ? fails + 1 : 0;
      if (fails >= 5) { want = false; set('stopped'); return; }
      clearTimeout(retry);
      retry = setTimeout(begin, quick ? 400 * fails : 100);
    };
    return r;
  }

  function begin() {
    if (!want || paused || running || document.visibilityState === 'hidden') return;
    try {
      rec = make(); heardAny = false; startedAt = Date.now();
      rec.start(); running = true;
      if (status !== 'listening') set('starting');
      // If the microphone never answers, say so rather than wait forever.
      clearTimeout(startGuard);
      const mine = rec;
      startGuard = setTimeout(() => {
        if (rec !== mine || status === 'listening') return;
        lastError = lastError || 'no-start';
        want = false; try { mine.abort(); } catch {} running = false; rec = null; set('stopped');
      }, everStarted ? 6000 : 12000);
    } catch (err) {
      running = false; rec = null; lastError = err?.name || 'start-failed';
      fails++;
      if (fails >= 5) { want = false; set('stopped'); return; }
      clearTimeout(retry); retry = setTimeout(begin, 500 * fails);
    }
  }

  return {
    get status() { return status; },
    get on() { return want; },
    get error() { return lastError; },
    /** Call from a tap, so the browser can ask for the microphone. */
    start() {
      if (!voiceSupported) { set('unsupported'); return; }
      want = true; paused = false; fails = 0;
      if (running) { if (everStarted) set('listening'); return; }
      everStarted = false; // a refusal right after this tap means the microphone really is blocked
      begin();
    },
    stop() {
      want = false; paused = false; clearTimeout(retry); clearTimeout(startGuard);
      const r = rec; rec = null; running = false;
      if (r) try { r.abort(); } catch {}
      if (voiceSupported) set('off');
    },
    /** While true, keep listening but ignore what's heard (a step is being read aloud). */
    deafen(on) { deaf = !!on; skipAll(); },
    /** Let go of the microphone, for example when the app goes to the background. */
    pause() {
      if (!want) return;
      paused = true; clearTimeout(retry); clearTimeout(startGuard);
      const r = rec; rec = null; running = false;
      if (r) try { r.abort(); } catch {}
      set('paused');
    },
    resume() {
      if (!want) return;
      paused = false; fails = 0;
      begin();
    }
  };
}

// ---------- reading aloud ----------
const SAY = [
  [/(\d)\s*[–—-]\s*(\d)/g, '$1 to $2'],
  [/(\d)\s*½/g, '$1 and a half'], [/½/g, 'half'], [/¼/g, 'a quarter'], [/¾/g, 'three quarters'],
  [/⅓/g, 'a third'], [/⅔/g, 'two thirds'], [/⅛/g, 'an eighth'],
  [/°\s*F\b/g, ' degrees'], [/°\s*C\b/g, ' degrees Celsius'], [/°/g, ' degrees'],
  [/\btbsp\b\.?/gi, 'tablespoons'], [/\btsp\b\.?/gi, 'teaspoons'], [/\boz\b\.?/gi, 'ounces'],
  [/\blbs?\b\.?/gi, 'pounds'], [/\bmin\b\.?/gi, 'minutes'], [/\bhr\b\.?/gi, 'hour'], [/&/g, ' and ']
];
export function forSpeech(text) {
  let t = String(text || '');
  for (const [re, to] of SAY) t = t.replace(re, to);
  return t.replace(/\s+/g, ' ').trim();
}

let voice = null;
function pickVoice() {
  if (voice || !speechSupported) return voice;
  const all = speechSynthesis.getVoices() || [];
  const lang = (navigator.language || 'en-US').toLowerCase();
  voice = all.find(v => v.lang?.toLowerCase() === lang && /enhanced|premium|natural/i.test(v.name))
    || all.find(v => v.lang?.toLowerCase() === lang && v.default)
    || all.find(v => v.lang?.toLowerCase() === lang)
    || all.find(v => /^en/i.test(v.lang)) || null;
  return voice;
}
if (speechSupported) speechSynthesis.addEventListener?.('voiceschanged', () => { voice = null; pickVoice(); });

let speakId = 0;
/** Reads text aloud. onDone runs once, when it finishes, is cut off, or can't play. */
export function speak(text, onDone = () => {}) {
  const id = ++speakId;
  let finished = false;
  const done = () => { if (finished) return; finished = true; clearTimeout(guard); onDone(id === speakId); };
  if (!speechSupported) { onDone(false); return; }
  const said = forSpeech(text);
  // Phones sometimes never report the end, so stop waiting after a generous guess.
  const guard = setTimeout(done, 2500 + said.length * 85);
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(said);
    const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; }
    u.rate = 1; u.pitch = 1;
    u.onend = done; u.onerror = done;
    speechSynthesis.speak(u);
  } catch { done(); }
}
/** A silent word inside a tap, so phones let the page talk later. */
export function primeSpeech() {
  if (!speechSupported) return;
  try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch {}
}
export function hush() { speakId++; if (speechSupported) try { speechSynthesis.cancel(); } catch {} }
export const speaking = () => speechSupported && speechSynthesis.speaking;
