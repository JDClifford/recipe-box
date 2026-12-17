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

/**
 * A listener that keeps restarting itself, because phones end recognition after a pause.
 * status: off | starting | listening | paused | stopped | blocked | nomic | unsupported
 */
export function createListener({ onCommand = () => {}, onStatus = () => {} } = {}) {
  let rec = null, want = false, paused = false, running = false;
  let fails = 0, startedAt = 0, heardAny = false, lastAct = 0, retry = 0, status = voiceSupported ? 'off' : 'unsupported';
  const set = s => { if (s !== status) { status = s; onStatus(s); } };

  function make() {
    const r = new SR();
    const used = new Set();
    const lang = navigator.language || 'en-US';
    r.lang = /^en\b/i.test(lang) ? lang : 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.onstart = () => { if (r === rec && want && !paused) set('listening'); };
    r.onresult = e => {
      heardAny = true; fails = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        let cmd = '';
        for (let a = 0; a < res.length && !cmd; a++) cmd = commandFrom(res[a].transcript);
        if (!cmd || used.has(i)) continue;
        used.add(i);
        if (Date.now() - lastAct < 900) continue;
        lastAct = Date.now();
        onCommand(cmd);
        // Start fresh so the next command isn't stuck to this one.
        if (running && !paused) try { r.abort(); } catch {}
        break;
      }
    };
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { want = false; set('blocked'); }
      else if (e.error === 'audio-capture') { want = false; set('nomic'); }
    };
    r.onend = () => {
      if (r !== rec) return; // an older session that was already replaced
      running = false; rec = null;
      if (!want) { if (status === 'listening' || status === 'starting' || status === 'paused') set('off'); return; }
      if (paused) { set('paused'); return; }
      const quick = Date.now() - startedAt < 1500 && !heardAny;
      fails = quick ? fails + 1 : 0;
      if (fails >= 5) { want = false; set('stopped'); return; }
      clearTimeout(retry);
      retry = setTimeout(begin, quick ? 400 * fails : 120);
    };
    return r;
  }

  function begin() {
    if (!want || paused || running || document.visibilityState === 'hidden') return;
    try {
      rec = make(); heardAny = false; startedAt = Date.now();
      rec.start(); running = true;
      if (status !== 'listening') set('starting');
    } catch {
      running = false; rec = null;
      fails++;
      if (fails >= 5) { want = false; set('stopped'); return; }
      clearTimeout(retry); retry = setTimeout(begin, 500 * fails);
    }
  }

  return {
    get status() { return status; },
    get on() { return want; },
    /** Call from a tap the first time, so the browser can ask for the microphone. */
    start() {
      if (!voiceSupported) { set('unsupported'); return; }
      want = true; paused = false; fails = 0;
      if (running) { set('listening'); return; }
      begin();
    },
    stop() {
      want = false; paused = false; clearTimeout(retry);
      if (rec) try { rec.abort(); } catch {}
      running = false; rec = null;
      if (voiceSupported) set('off');
    },
    /** Stop listening for a moment, for example while a step is read aloud. */
    pause() {
      if (!want) return;
      paused = true; clearTimeout(retry);
      if (rec) try { rec.abort(); } catch {}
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
