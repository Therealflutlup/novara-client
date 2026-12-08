'use strict';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
let state = null;

function toast(msg, error = false, ms = 4500) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'toast show' + (error ? ' error' : '');
  clearTimeout(t._h);
  t._h = setTimeout(() => (t.className = 'toast'), ms);
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Fenster
$('#btn-min').onclick = () => window.novara.minimize();
$('#btn-max').onclick = () => window.novara.maximize();
$('#btn-close').onclick = () => window.novara.close();

// Navigation
$$('.nav').forEach((b) => b.addEventListener('click', () => {
  $$('.nav').forEach((x) => x.classList.remove('active'));
  $$('.page').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  $('#page-' + b.dataset.page).classList.add('active');
}));

$$('[data-folder]').forEach((b) => b.addEventListener('click', () => window.novara.openFolder(b.dataset.folder)));

// Fortschritt
window.novara.onProgress((p) => {
  $('#progress-bar').style.width = p.percent + '%';
  $('#progress-text').textContent = p.text;
});

function setBusy(busy) {
  $('#play').disabled = busy;
  $('#reinstall').disabled = busy;
  $('#play').textContent = busy ? 'BITTE WARTEN …' : 'SPIELEN';
}

function showResult(res) {
  if (res.failed && res.failed.length) {
    toast('Fertig, aber nicht alles hat geklappt: ' + res.failed.join(' | '), true, 9000);
  }
}

$('#play').addEventListener('click', async () => {
  setBusy(true);
  try {
    const res = await window.novara.play();
    $('#progress-text').textContent = `${res.message} – Profil „Novara Client“ wählen und Spielen drücken.`;
    showResult(res);
    if (!res.failed || !res.failed.length) toast('Alles bereit! Wähle im Minecraft Launcher das Profil „Novara Client“.');
  } catch (e) {
    $('#progress-text').textContent = 'Fehler';
    toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true, 10000);
  } finally {
    setBusy(false);
  }
});

$('#reinstall').addEventListener('click', async () => {
  await saveForm();
  setBusy(true);
  try {
    const res = await window.novara.install();
    toast(`Installiert: Fabric ${res.loader}, Novara ${res.novara}`);
    showResult(res);
  } catch (e) {
    toast(String(e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), true, 10000);
  } finally {
    setBusy(false);
  }
});

// Einstellungen
function fillForm(s) {
  $('#ram').value = s.ram;
  $('#ram-value').textContent = s.ram + ' GB';
  $('#backendUrl').value = s.backendUrl;
  $('#githubRepo').value = s.githubRepo;
  $('#localModJar').value = s.localModJar;
  $('#mcDir').value = s.mcDir;
  $('#mcDir').placeholder = state.defaults.mcDir;
  $('#instanceDir').value = s.instanceDir;
  $('#instanceDir').placeholder = state.defaults.instanceDir;
  $('#closeOnLaunch').checked = !!s.closeOnLaunch;
}

$('#ram').addEventListener('input', () => ($('#ram-value').textContent = $('#ram').value + ' GB'));

async function saveForm() {
  const s = state.settings;
  s.ram = Number($('#ram').value);
  s.backendUrl = $('#backendUrl').value.trim() || 'https://linux-therealflutlup.tailafcfe1.ts.net:8443';
  s.githubRepo = $('#githubRepo').value.trim();
  s.localModJar = $('#localModJar').value.trim().replace(/^"|"$/g, '');
  s.mcDir = $('#mcDir').value.trim();
  s.instanceDir = $('#instanceDir').value.trim();
  s.closeOnLaunch = $('#closeOnLaunch').checked;
  await window.novara.saveSettings(s);
}

$('#save').addEventListener('click', async () => {
  await saveForm();
  $('#save-msg').textContent = 'Gespeichert ✓';
  setTimeout(() => ($('#save-msg').textContent = ''), 2500);
  loadBackend();
});

// Mods
function renderMods() {
  $('#mods-required').innerHTML = state.required.map((m) => `
    <div class="mod"><div><b>${esc(m.name)}</b><p>${esc(m.desc)}</p></div><span class="badge">✓ aktiv</span></div>`).join('');
  $('#mods-optional').innerHTML = state.optional.map((m) => {
    const on = state.settings.optional[m.slug] !== undefined ? state.settings.optional[m.slug] : m.default;
    return `<div class="mod"><div><b>${esc(m.name)}</b><p>${esc(m.desc)}</p></div>
      <label class="switch"><input type="checkbox" data-slug="${esc(m.slug)}" ${on ? 'checked' : ''}><span></span></label></div>`;
  }).join('');
  $$('#mods-optional input').forEach((i) => i.addEventListener('change', async () => {
    state.settings.optional[i.dataset.slug] = i.checked;
    await window.novara.saveSettings(state.settings);
    toast('Wird beim nächsten Start übernommen.');
  }));
}

// Backend: Status, News, Capes
async function loadBackend() {
  const st = $('#server-status');
  try {
    const r = await window.novara.news();
    st.className = 'server-status ' + (r.online ? 'ok' : 'bad');
    st.querySelector('span').textContent = r.online ? `Online • ${r.players} Spieler` : 'Server nicht erreichbar';
    $('#news').innerHTML = r.news.length
      ? r.news.map((n) => `<article><time>${esc(n.date)}</time><h4>${esc(n.title)}</h4><p>${esc(n.text)}</p></article>`).join('')
      : '<p class="muted">Keine Neuigkeiten – oder der Novara-Server ist nicht erreichbar.</p>';
    $('#capes').innerHTML = r.capes.length
      ? r.capes.map((c) => `<div class="cape"><div class="img" style="background-image:url('${esc(r.base)}/capes/${esc(c.id)}.png')"></div><b>${esc(c.name)}</b></div>`).join('')
      : '<p class="muted">Keine Capes gefunden. Lege PNG-Dateien (64×32) in den Ordner <b>backend/capes</b>.</p>';
  } catch {
    st.className = 'server-status bad';
    st.querySelector('span').textContent = 'Server nicht erreichbar';
  }
}

(async function init() {
  state = await window.novara.getSettings();
  $('#game-version').textContent = state.gameVersion;
  fillForm(state.settings);
  renderMods();
  loadBackend();
  setInterval(loadBackend, 60_000);
})();
