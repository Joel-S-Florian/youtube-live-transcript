const form = document.querySelector('form');
const voiceSel = form.elements.dubVoice;
let saved;

const valueOf = (el) => (el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value);
const showOutputs = () =>
  form.querySelectorAll('input[type=range]').forEach((r) => (r.nextElementSibling.value = r.value + r.dataset.unit));

// the sample uses the same rules as the real panel (see lines() in content.js)
const SAMPLES = [
  ['Trust that the dots will somehow connect.', 'Confía en que los puntos se conectarán de algún modo.'],
  ['You have to trust in something.', 'Tienes que confiar en algo.'],
];
function showPreview() {
  const f = form.elements;
  const preview = document.getElementById('preview');
  preview.style.setProperty('--hl', f.highlight.value);
  preview.style.fontSize = `${f.fontSize.value}px`;
  preview.classList.toggle('no-times', !f.showTimes.checked);
  preview.classList.toggle('no-l2', !f.showSecondary.checked);
  preview.querySelectorAll('.cue').forEach((cue, i) => {
    const [orig, tr] = SAMPLES[i];
    const [a, b] = f.primary.value === 'original' ? [orig, tr] : [tr, orig];
    cue.querySelector('.l1').textContent = a;
    cue.querySelector('.l2').textContent = b;
  });
}

function fillVoices() {
  voiceSel.replaceChildren(
    new Option('Automática', ''),
    ...speechSynthesis.getVoices().map((v) => new Option(`${v.name} (${v.lang})`, v.name))
  );
  voiceSel.value = saved.dubVoice;
}

chrome.storage.local.get(DEFAULTS).then((s) => {
  saved = s;
  fillVoices();
  for (const el of form.elements) {
    if (el.name in s && el !== voiceSel) el[el.type === 'checkbox' ? 'checked' : 'value'] = s[el.name];
  }
  showOutputs();
  showPreview();
});
// voices load asynchronously in Chromium
speechSynthesis.addEventListener('voiceschanged', () => saved && fillVoices());

// 'change' (not 'input') so dragging a slider saves once, on release
form.addEventListener('change', (e) => {
  saved[e.target.name] = valueOf(e.target);
  chrome.storage.local.set({ [e.target.name]: saved[e.target.name] });
});
form.addEventListener('input', () => {
  showOutputs();
  showPreview();
});

form.elements.test.addEventListener('click', () => {
  const voice = speechSynthesis.getVoices().find((v) => v.name === voiceSel.value);
  const u = new SpeechSynthesisUtterance(voice?.lang.startsWith('en') ? 'Hello, this is a voice test.' : 'Hola, esto es una prueba de voz.');
  if (voice) [u.voice, u.lang] = [voice, voice.lang];
  u.rate = Number(form.elements.dubRate.value);
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
});
