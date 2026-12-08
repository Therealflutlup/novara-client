'use strict';

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.novara;

let state = { settings: {}, profiles: { profiles: [], selected: null }, account: null, novaraVersion: '1.21.4', running: false };
let overview = null;
let versionList = [];

const ICONS = ['✦', '⚔', '⛏', '🏹', '🛡', '🌲', '🔥', '❄', '⚡', '💎', '🐉', '🏰'];
const COLORS = ['#8b5cf6', '#22d3ee', '#f97316', '#ef4444', '#22c55e', '#eab308', '#ec4899', '#3b82f6', '#64748b'];
const ACCENTS = [['#8b5cf6', '#22d3ee'], ['#3b82f6', '#22d3ee'], ['#ef4444', '#f97316'], ['#22c55e', '#a3e635'], ['#ec4899', '#a78bfa'], ['#eab308', '#f97316'], ['#14b8a6', '#3b82f6']];
const BACKGROUNDS = [['nebula', 'Nebel'], ['ocean', 'Ozean'], ['sunset', 'Abend'], ['forest', 'Wald'], ['midnight', 'Nacht']];
const COSM_EMOJI = {
  hat: { crown: '👑', tophat: '🎩', halo: '😇', horns: '😈', partyhat: '🥳', catears: '🐱' },
  wings: { angel: '🕊', dragon: '🐉', fairy: '🧚', demon: '🦇' },
  pet: { dog: '🐶', cat: '🐱', fox: '🦊', parrot: '🦜', axolotl: '🦎', bee: '🐝', allay: '🧞', frog: '🐸', rabbit: '🐰', panda: '🐼' },
  aura: { hearts: '💕', notes: '🎵', flames: '🔥', stars: '✨', snow: '❄', magic: '🔮' },
};

// ---------------- Hilfen ----------------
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
function errText(e) { return String((e && e.message) || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); }
async function guard(fn) { try { return await fn(); } catch (e) { toast(errText(e), true, 9000); return undefined; } }
function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + ' Mio.' : n >= 1e3 ? Math.round(n / 1e3) + ' Tsd.' : String(n); }
function selectedProfile() { return state.profiles.profiles.find((p) => p.id === state.profiles.selected) || state.profiles.profiles[0]; }
function loaderName(p) { return p.loader === 'fabric' ? 'Fabric' : 'Vanilla'; }

// Fehlende Bilder (z. B. Mod-Icons) durch das Novara-Symbol ersetzen
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && !t.src.endsWith('icon.png')) t.src = 'icon.png';
}, true);

// ---------------- Fenster & Navigation ----------------
$('#btn-min').onclick = () => api.minimize();
$('#btn-max').onclick = () => api.maximize();
$('#btn-close').onclick = () => api.close();

function showPage(name) {
  $$('.nav').forEach((x) => x.classList.toggle('active', x.dataset.page === name));
  $$('.page').forEach((x) => x.classList.toggle('active', x.id === 'page-' + name));
  if (name === 'mods') renderMods();
  if (name === 'cosmetics') renderCosmetics();
}
$$('.nav').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));
$('#account-chip').onclick = () => showPage('settings');

$$('[data-folder]').forEach((b) => b.addEventListener('click', () => api.profiles.folder(selectedProfile().id, b.dataset.folder)));

// ---------------- Design ----------------
function applyTheme() {
  const s = state.settings;
  document.documentElement.style.setProperty('--accent', s.accent);
  document.documentElement.style.setProperty('--accent2', s.accent2);
  document.body.dataset.bg = s.background;
}

// ---------------- Start ----------------
function renderHome() {
  const p = selectedProfile();
  $('#hero-profile').innerHTML = `<span style="color:${esc(p.color)}">${esc(p.icon)}</span> ${esc(p.name)}`;
  $('#hero-sub').textContent = `Minecraft ${p.version} • ${loaderName(p)}${p.novara ? ' • Novara Client' : ''}${p.performance ? ' • FPS-Paket' : ''} • ${(p.mods || []).length} eigene Inhalte`;
  $('#profile-select').innerHTML = state.profiles.profiles.map((x) =>
    `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.icon)} ${esc(x.name)} – ${esc(x.version)} ${esc(loaderName(x))}</option>`).join('');
  setRunning(state.running);
}

$('#profile-select').addEventListener('change', async (e) => {
  state.profiles = await api.profiles.select(e.target.value);
  renderAll();
});

function setRunning(r) {
  state.running = r;
  const b = $('#play');
  b.classList.toggle('running', r);
  b.textContent = r ? 'BEENDEN' : 'SPIELEN';
  b.disabled = false;
}

api.on('progress', (p) => {
  const bar = $('.progress');
  bar.classList.toggle('indeterminate', p.percent == null);
  if (p.percent != null) $('#progress-bar').style.width = p.percent + '%';
  $('#progress-text').textContent = p.text;
});
api.on('game:state', (s) => {
  setRunning(s.running);
  if (!s.running) {
    $('#progress-text').textContent = s.code && s.code !== 0 ? `Minecraft wurde beendet (Code ${s.code}) – Details unter Logs` : 'Bereit';
    $('#progress-bar').style.width = '0%';
  }
});

$('#play').addEventListener('click', async () => {
  if (state.running) { api.stop(); return; }
  const b = $('#play');
  b.disabled = true;
  b.textContent = 'BITTE WARTEN …';
  try {
    const res = await api.play(selectedProfile().id);
    if (res.note) toast(res.note, false, 8000);
    if (res.problems && res.problems.length) toast('Einige Inhalte konnten nicht geladen werden: ' + res.problems.join(' | '), true, 10000);
    if (res.mode === 'official') { b.disabled = false; b.textContent = 'SPIELEN'; }
  } catch (e) {
    toast(errText(e), true, 10000);
    $('#progress-text').textContent = 'Fehler';
    $('.progress').classList.remove('indeterminate');
    b.disabled = false;
    b.textContent = 'SPIELEN';
  }
});

// ---------------- Profile ----------------
function renderProfiles() {
  const sel = state.profiles.selected;
  $('#profile-grid').innerHTML = state.profiles.profiles.map((p) => `
    <div class="pcard ${p.id === sel ? 'selected' : ''}" data-id="${esc(p.id)}">
      <div class="picon" style="background:${esc(p.color)}">${esc(p.icon)}</div>
      <b>${esc(p.name)}${p.novara ? '<span class="badge">Novara</span>' : ''}</b>
      <small>Minecraft ${esc(p.version)} • ${esc(loaderName(p))} • ${(p.mods || []).length} Inhalte</small>
      <small>${p.lastPlayed ? 'Zuletzt gespielt: ' + new Date(p.lastPlayed).toLocaleDateString('de-DE') : 'Noch nie gespielt'}</small>
      <div class="pactions">
        <button class="ghost" data-act="select">Auswählen</button>
        <button class="ghost" data-act="edit">Bearbeiten</button>
      </div>
    </div>`).join('');
  $$('#profile-grid .pcard').forEach((c) => {
    c.querySelector('[data-act=select]').onclick = async () => { state.profiles = await api.profiles.select(c.dataset.id); renderAll(); toast('Profil ausgewählt'); };
    c.querySelector('[data-act=edit]').onclick = () => openProfileEditor(state.profiles.profiles.find((p) => p.id === c.dataset.id));
  });
}

let editing = null;
async function ensureVersions() {
  if (!versionList.length || versionList._snap !== state.settings.showSnapshots) {
    versionList = await guard(() => api.versions(state.settings.showSnapshots)) || [];
    versionList._snap = state.settings.showSnapshots;
  }
}

async function openProfileEditor(p) {
  editing = p ? JSON.parse(JSON.stringify(p)) : {
    name: 'Neues Profil', icon: '⚔', color: '#22d3ee', version: state.novaraVersion, loader: 'fabric',
    novara: true, performance: true, ram: state.settings.defaultRam, jvmArgs: '',
  };
  $('#pm-title').textContent = p ? 'Profil bearbeiten' : 'Neues Profil';
  $('#pm-name').value = editing.name;
  $('#pm-ram').value = editing.ram;
  $('#pm-ram-value').textContent = editing.ram + ' GB';
  $('#pm-jvm').value = editing.jvmArgs || '';
  $('#pm-loader').value = editing.loader;
  $('#pm-novara').checked = !!editing.novara;
  $('#pm-performance').checked = !!editing.performance;
  $('#pm-delete').classList.toggle('hidden', !p);
  $('#pm-duplicate').classList.toggle('hidden', !p);
  renderSwatches();
  $('#profile-modal').classList.remove('hidden');
  await ensureVersions();
  const opts = versionList.map((v) => `<option value="${esc(v.id)}">${esc(v.id)}${v.type === 'snapshot' ? ' (Snapshot)' : ''}${v.id === state.novaraVersion ? ' ✦' : ''}</option>`);
  if (!versionList.some((v) => v.id === editing.version)) opts.unshift(`<option value="${esc(editing.version)}">${esc(editing.version)}</option>`);
  $('#pm-version').innerHTML = opts.join('');
  $('#pm-version').value = editing.version;
  updateNovaraRow();
}

function renderSwatches() {
  $('#pm-icons').innerHTML = ICONS.map((i) => `<button class="swatch ${i === editing.icon ? 'active' : ''}" data-icon="${i}">${i}</button>`).join('');
  $('#pm-colors').innerHTML = COLORS.map((c) => `<button class="swatch ${c === editing.color ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`).join('');
  $$('#pm-icons .swatch').forEach((b) => (b.onclick = () => { editing.icon = b.dataset.icon; renderSwatches(); }));
  $$('#pm-colors .swatch').forEach((b) => (b.onclick = () => { editing.color = b.dataset.color; renderSwatches(); }));
}

function updateNovaraRow() {
  const fabric = $('#pm-loader').value === 'fabric';
  const novaraOk = fabric && $('#pm-version').value === state.novaraVersion;
  $('#pm-novara-row').classList.toggle('hidden', !novaraOk);
  $('#pm-perf-row').classList.toggle('hidden', !fabric);
}
$('#pm-loader').addEventListener('change', updateNovaraRow);
$('#pm-version').addEventListener('change', updateNovaraRow);
$('#pm-ram').addEventListener('input', () => ($('#pm-ram-value').textContent = $('#pm-ram').value + ' GB'));
$('#pm-cancel').onclick = () => $('#profile-modal').classList.add('hidden');
$('#new-profile').onclick = () => openProfileEditor(null);

$('#pm-save').onclick = () => guard(async () => {
  const old = state.profiles.profiles.find((p) => p.id === editing.id);
  const next = {
    ...editing, name: $('#pm-name').value.trim() || 'Profil', version: $('#pm-version').value, loader: $('#pm-loader').value,
    novara: $('#pm-novara').checked, performance: $('#pm-performance').checked, ram: Number($('#pm-ram').value), jvmArgs: $('#pm-jvm').value.trim(),
  };
  if (old && (old.version !== next.version || old.loader !== next.loader) && (old.mods || []).length) {
    if (!confirm('Durch den Versionswechsel werden die eigenen Mods dieses Profils entfernt. Fortfahren?')) return;
  }
  const saved = await api.profiles.save(next);
  state.profiles = await api.profiles.list();
  if (!old) state.profiles = await api.profiles.select(saved.id);
  $('#profile-modal').classList.add('hidden');
  renderAll();
  toast('Profil gespeichert');
});
$('#pm-delete').onclick = () => guard(async () => {
  if (!confirm(`Profil „${editing.name}“ samt Spielordner wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
  state.profiles = await api.profiles.remove(editing.id);
  $('#profile-modal').classList.add('hidden');
  renderAll();
});
$('#pm-duplicate').onclick = () => guard(async () => {
  await api.profiles.duplicate(editing.id);
  state.profiles = await api.profiles.list();
  $('#profile-modal').classList.add('hidden');
  renderAll();
  toast('Profil dupliziert');
});

// ---------------- Mods ----------------
let modTab = 'discover';
let modOffset = 0;
let modProfileId = null;

function modProfile() { return state.profiles.profiles.find((p) => p.id === modProfileId) || selectedProfile(); }

function renderMods() {
  if (!modProfileId) modProfileId = selectedProfile().id;
  $('#mods-profile').innerHTML = state.profiles.profiles.map((p) =>
    `<option value="${esc(p.id)}" ${p.id === modProfileId ? 'selected' : ''}>${esc(p.icon)} ${esc(p.name)} (${esc(p.version)} ${esc(loaderName(p))})</option>`).join('');
  const vanilla = modProfile().loader !== 'fabric';
  $('#mod-type').querySelector('option[value=mod]').disabled = vanilla;
  if (vanilla && $('#mod-type').value === 'mod') $('#mod-type').value = 'resourcepack';
  $('#mods-discover').classList.toggle('hidden', modTab !== 'discover');
  $('#mods-installed').classList.toggle('hidden', modTab !== 'installed');
  if (modTab === 'discover') searchMods(true); else renderInstalled();
}

$('#mods-profile').addEventListener('change', (e) => { modProfileId = e.target.value; renderMods(); });
$$('#mods-tabs .tab').forEach((t) => t.addEventListener('click', () => {
  modTab = t.dataset.tab;
  $$('#mods-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
  renderMods();
}));
let searchTimer;
$('#mod-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => searchMods(true), 350); });
$('#mod-type').addEventListener('change', () => searchMods(true));
$('#mod-sort').addEventListener('change', () => searchMods(true));
$('#mod-more').addEventListener('click', () => searchMods(false));

async function searchMods(reset) {
  const p = modProfile();
  if (reset) { modOffset = 0; $('#mod-results').innerHTML = '<p class="muted">Suche …</p>'; }
  const res = await guard(() => api.modrinth.search({
    query: $('#mod-search').value.trim(), type: $('#mod-type').value, gameVersion: p.version,
    loader: p.loader, offset: modOffset, limit: 20, sort: $('#mod-sort').value,
  }));
  if (!res) return;
  const installed = new Set((p.mods || []).map((m) => m.projectId));
  const html = res.hits.map((h) => `
    <div class="mod">
      <img src="${esc(h.icon || 'icon.png')}" alt="">
      <div class="info">
        <b>${esc(h.title)}</b> <span class="by">von ${esc(h.author)}</span>
        <p>${esc(h.description)}</p>
        <div class="stat">⬇ ${fmt(h.downloads)}</div>
      </div>
      <button class="${installed.has(h.id) ? 'ghost' : 'primary'}" data-id="${esc(h.id)}" ${installed.has(h.id) ? 'disabled' : ''}>${installed.has(h.id) ? 'Installiert ✓' : 'Installieren'}</button>
    </div>`).join('');
  if (reset) $('#mod-results').innerHTML = html || '<p class="muted">Nichts gefunden.</p>';
  else $('#mod-results').insertAdjacentHTML('beforeend', html);
  modOffset += res.hits.length;
  $('#mod-more').classList.toggle('hidden', modOffset >= res.total);
  $$('#mod-results button[data-id]').forEach((b) => {
    if (b._bound) return;
    b._bound = true;
    b.onclick = () => guard(async () => {
      b.disabled = true;
      b.textContent = 'Lädt …';
      await api.modrinth.install(p.id, b.dataset.id, $('#mod-type').value);
      state.profiles = await api.profiles.list();
      b.textContent = 'Installiert ✓';
      b.className = 'ghost';
      toast('Installiert – inklusive benötigter Abhängigkeiten');
    }).finally(() => { if (b.textContent === 'Lädt …') { b.disabled = false; b.textContent = 'Installieren'; } });
  });
}

function renderInstalled() {
  const p = modProfile();
  const mods = p.mods || [];
  const typeName = { mod: 'Mod', resourcepack: 'Ressourcenpaket', shader: 'Shader' };
  let html = '';
  if (p.novara) html += `<div class="mod"><img src="icon.png" alt=""><div class="info"><b>Novara Client</b><p>Wird automatisch installiert und aktuell gehalten</p></div><span class="badge">automatisch</span></div>`;
  if (p.performance) html += `<div class="mod"><img src="icon.png" alt=""><div class="info"><b>FPS-Paket</b><p>Fabric API, Sodium, Lithium, FerriteCore, Entity Culling, ImmediatelyFast, Mod Menu</p></div><span class="badge">automatisch</span></div>`;
  html += mods.map((m) => `
    <div class="mod">
      <img src="${esc(m.icon || 'icon.png')}" alt="">
      <div class="info"><b>${esc(m.title)}</b> <span class="by">${esc(typeName[m.type] || 'Mod')} • ${esc(m.version)}</span><p>${esc(m.filename)}</p></div>
      <label class="switch"><input type="checkbox" data-id="${esc(m.projectId)}" ${m.enabled ? 'checked' : ''}><span></span></label>
      <button class="danger" data-remove="${esc(m.projectId)}">Entfernen</button>
    </div>`).join('');
  $('#installed-list').innerHTML = html || '<p class="muted">Noch keine eigenen Inhalte. Unter „Entdecken“ findest du tausende Mods von Modrinth.</p>';
  $$('#installed-list input[data-id]').forEach((i) => (i.onchange = () => guard(async () => {
    await api.mods.toggle(p.id, i.dataset.id, i.checked);
    state.profiles = await api.profiles.list();
  })));
  $$('#installed-list [data-remove]').forEach((b) => (b.onclick = () => guard(async () => {
    await api.mods.remove(p.id, b.dataset.remove);
    state.profiles = await api.profiles.list();
    renderInstalled();
  })));
}

// ---------------- Cosmetics ----------------
let cosmSlot = 'cape';
let ownCosmetics = null;

$$('#cosm-tabs .tab').forEach((t) => t.addEventListener('click', () => {
  cosmSlot = t.dataset.slot;
  $$('#cosm-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
  renderCosmetics();
}));

async function renderCosmetics() {
  if (!overview || !overview.catalog) {
    $('#cosm-grid').innerHTML = '<p class="muted">Der Novara-Dienst ist gerade nicht erreichbar.</p>';
    return;
  }
  const canSelect = !!state.account;
  $('#cosm-hint').textContent = canSelect
    ? 'Klick auf ein Cosmetic, um es anzulegen. Alle Novara-Spieler sehen deine Auswahl.'
    : 'Auswählen kannst du im Spiel (Rechte Shift → Cosmetics) – oder hier, sobald du im Launcher angemeldet bist.';
  if (canSelect && ownCosmetics === null) ownCosmetics = (await api.cosmetics.own().catch(() => ({}))) || {};
  const own = (ownCosmetics || {})[cosmSlot] || '';
  const key = { cape: 'capes', hat: 'hats', wings: 'wings', pet: 'pets', aura: 'auras' }[cosmSlot];
  const items = [{ id: '', name: 'Nichts' }, ...(overview.catalog[key] || [])];
  $('#cosm-grid').innerHTML = items.map((it, idx) => {
    let visual;
    if (!it.id) visual = '<div class="emoji">∅</div>';
    else if (cosmSlot === 'cape') {
      const anim = it.animated ? `style="background-image:url('${esc(overview.capeBase + it.id)}.png');animation:capeanim${idx} 0.8s steps(8) infinite"` : `style="background-image:url('${esc(overview.capeBase + it.id)}.png')"`;
      visual = `<div class="cape" ${anim}></div>`;
      if (it.animated) visual += `<style>@keyframes capeanim${idx}{from{background-position:-6px -6px}to{background-position:-6px -1542px}}</style>`;
    } else visual = `<div class="emoji">${(COSM_EMOJI[cosmSlot] || {})[it.id] || '✦'}</div>`;
    return `<button class="citem ${it.id === own && canSelect ? 'selected' : ''}" data-id="${esc(it.id)}" ${canSelect ? '' : 'disabled'}>
      ${visual}<b>${esc(it.name)}</b>${it.animated ? '<small>animiert</small>' : ''}</button>`;
  }).join('');
  $$('#cosm-grid .citem').forEach((b) => (b.onclick = () => guard(async () => {
    await api.cosmetics.select(cosmSlot, b.dataset.id);
    ownCosmetics = { ...(ownCosmetics || {}), [cosmSlot]: b.dataset.id || null };
    renderCosmetics();
    toast('Gespeichert – im Spiel sichtbar, sobald du verbunden bist');
  })));
}

// ---------------- Konto ----------------
function renderAccount() {
  const a = state.account;
  $('#account-name').textContent = a ? a.name : 'Nicht angemeldet';
  $('#account-sub').textContent = a ? 'Microsoft-Konto' : 'Klicken zum Anmelden';
  $('#account-avatar').src = a ? `https://mc-heads.net/avatar/${a.uuid}/64` : 'icon.png';
  $('#acc-box').innerHTML = a
    ? `<div class="acc-row"><img src="https://mc-heads.net/avatar/${esc(a.uuid)}/64" alt=""><div><b>${esc(a.name)}</b><div class="muted">Angemeldet</div></div></div><button class="ghost" id="acc-logout">Abmelden</button>`
    : `<p class="muted">Melde dich an, um Minecraft direkt aus dem Novara Launcher zu starten.</p><div class="row"><button class="primary" id="acc-login">Mit Microsoft anmelden</button></div>`;
  const lo = $('#acc-logout');
  if (lo) lo.onclick = () => guard(async () => { await api.auth.logout(); state.account = null; ownCosmetics = null; renderAccount(); });
  const li = $('#acc-login');
  if (li) li.onclick = startLogin;
}

let loginUrl = '';
async function startLogin() {
  await saveSettingsFromForm();
  const res = await guard(() => api.auth.login());
  if (!res) return;
  loginUrl = res.url;
  $('#login-code').textContent = res.userCode;
  $('#login-status').textContent = 'Warte auf Bestätigung …';
  $('#login-modal').classList.remove('hidden');
}
$('#login-copy').onclick = () => { navigator.clipboard.writeText($('#login-code').textContent); toast('Code kopiert'); };
$('#login-open').onclick = () => api.openUrl(loginUrl);
$('#login-cancel').onclick = () => { api.auth.cancel(); $('#login-modal').classList.add('hidden'); };
api.on('auth:done', (acc) => {
  $('#login-modal').classList.add('hidden');
  state.account = acc;
  ownCosmetics = null;
  renderAccount();
  toast(`Angemeldet als ${acc.name}`);
});
api.on('auth:error', (e) => {
  $('#login-modal').classList.add('hidden');
  toast(e.message, true, 12000);
});

// ---------------- Einstellungen ----------------
function fillSettings() {
  const s = state.settings;
  $('#set-clientId').value = s.clientId || '';
  $('#set-startMode').value = s.startMode;
  $('#set-afterLaunch').value = s.afterLaunch;
  $('#set-defaultRam').value = s.defaultRam;
  $('#ram-value').textContent = s.defaultRam + ' GB';
  $('#set-width').value = s.width || '';
  $('#set-height').value = s.height || '';
  $('#set-fullscreen').checked = !!s.fullscreen;
  $('#set-showSnapshots').checked = !!s.showSnapshots;
  $('#accent-swatches').innerHTML = ACCENTS.map(([a, b]) =>
    `<button class="swatch ${a === s.accent ? 'active' : ''}" data-a="${a}" data-b="${b}" style="background:linear-gradient(135deg,${a},${b})"></button>`).join('')
    + `<input type="color" id="accent-custom" value="${esc(s.accent)}" title="Eigene Farbe">`;
  $('#bg-swatches').innerHTML = BACKGROUNDS.map(([id, name]) => `<button class="swatch wide ${id === s.background ? 'active' : ''}" data-bg="${id}">${name}</button>`).join('');
  $$('#accent-swatches .swatch').forEach((b) => (b.onclick = () => { s.accent = b.dataset.a; s.accent2 = b.dataset.b; applyTheme(); saveSettingsFromForm(); fillSettings(); }));
  $('#accent-custom').oninput = (e) => { s.accent = e.target.value; applyTheme(); };
  $('#accent-custom').onchange = () => { saveSettingsFromForm(); fillSettings(); };
  $$('#bg-swatches .swatch').forEach((b) => (b.onclick = () => { s.background = b.dataset.bg; applyTheme(); saveSettingsFromForm(); fillSettings(); }));
}

async function saveSettingsFromForm() {
  const s = state.settings;
  s.clientId = $('#set-clientId').value.trim();
  s.startMode = $('#set-startMode').value;
  s.afterLaunch = $('#set-afterLaunch').value;
  s.defaultRam = Number($('#set-defaultRam').value);
  s.width = Number($('#set-width').value) || 0;
  s.height = Number($('#set-height').value) || 0;
  s.fullscreen = $('#set-fullscreen').checked;
  s.showSnapshots = $('#set-showSnapshots').checked;
  state.settings = await api.saveSettings(s);
}
['#set-clientId', '#set-startMode', '#set-afterLaunch', '#set-defaultRam', '#set-width', '#set-height', '#set-fullscreen', '#set-showSnapshots']
  .forEach((id) => $(id).addEventListener('change', saveSettingsFromForm));
$('#set-defaultRam').addEventListener('input', () => ($('#ram-value').textContent = $('#set-defaultRam').value + ' GB'));

// ---------------- Novara-Dienst ----------------
async function loadOverview() {
  overview = await api.overview().catch(() => null);
  const st = $('#server-status');
  const online = overview && overview.online;
  st.className = 'server-status ' + (online ? 'ok' : 'bad');
  st.querySelector('span').textContent = online ? `Online • ${overview.players} Spieler` : 'Novara-Dienst offline';
  $('#news').innerHTML = online && overview.news.length
    ? overview.news.map((n) => `<article><time>${esc(n.date)}</time><h4>${esc(n.title)}</h4><p>${esc(n.text)}</p></article>`).join('')
    : '<p class="muted">Gerade keine Neuigkeiten.</p>';
  if ($('#page-cosmetics').classList.contains('active')) renderCosmetics();
}

function renderAll() {
  renderHome();
  renderProfiles();
  if ($('#page-mods').classList.contains('active')) renderMods();
}

(async function init() {
  const data = await api.init();
  state = { ...state, ...data };
  applyTheme();
  fillSettings();
  renderAccount();
  renderAll();
  $('#about').textContent = `Novara Launcher ${data.version} • Novara Client für Minecraft ${data.novaraVersion}`;
  loadOverview();
  setInterval(loadOverview, 60_000);
})();
