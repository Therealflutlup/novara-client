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
  pet: { dog: '🐶', cat: '🐱', fox: '🦊', parrot: '🦜', axolotl: '🦎', bee: '🐝', allay: '🧞', frog: '🐸', rabbit: '🐰', panda: '🐼', minigolem: '🗿' },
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
function profileMenuHtml(current) {
  return state.profiles.profiles.map((x) => `
    <button data-pid="${esc(x.id)}" class="${x.id === current ? 'sel' : ''}">
      <span class="mi" style="background:${esc(x.color)}">${esc(x.icon)}</span>
      <span>${esc(x.name)}<small>${esc(loaderName(x))} ${esc(x.version)}</small></span>
    </button>`).join('') + '<hr><button data-pid="__manage"><span class="mi">▤</span><span>Profile verwalten</span></button>';
}

function bindProfileMenu(menu) {
  menu.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = async () => {
    menu.classList.add('hidden');
    if (b.dataset.pid === '__manage') { showPage('profiles'); return; }
    state.profiles = await api.profiles.select(b.dataset.pid);
    renderAll();
  }));
}

function renderHome() {
  const p = selectedProfile();
  $('#play-sub').textContent = `${loaderName(p)} ${p.version} • ${p.name}`;
  $('#stage-sub').textContent = p.novara ? 'Novara Client' : `${(p.mods || []).length} eigene Inhalte`;
  $('#top-profile-icon').textContent = p.icon;
  $('#top-profile-icon').style.color = p.color;
  $('#top-profile-name').textContent = p.name;
  $('#top-profile-menu').innerHTML = profileMenuHtml(p.id);
  $('#play-profile-menu').innerHTML = profileMenuHtml(p.id);
  bindProfileMenu($('#top-profile-menu'));
  bindProfileMenu($('#play-profile-menu'));
  setRunning(state.running);
}

function toggleMenu(menu, ev) {
  ev.stopPropagation();
  const open = menu.classList.contains('hidden');
  $$('.menu').forEach((m) => m.classList.add('hidden'));
  if (open) menu.classList.remove('hidden');
}
$('#top-profile').onclick = (e) => toggleMenu($('#top-profile-menu'), e);
$('#play-menu').onclick = (e) => toggleMenu($('#play-profile-menu'), e);
$('#account-chip').onclick = (e) => toggleMenu($('#account-menu'), e);
document.addEventListener('click', () => $$('.menu').forEach((m) => m.classList.add('hidden')));

function setRunning(r) {
  state.running = r;
  const b = $('#play');
  b.classList.toggle('running', r);
  $('#play-label').textContent = r ? 'BEENDEN' : 'SPIELEN';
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

async function play(server) {
  if (state.running) { api.stop(); return; }
  const b = $('#play');
  b.disabled = true;
  $('#play-label').textContent = 'BITTE WARTEN';
  showPage('home');
  try {
    const res = await api.play(selectedProfile().id, server || null);
    if (res.note) toast(res.note, false, 9000);
    if (res.problems && res.problems.length) toast('Einige Inhalte konnten nicht geladen werden: ' + res.problems.join(' | '), true, 10000);
    if (res.mode === 'official') { b.disabled = false; $('#play-label').textContent = 'SPIELEN'; }
  } catch (e) {
    toast(errText(e), true, 10000);
    $('#progress-text').textContent = 'Fehler';
    $('.progress').classList.remove('indeterminate');
    b.disabled = false;
    $('#play-label').textContent = 'SPIELEN';
  }
}
$('#play').addEventListener('click', () => play());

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
        <button class="ghost" data-act="folder" title="Spielordner öffnen">📁</button>
      </div>
    </div>`).join('');
  $$('#profile-grid .pcard').forEach((c) => {
    c.querySelector('[data-act=select]').onclick = async () => { state.profiles = await api.profiles.select(c.dataset.id); renderAll(); toast('Profil ausgewählt'); };
    c.querySelector('[data-act=edit]').onclick = () => openProfileEditor(state.profiles.profiles.find((p) => p.id === c.dataset.id));
    c.querySelector('[data-act=folder]').onclick = () => api.profiles.folder(c.dataset.id, '');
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
      ${visual}<b>${esc(it.name)}</b>${it.animated ? '<small>animiert</small>' : ''}${it.exclusive ? '<small>✦ exklusiv für dich</small>' : ''}</button>`;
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
  $('#account-name').textContent = a ? a.name : 'Anmelden';
  $('#account-avatar').src = a ? `https://mc-heads.net/avatar/${a.uuid}/64` : 'icon.png';
  $('#account-menu').innerHTML = a
    ? `<button disabled><span class="mi">✔</span><span>${esc(a.name)}<small>Microsoft-Konto</small></span></button><hr><button id="menu-logout"><span class="mi">⎋</span><span>Abmelden</span></button>`
    : `<button id="menu-login"><span class="mi">🔑</span><span>Mit Microsoft anmelden<small>für den eigenen Spielstart</small></span></button>`;
  const ml = $('#menu-login');
  if (ml) ml.onclick = startLogin;
  const mo = $('#menu-logout');
  if (mo) mo.onclick = () => guard(async () => { await api.auth.logout(); state.account = null; ownCosmetics = null; renderAccount(); loadSkin(); });
  $('#acc-box').innerHTML = a
    ? `<div class="acc-row"><img src="https://mc-heads.net/avatar/${esc(a.uuid)}/64" alt=""><div><b>${esc(a.name)}</b><div class="muted">Angemeldet</div></div></div><button class="ghost" id="acc-logout">Abmelden</button>`
    : `<p class="muted">Melde dich an, um Minecraft direkt aus dem Novara Launcher zu starten.</p><div class="row"><button class="primary" id="acc-login">Mit Microsoft anmelden</button></div>`;
  const lo = $('#acc-logout');
  if (lo) lo.onclick = () => guard(async () => { await api.auth.logout(); state.account = null; ownCosmetics = null; renderAccount(); loadSkin(); });
  const li = $('#acc-login');
  if (li) li.onclick = startLogin;
}

async function startLogin() {
  await saveSettingsFromForm();
  const res = await guard(() => api.auth.login());
  if (res) toast('Anmeldefenster geöffnet – melde dich mit deinem Microsoft-Konto an.');
}
api.on('auth:done', (acc) => {
  state.account = acc;
  ownCosmetics = null;
  renderAccount();
  loadSkin();
  toast(`Angemeldet als ${acc.name}`);
});
api.on('auth:error', (e) => {
  if (e.cancelled) return;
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
  st.querySelector('span').textContent = online ? `${overview.players} Novara-Spieler online` : 'Novara-Dienst offline';
  const news = online && overview.news.length ? overview.news.slice(0, 4) : [{ title: 'Willkommen bei Novara', text: 'Rechte Shift-Taste im Spiel öffnet das Novara-Menü.', date: '' }];
  const icons = ['✦', '🎉', '🛠', '🐾'];
  $('#news').innerHTML = news.map((n, i) => `
    <div class="ncard">
      ${n.image ? `<div class="nimg" style="background-image:url('${esc(n.image)}')"></div>` : `<div class="nimg gen">${icons[i % icons.length]}</div>`}
      <div class="nbody"><b>${esc(n.title)}</b>${n.date ? `<time>${esc(n.date)}</time>` : ''}<p>${esc(n.text)}</p></div>
    </div>`).join('');
  if ($('#page-cosmetics').classList.contains('active')) renderCosmetics();
}

// ---------------- 3D-Skin ----------------
let viewerHome = null, viewerSkins = null, currentSkin = null, previewBytes = null;

function makeViewer(canvas, w, h) {
  if (!window.skinview3d) return null;
  try {
    const v = new skinview3d.SkinViewer({ canvas, width: w, height: h });
    v.animation = new skinview3d.IdleAnimation();
    v.autoRotate = true;
    v.autoRotateSpeed = 0.6;
    v.controls.enableZoom = false;
    v.fov = 45;
    v.zoom = 0.85;
    v.globalLight.intensity = 3;
    v.cameraLight.intensity = 0.8;
    return v;
  } catch (e) {
    console.warn('3D-Ansicht nicht verfügbar', e);
    return null;
  }
}

function initSkinViewers() {
  viewerHome = makeViewer($('#skin-canvas'), 340, 400);
  viewerSkins = makeViewer($('#skin-canvas-2'), 380, 460);
  if (viewerSkins) viewerSkins.autoRotate = false;
  $$('[data-anim]').forEach((b) => (b.onclick = () => {
    if (!viewerSkins) return;
    const map = { idle: 'IdleAnimation', walk: 'WalkingAnimation', run: 'RunningAnimation', fly: 'FlyingAnimation' };
    viewerSkins.animation = new skinview3d[map[b.dataset.anim]]();
  }));
}

/** Animierte Capes (64x32*n): erstes Bild ausschneiden. */
function firstCapeFrame(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.height <= img.width / 2) { resolve(dataUrl); return; }
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.width / 2;
      c.getContext('2d').drawImage(img, 0, 0);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

async function applySkin(v, data) {
  if (!v || !data) return;
  await v.loadSkin(data.skin, { model: data.slim ? 'slim' : 'default' });
  if (data.cape) {
    const cape = await firstCapeFrame(data.cape);
    if (cape) await v.loadCape(cape); else v.resetCape();
  } else v.resetCape();
}

async function loadSkin() {
  const data = await api.skin.get().catch(() => null);
  if (!data) return;
  currentSkin = data;
  $('#nametag-name').textContent = data.name;
  await applySkin(viewerHome, data);
  if (!previewBytes) await applySkin(viewerSkins, data);
  const logged = !!state.account;
  $('#skin-hint').textContent = logged
    ? 'Der neue Skin wird direkt bei Mojang gespeichert und ist dann überall sichtbar.'
    : 'Zum Ändern des Skins musst du im Launcher angemeldet sein (geht nach der Mojang-Freischaltung).';
}

$('#skin-file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const buf = await f.arrayBuffer();
  previewBytes = new Uint8Array(buf);
  const url = URL.createObjectURL(new Blob([buf], { type: 'image/png' }));
  if (viewerSkins) await viewerSkins.loadSkin(url, { model: $('#skin-variant').value === 'slim' ? 'slim' : 'default' });
  $('#skin-file').nextElementSibling.textContent = f.name;
  $('#skin-apply').disabled = false;
});
$('#skin-variant').addEventListener('change', async () => {
  if (previewBytes && viewerSkins) {
    const url = URL.createObjectURL(new Blob([previewBytes], { type: 'image/png' }));
    await viewerSkins.loadSkin(url, { model: $('#skin-variant').value === 'slim' ? 'slim' : 'default' });
  }
});
$('#skin-apply').onclick = () => guard(async () => {
  await api.skin.upload(Array.from(previewBytes), $('#skin-variant').value);
  toast('Skin geändert!');
  previewBytes = null;
  $('#skin-apply').disabled = true;
  setTimeout(loadSkin, 1500);
});
$('#skin-reset').onclick = async () => { previewBytes = null; $('#skin-apply').disabled = true; $('#skin-file').nextElementSibling.textContent = 'Skin-Datei auswählen …'; await applySkin(viewerSkins, currentSkin); };
$('#set-skinName').addEventListener('change', async () => {
  state.settings.skinName = $('#set-skinName').value.trim();
  state.settings = await api.saveSettings(state.settings);
  loadSkin();
});

// ---------------- Quick Join ----------------
let serverStatus = [];

function renderServers() {
  const list = state.settings.servers || [];
  $('#qj-list').innerHTML = list.map((sv, i) => {
    const st = serverStatus[i] || {};
    const bars = !st.online ? '' : st.ping < 80 ? 'b4' : st.ping < 150 ? 'b3' : st.ping < 300 ? 'b2' : 'b1';
    const icon = st.favicon ? `<img src="${esc(st.favicon)}" alt="">` : `<span class="sicon">${esc((sv.name || '?')[0].toUpperCase())}</span>`;
    const count = st.online ? `${st.players}/${st.max}` : st.online === false ? 'offline' : '…';
    return `<button class="srv" data-i="${i}" title="${esc(st.motd || sv.address)}">
      ${icon}
      <span class="sname"><b>${esc(sv.name)}</b><small>${esc(sv.address)}</small></span>
      <span class="scount">${count}</span><span class="bars ${bars}"><i></i><i></i><i></i><i></i></span>
      <span class="srm" data-rm="${i}" title="Entfernen">✕</span>
    </button>`;
  }).join('') || '<p class="muted">Noch keine Server.</p>';
  $$('#qj-list .srv').forEach((b) => (b.onclick = (e) => {
    const i = Number(b.dataset.i);
    if (e.target.dataset.rm !== undefined) {
      state.settings.servers.splice(i, 1);
      serverStatus.splice(i, 1);
      api.saveSettings(state.settings);
      renderServers();
      return;
    }
    const sv = state.settings.servers[i];
    toast(`Starte ${selectedProfile().name} und verbinde mit ${sv.name} …`);
    play(sv);
  }));
}

async function pingServers() {
  serverStatus = await api.servers.ping(state.settings.servers || []).catch(() => []);
  renderServers();
}

$('#qj-add').onclick = () => { $('#sv-name').value = ''; $('#sv-address').value = ''; $('#server-modal').classList.remove('hidden'); };
$('#sv-cancel').onclick = () => $('#server-modal').classList.add('hidden');
$('#sv-save').onclick = async () => {
  const address = $('#sv-address').value.trim();
  if (!address) return;
  state.settings.servers = [...(state.settings.servers || []), { name: $('#sv-name').value.trim() || address, address }];
  state.settings = await api.saveSettings(state.settings);
  $('#server-modal').classList.add('hidden');
  pingServers();
};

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
  $('#top-version').textContent = 'v' + data.version;
  $('#set-skinName').value = state.settings.skinName || '';
  initSkinViewers();
  loadSkin();
  renderServers();
  pingServers();
  setInterval(pingServers, 60_000);
  loadOverview();
  setInterval(loadOverview, 60_000);
})();
