const ID = 'yt-live-transcript';
const BTN = 'ylt-btn';
const SHOW = 'ylt-show';
const ICON_TUNE = 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z';
const ICON_CLOSE = 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z';
let settings = DEFAULTS;
let cues = [];
let lang = 'en'; // language of the original track
let current = -1;
let lastScroll = 0;
let runId = 0;
let weMuted = false;
let voices = [];

const wantsTranslation = (s) => s.primary === 'translated' || s.showSecondary;

const fmt = (s) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(Math.floor(s % 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

const waitFor = (sel, tries) =>
  new Promise((ok) => {
    let n = 0;
    const t = setInterval(() => {
      const el = document.querySelector(sel);
      if (el || ++n > tries) {
        clearInterval(t);
        ok(el);
      }
    }, 200);
  });

// shortcut: the web player's caption URLs need a PO token (empty body), so we ask the
// Android client, which doesn't; if YouTube retires this clientVersion, bump it.
async function fetchCues(videoId) {
  // no cookies here: the Android client doesn't expect a signed-in web session.
  // The caption fetches below DO need them (tlang answers 429 without).
  const res = await fetch('/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    credentials: 'omit',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      context: { client: { clientName: 'ANDROID', clientVersion: '20.10.38', hl: 'en' } },
      videoId,
    }),
  });
  const player = await res.json();
  const tracks = player.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
  const track =
    tracks.find((t) => t.languageCode.startsWith('en') && !t.kind) || // manual English
    tracks.find((t) => t.languageCode.startsWith('en')) || // auto-generated English
    tracks[0];
  if (!track) throw new Error(player.playabilityStatus?.reason || 'el video no tiene subtítulos');

  const url = track.baseUrl.replace(/&fmt=[^&]*/, '') + '&fmt=json3';
  const load = async (u) => {
    const res = await fetch(u);
    if (!res.ok) throw new Error(`YouTube respondió ${res.status}`);
    const body = await res.text();
    if (!body) throw new Error('YouTube devolvió los subtítulos vacíos');
    return JSON.parse(body)
      .events.filter((e) => e.segs)
      .map((e) => ({ t: e.tStartMs / 1000, text: e.segs.map((s) => s.utf8).join('').replace(/\s+/g, ' ').trim() }))
      .filter((c) => c.text);
  };
  const found = await load(url);
  const result = { lang: track.languageCode, cues: found };
  if (!wantsTranslation(settings) || !track.isTranslatable || track.languageCode.startsWith(settings.targetLang)) return result;
  // the translated track keeps the same start times, so match by time; no translation is not fatal
  try {
    const tr = new Map((await load(`${url}&tlang=${settings.targetLang}`)).map((c) => [c.t, c.text]));
    for (const c of found) c.tr = tr.get(c.t);
  } catch (e) {
    result.warn = `sin traducción (${e.message})`;
  }
  return result;
}

// shortcut: layout is checked once at mount, not on resize; press TR to re-place the panel.
function place(panel) {
  const side = document.querySelector('#secondary');
  const beside = side && side.offsetWidth > 0 && side.getBoundingClientRect().left > innerWidth / 2;
  if (beside) {
    document.querySelector('#secondary-inner').prepend(panel);
  } else {
    panel.classList.add('ylt-float');
    document.body.append(panel);
  }
}

function iconButton(title, pathData, onClick) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const btn = document.createElement('button');
  btn.className = 'ylt-icon';
  btn.title = title;
  btn.setAttribute('aria-label', title);
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  const path = document.createElementNS(svgNS, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', pathData);
  svg.append(path);
  btn.append(svg);
  btn.addEventListener('click', onClick);
  return btn;
}

// hidden is stored (not just a page flag) so it stays hidden on the next video and in other tabs
const setHidden = (hidden) => chrome.storage.local.set({ hidden });

function applyStyle() {
  const panel = document.getElementById(ID);
  if (!panel) return;
  panel.hidden = settings.hidden;
  const show = document.getElementById(SHOW);
  if (show) show.hidden = !settings.hidden;
  panel.style.setProperty('--ylt-size', `${settings.fontSize}px`);
  panel.style.setProperty('--ylt-hl', settings.highlight);
  panel.classList.toggle('ylt-notimes', !settings.showTimes);
}

// when the translation is missing the original fills the first line, so a row is never empty
function lines(c) {
  const [a, b] = settings.primary === 'original' ? [c.text, c.tr] : [c.tr, c.text];
  return [a || b, a && settings.showSecondary ? b : ''];
}

function render() {
  const list = document.querySelector(`#${ID} .ylt-list`);
  if (!list || !cues.length) return;
  list.replaceChildren(
    ...cues.map((c, i) => {
      const row = document.createElement('div');
      row.className = 'ylt-cue';
      row.dataset.i = i;
      const time = document.createElement('time');
      time.textContent = fmt(c.t);
      const body = document.createElement('div');
      const [first, second] = lines(c);
      body.append(first);
      if (second) {
        const el = document.createElement('div');
        el.className = 'ylt-2';
        el.textContent = second;
        body.append(el);
      }
      row.append(time, body);
      return row;
    })
  );
  current = -1;
  follow(document.querySelector('video')?.currentTime ?? 0);
}

async function mount() {
  const run = ++runId;
  document.getElementById(ID)?.remove();
  document.getElementById(SHOW)?.remove();
  speechSynthesis.cancel();
  cues = [];
  current = -1;
  applyDub();

  const videoId = new URL(location.href).searchParams.get('v');
  if (location.pathname !== '/watch' || !videoId) return;

  addButton();
  await waitFor('#secondary-inner', 30);
  if (run !== runId) return;

  const panel = document.createElement('div');
  panel.id = ID;
  const head = document.createElement('div');
  head.className = 'ylt-head';
  const title = document.createElement('span');
  title.textContent = 'Transcripción';
  const actions = document.createElement('div');
  actions.className = 'ylt-actions';
  actions.append(
    iconButton('Configuración', ICON_TUNE, () => chrome.runtime.sendMessage('options')),
    iconButton('Ocultar transcripción', ICON_CLOSE, () => setHidden(true))
  );
  head.append(title, actions);
  const list = document.createElement('div');
  list.className = 'ylt-list';
  list.textContent = 'Cargando…';
  panel.append(head, list);
  place(panel);

  // brings the panel back after "Ocultar"; the TR button in the player does the same
  const show = document.createElement('button');
  show.id = SHOW;
  show.textContent = 'Mostrar transcripción';
  show.addEventListener('click', () => setHidden(false));
  document.body.append(show);
  applyStyle();

  let found;
  try {
    found = await fetchCues(videoId);
    if (!found.cues.length) throw new Error('la transcripción está vacía');
  } catch (e) {
    if (run === runId) list.textContent = `No se pudo cargar la transcripción (${e.message}). Pulsa TR en el reproductor para reintentar.`;
    return;
  }
  if (run !== runId) return;

  ({ cues, lang } = found);
  if (found.warn) title.textContent = `Transcripción · ${found.warn}`;
  render();

  list.addEventListener('click', (e) => {
    const row = e.target.closest('.ylt-cue');
    if (row) document.querySelector('video').currentTime = cues[row.dataset.i].t;
  });
  // user scrolling pauses auto-follow for a few seconds
  for (const ev of ['wheel', 'touchstart']) list.addEventListener(ev, () => (lastScroll = Date.now()), { passive: true });
}

// TR button in the player bar: hide/show the panel, or (re)load it when it has nothing to show
function toggle() {
  if (cues.length) return setHidden(!settings.hidden);
  setHidden(false);
  mount();
}

async function addButton() {
  const bar = await waitFor('.ytp-right-controls', 50);
  if (!bar || document.getElementById(BTN)) return;
  const btn = document.createElement('button');
  btn.id = BTN;
  btn.className = 'ytp-button';
  btn.title = 'Transcripción (mostrar / ocultar / reintentar)';
  btn.textContent = 'TR';
  btn.addEventListener('click', toggle);
  bar.prepend(btn);
}

// highlights the cue at `time`; returns true when the active cue changed
function follow(time) {
  const i = cues.findLastIndex((c) => c.t <= time);
  if (i === current) return false;
  const list = document.querySelector(`#${ID} .ylt-list`);
  list.children[current]?.classList.remove('on');
  current = i;
  const row = list.children[i];
  if (!row) return true;
  row.classList.add('on');
  if (settings.autoScroll && Date.now() - lastScroll > 3000) {
    list.scrollTo({ top: row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2, behavior: 'smooth' });
  }
  return true;
}

// Dubbing = browser speech synthesis reading the primary line, original audio muted.
// shortcut: no real lip-sync; speed is fitted to the cue length (max 3x) and a phrase that
// still doesn't fit is cut when the next one starts.
function speak(cue, next, video) {
  const translated = settings.primary === 'translated' && cue.tr;
  const text = translated ? cue.tr : cue.text;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = translated ? settings.targetLang : lang;
  const voice = voices.find((v) => v.name === settings.dubVoice && v.lang.toLowerCase().startsWith(u.lang.slice(0, 2)));
  if (voice) u.voice = voice;
  const secs = ((next ? next.t : cue.t + 4) - cue.t) / video.playbackRate;
  u.rate = Math.min(3, Math.max(0.5, Math.max(1, text.length / 15 / secs) * settings.dubRate));
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

function applyDub() {
  if (!settings.dub) speechSynthesis.cancel();
  const video = document.querySelector('video');
  if (!video) return;
  if (settings.dub && settings.dubMuteOriginal) {
    video.muted = weMuted = true;
  } else if (weMuted) {
    video.muted = weMuted = false;
  }
}

async function onSettings(changes) {
  const prev = settings;
  settings = await chrome.storage.local.get(DEFAULTS);
  if (Object.keys(changes).every((k) => k === 'hidden')) return applyStyle(); // no need to rebuild the list
  if (settings.targetLang !== prev.targetLang || (wantsTranslation(settings) && !wantsTranslation(prev))) {
    mount(); // needs a translation we don't have yet
  } else {
    applyStyle();
    render();
  }
  applyDub();
}

// timeupdate doesn't bubble, but a capture listener on document survives YouTube swapping the <video>
document.addEventListener(
  'timeupdate',
  (e) => {
    if (!cues.length || e.target.tagName !== 'VIDEO' || document.querySelector('.ad-showing')) return;
    if (follow(e.target.currentTime) && settings.dub && !e.target.paused && current >= 0) {
      speak(cues[current], cues[current + 1], e.target);
    }
  },
  true
);
for (const [ev, act] of [['pause', 'pause'], ['play', 'resume'], ['seeking', 'cancel']]) {
  document.addEventListener(ev, (e) => e.target.tagName === 'VIDEO' && settings.dub && speechSynthesis[act](), true);
}

const loadVoices = () => (voices = speechSynthesis.getVoices());
speechSynthesis.addEventListener('voiceschanged', loadVoices);
loadVoices();

chrome.storage.onChanged.addListener(onSettings);
document.addEventListener('yt-navigate-finish', mount);
chrome.storage.local.get(DEFAULTS).then((s) => {
  settings = s;
  mount();
});
