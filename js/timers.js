// Kitchen timers. They live on this device only and keep counting if the page reloads,
// because each one stores the moment it ends rather than a running count.
import { formatClock } from './core.js?v=6';

const LSK = 'rb.timers';
const MAX = 8;
let timers = load();          // [{ id, label, sub, recipeId, total, endsAt, left, paused, done }]
let el, tickId = 0, ringId = 0, ringUntil = 0, audio = null, wake = null, onChange = () => {};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = p => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
  play: svg('<path d="M7 4.5v15l12-7.5z" style="fill:currentColor"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  bell: svg('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>')
};

function load() {
  try { const t = JSON.parse(localStorage.getItem(LSK)); return Array.isArray(t) ? t : []; } catch { return []; }
}
function persist() { localStorage.setItem(LSK, JSON.stringify(timers)); }
const leftOf = t => (t.done ? 0 : t.paused ? t.left : Math.max(0, (t.endsAt - Date.now()) / 1000));

export function initTimers(container, { changed } = {}) {
  el = container;
  if (changed) onChange = changed;
  el.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    tick();
    if (timers.some(t => !t.done)) holdWake(true);
  });
  // Timers that ran out while the app was closed show as done, without sound until a tap.
  for (const t of timers) if (!t.done && !t.paused && t.endsAt <= Date.now()) t.done = true;
  render();
}

export const timerCount = () => timers.length;

/** Starts a timer. Call it from a tap, so the phone lets the timer make a sound later. */
export function startTimer({ seconds, label, sub = '', recipeId = '' }) {
  unlockAudio();
  seconds = Math.max(1, Math.round(seconds));
  if (timers.length >= MAX) timers.shift();
  const t = { id: Math.random().toString(36).slice(2, 9), label, sub, recipeId, total: seconds, endsAt: Date.now() + seconds * 1000, left: seconds, paused: false, done: false };
  timers.push(t);
  persist(); render(); holdWake(true);
  return t;
}

function onClick(e) {
  const b = e.target.closest('[data-t]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  unlockAudio();
  const t = timers.find(x => x.id === b.dataset.id);
  const act = b.dataset.t;
  if (act === 'stopAll') { timers = timers.filter(x => !x.done); }
  else if (!t) return;
  else if (act === 'pause') { t.left = leftOf(t); t.paused = true; }
  else if (act === 'resume') { t.endsAt = Date.now() + t.left * 1000; t.paused = false; }
  else if (act === 'add') {
    if (t.paused) t.left += 60; else t.endsAt += 60000;
    t.total += 60;
  }
  else if (act === 'cancel' || act === 'stop') timers = timers.filter(x => x !== t);
  else if (act === 'again') { t.done = false; t.paused = false; t.endsAt = Date.now() + t.total * 1000; }
  persist(); render();
}

function render() {
  if (!el) return;
  const any = timers.length > 0;
  document.body.classList.toggle('has-timers', any);
  const doneCount = timers.filter(t => t.done).length;
  el.innerHTML = any ? `<div class="tmr-list" role="region" aria-label="Timers">
    ${doneCount > 1 ? `<button class="tmr-stopall" data-t="stopAll">${I.bell} Stop all ${doneCount} timers</button>` : ''}
    ${timers.map(t => {
      const left = leftOf(t);
      const go = t.recipeId ? `href="#/r/${encodeURIComponent(t.recipeId)}"` : '';
      return `<div class="tmr${t.done ? ' done' : ''}${t.paused ? ' paused' : ''}" data-id="${t.id}">
        <a class="tmr-info" ${go}>
          <b class="tmr-time num" aria-live="off">${t.done ? 'Done' : formatClock(left)}</b>
          <span class="tmr-label">${esc(t.label)}${t.sub ? `<small>${esc(t.sub)}</small>` : ''}</span>
        </a>
        ${t.done
          ? `<button class="tmr-b ghost" data-t="again" data-id="${t.id}" aria-label="Restart timer">Again</button>
             <button class="tmr-b stop" data-t="stop" data-id="${t.id}">Stop</button>`
          : `<button class="tmr-b ghost" data-t="add" data-id="${t.id}" aria-label="Add a minute">+1 min</button>
             <button class="tmr-b round" data-t="${t.paused ? 'resume' : 'pause'}" data-id="${t.id}" aria-label="${t.paused ? 'Resume' : 'Pause'}">${t.paused ? I.play : I.pause}</button>
             <button class="tmr-b round x" data-t="cancel" data-id="${t.id}" aria-label="Cancel timer">${I.x}</button>`}
        <i class="tmr-bar" style="transform:scaleX(${t.done ? 1 : (1 - left / t.total).toFixed(4)})"></i>
      </div>`;
    }).join('')}</div>` : '';
  const running = timers.some(t => !t.done && !t.paused);
  if (running && !tickId) tickId = setInterval(tick, 250);
  if (!running && tickId) { clearInterval(tickId); tickId = 0; }
  if (doneCount && !ringId) startRing();
  if (!doneCount && ringId) stopRing();
  if (!timers.some(t => !t.done)) holdWake(false);
  updateTitle();
  onChange();
}

function tick() {
  let changed = false;
  for (const t of timers) {
    if (t.done || t.paused) continue;
    const left = leftOf(t);
    if (left <= 0) { t.done = true; changed = true; continue; }
    const row = el?.querySelector(`.tmr[data-id="${t.id}"]`);
    if (row) {
      row.querySelector('.tmr-time').textContent = formatClock(left);
      row.querySelector('.tmr-bar').style.transform = `scaleX(${(1 - left / t.total).toFixed(4)})`;
    }
  }
  if (changed) { persist(); render(); }
  else updateTitle();
}

let baseTitle = '';
function updateTitle() {
  if (!baseTitle) baseTitle = document.title.replace(/^⏰ .*? · /, '');
  const done = timers.find(t => t.done);
  if (done) { document.title = `⏰ ${done.label} · ${baseTitle}`; return; }
  const next = timers.filter(t => !t.paused).sort((a, b) => a.endsAt - b.endsAt)[0];
  document.title = next ? `${formatClock(leftOf(next))} · ${baseTitle}` : baseTitle;
}
export function setBaseTitle(t) { baseTitle = t; updateTitle(); }

// ---------- sound ----------
function unlockAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    // A silent blip inside the tap is what lets iPhones play the alarm later.
    const b = audio.createBuffer(1, 1, 22050), s = audio.createBufferSource();
    s.buffer = b; s.connect(audio.destination); s.start(0);
  } catch {}
}
function chime() {
  if (!audio) return;
  try {
    if (audio.state === 'suspended') audio.resume();
    const t0 = audio.currentTime + 0.02;
    [[1046.5, 0], [1318.5, 0.16], [1568, 0.32], [2093, 0.48]].forEach(([f, d]) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 1.1);
      o.connect(g).connect(audio.destination);
      o.start(t0 + d); o.stop(t0 + d + 1.2);
    });
  } catch {}
}
function startRing() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  ringUntil = Date.now() + 3 * 60 * 1000;
  const once = () => {
    if (Date.now() > ringUntil) { stopRing(false); return; }
    chime();
    try { navigator.vibrate?.([300, 120, 300]); } catch {}
  };
  once();
  ringId = setInterval(once, 2400);
}
function stopRing(clear = true) {
  clearInterval(ringId); ringId = clear ? 0 : -1;
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch {}
}

// ---------- keep the screen on while a timer runs ----------
async function holdWake(on) {
  try {
    if (on && !wake && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    } else if (!on && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}

/** Stops every timer that is ringing. Returns how many it stopped. */
export function silenceTimers() {
  const n = timers.filter(t => t.done).length;
  if (!n) return 0;
  timers = timers.filter(t => !t.done);
  persist(); render();
  return n;
}
