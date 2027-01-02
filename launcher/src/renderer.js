'use strict';
const SRV_NAME = { paper: 'Paper', purpur: 'Purpur', folia: 'Folia', spigot: 'Spigot', bukkit: 'CraftBukkit', velocity: 'Velocity', fabric: 'Fabric', vanilla: 'Vanilla' };

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const api = window.novara;

let state = { settings: {}, profiles: { profiles: [], selected: null }, account: null, novaraVersion: '1.21.4', novaraVersions: ['1.21.4', '1.21.5', '1.21.8', '1.21.9', '1.21.10', '1.21.11', '26.3'], running: false };
let overview = null;
let versionList = [];

const COLORS = ['#e8833a', '#3ddc84', '#f5b041', '#4aa3df', '#e5484d', '#a879e6', '#e07a3f', '#3fb8a8', '#d6c26b', '#6b7280'];
// Eigene Minecraft-artige Item-Icons als Profilbild (Symbole in index.html)
const PROFILE_ICONS = ['mc-grass', 'mc-diamond', 'mc-emerald', 'mc-gold', 'mc-chest', 'mc-tnt', 'mc-craft', 'mc-ruby'];
function isItemIcon(ic) { return typeof ic === 'string' && ic.slice(0, 3) === 'mc-'; }
function piconHtml(p, cls) {
  if (isItemIcon(p.icon)) return `<div class="picon pic-item ${cls || ''}"><svg class="mcico"><use href="#${esc(p.icon)}"/></svg></div>`;
  return `<div class="picon ${cls || ''}" style="background:${esc(p.color)};color:${inkFor(p.color)};font-family:var(--pixel)">${initial(p.name)}</div>`;
}
const ACCENTS = ['#e8833a', '#3ddc84', '#f5b041', '#4aa3df', '#e5484d', '#a879e6', '#ff7ab6', '#e8e6df'];
const BACKGROUNDS = [['shot', 'Neuester Screenshot'], ['image', 'Eigenes Bild …'], ['plain', 'Schlicht'], ['auto', 'Pixel-Landschaft']];
const LANDSCAPES = ['auto', 'day', 'sunset', 'night', 'nether'];
const SLOT_ICON = { emote: 'i-emote', cape: 'i-cape', hat: 'i-hat', wings: 'i-wings', pet: 'i-pet', aura: 'i-aura', trail: 'i-trail' };
let landscape = null;

function initial(name) { return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?'); }
function hue(str) { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function inkFor(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const l = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l > 0.55 ? '#111214' : '#ffffff';
}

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
/** Eigene Rueckfrage statt confirm() – der native Dialog sperrt in Electron danach Eingabefelder. */
function ask(text, yes = 'OK', title = 'Bist du sicher?') {
  return new Promise((resolve) => {
    const m = $('#ask-modal');
    $('#ask-title').textContent = title;
    $('#ask-text').textContent = text;
    $('#ask-yes').textContent = yes;
    m.classList.remove('hidden');
    const done = (v) => { m.classList.add('hidden'); $('#ask-yes').onclick = $('#ask-no').onclick = null; document.removeEventListener('keydown', key); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') done(false); if (e.key === 'Enter') done(true); };
    $('#ask-yes').onclick = () => done(true);
    $('#ask-no').onclick = () => done(false);
    document.addEventListener('keydown', key);
    setTimeout(() => $('#ask-yes').focus(), 0);
  });
}
function fmt(n) { return n >= 1e6 ? (n / 1e6).toFixed(1) + ' Mio.' : n >= 1e3 ? Math.round(n / 1e3) + ' Tsd.' : String(n); }
function selectedProfile() { return state.profiles.profiles.find((p) => p.id === state.profiles.selected) || state.profiles.profiles[0]; }
function loaderName(p) { return p.loader === 'fabric' ? 'Fabric' : p.loader === 'quilt' ? 'Quilt' : 'Vanilla'; }

// Fehlende Bilder (z. B. Mod-Icons) durch das Granit-Symbol ersetzen
document.addEventListener('error', (e) => {
  const t = e.target;
  if (t && t.tagName === 'IMG' && t.dataset.fallback) { t.outerHTML = `<svg style="color:var(--muted)"><use href="#${t.dataset.fallback}"/></svg>`; return; }
  if (t && t.tagName === 'IMG' && !/icon(-xmas)?\.png$/.test(t.src)) t.src = 'icon.png';
}, true);

// ---------------- Animationen ----------------
function stagger(sel) {
  $$(sel).forEach((el, i) => {
    el.classList.remove('anim-in');
    el.style.setProperty('--i', Math.min(i, 24));
    void el.offsetWidth; // Animation neu starten
    el.classList.add('anim-in');
  });
}
function moveNavInd() {
  const a = $('.nav.active'), ind = $('#nav-ind');
  if (!a || !ind) return;
  const sec = a.closest('.nav-sec');
  const visible = !sec || !sec.classList.contains('closed');
  ind.style.opacity = visible ? '1' : '0';
  if (visible) ind.style.top = a.offsetTop + (a.offsetHeight - 26) / 2 + 'px';
}
// ---- Klappbare Bereiche in der Seitenleiste ----
const NAV_KEY = 'granit.nav.open';
function navOpenSet() { try { return new Set(JSON.parse(localStorage.getItem(NAV_KEY) || '["spiel"]')); } catch { return new Set(['spiel']); } }
function navSave() { try { localStorage.setItem(NAV_KEY, JSON.stringify([...$$('.nav-sec:not(.closed)')].map((s) => s.dataset.sec))); } catch { /* egal */ } }
function navSecOpen(sec, open) { sec.classList.toggle('closed', !open); setTimeout(moveNavInd, 260); }
(function initNavSecs() {
  const open = navOpenSet();
  $$('.nav-sec').forEach((s) => {
    s.classList.toggle('closed', !open.has(s.dataset.sec));
    s.querySelector('.nav-toggle').onclick = () => { navSecOpen(s, s.classList.contains('closed')); navSave(); };
  });
})();
// Roter Punkt am Bereich, wenn darin ein Hinweis (Badge) steht
function navDots() {
  $$('.nav-sec').forEach((s) => {
    const any = [...s.querySelectorAll('.nav-badge')].some((b) => !b.classList.contains('hidden') && !b.closest('.nav.hidden'));
    s.querySelector('.nav-dot').classList.toggle('hidden', !any || !s.classList.contains('closed'));
  });
}
setInterval(navDots, 1500);
window.addEventListener('resize', moveNavInd);
function countUp(el, to, fmtFn = (v) => String(Math.round(v))) {
  const from = Number(el.dataset.v || 0);
  el.dataset.v = to;
  const t0 = performance.now(), dur = 700;
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = fmtFn(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function fmtHours(sec) {
  const h = sec / 3600;
  return h < 1 ? Math.round(sec / 60) + ' min' : (h < 10 ? h.toFixed(1).replace('.', ',') : Math.round(h)) + ' h';
}

// ---------------- Fenster & Navigation ----------------
$('#btn-min').onclick = () => api.minimize();
$('#btn-max').onclick = () => api.maximize();
$('#btn-close').onclick = () => api.close();

// Seiten-Ladeanzeige: zeigt einen Spinner, solange der Inhalt (meist per Netzwerk) noch nicht da ist.
const ASYNC_PAGES = new Set(['granit', 'friends', 'leaders', 'shop', 'mods', 'packs', 'cosmetics', 'shots', 'ext', 'donate', 'support', 'partners', 'admin', 'chat']);
let _psObs = null, _psTimer = null;
function pageSpinDone() {
  if (_psObs) { _psObs.disconnect(); _psObs = null; }
  if (_psTimer) { clearTimeout(_psTimer); _psTimer = null; }
  $$('.page-spin').forEach((n) => n.remove());
  $$('.page.loading').forEach((p) => p.classList.remove('loading'));
}
function pageSpin(pageEl) {
  if (!pageEl) return;
  const sp = document.createElement('div');
  sp.className = 'page-spin';
  pageEl.classList.add('loading');
  pageEl.appendChild(sp);
  _psObs = new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && !n.classList.contains('page-spin')) { pageSpinDone(); return; }
      }
    }
  });
  _psObs.observe(pageEl, { childList: true, subtree: true });
  _psTimer = setTimeout(pageSpinDone, 4000);
}

function showPage(name) {
  if (name === 'lobby') { name = 'home'; homeTab('party'); }
  pageSpinDone();
  $$('.nav').forEach((x) => x.classList.toggle('active', x.dataset.page === name));
  const navBtn = [...$$('.nav')].find((x) => x.dataset.page === name);
  const navSec = navBtn && navBtn.closest('.nav-sec');
  if (navSec && navSec.classList.contains('closed')) { navSecOpen(navSec, true); navSave(); }
  $$('.page').forEach((x) => x.classList.toggle('active', x.id === 'page-' + name));
  moveNavInd();
  if (ASYNC_PAGES.has(name)) pageSpin($('#page-' + name));
  if (name === 'settings') { stagger('#page-settings .card'); renderDcVerify(); }
  if (name === 'skins') stagger('#page-skins .skin-stage, #page-skins .card');
  if (name === 'mods') renderMods();
  if (name === 'packs' && !$('#pack-results').children.length) searchPacks(true);
  if (name === 'cosmetics') { renderCosmetics(); if (!granitData) loadGranit().then(() => quietCosmetics && quietCosmetics()); }
  if (name === 'shop') { renderShop(); loadDailyShop(); }
  if (name === 'granit') loadGranit(true);
  if (name === 'friends') { if (granitData) renderFriends(); else loadGranit(true); }
  if (name === 'leaders') loadLeaders();
  if (name === 'servers') { loadServers(); loadAddr(); }
  if (name === 'ext') { renderExt(); loadExt(); }
  if (name === 'plush') { showPage('cosmetics'); const t = $('#cosm-tabs [data-slot="plush"]'); if (t) t.click(); return; }
  if (name === 'home') { lbLoadFriends().then(() => lbRender()).catch(() => {}); lbLoad(); lbRender(); }
  if (name === 'donate') { if (!teamMe) api.team('GET', '/api/admin/users').then((r) => { teamMe = { role: r.myRole, perms: r.perms || [] }; loadDonate(); }).catch(() => {}); loadDonate(); }
  if (name === 'support') { loadTickets(); renderTicketList(); }
  if (name === 'chat') { chat.unread[chat.sel] = 0; updateChatBadge(); loadChat(); }
  if (name === 'shots') renderShots();
  if (name === 'admin') renderAdmin();
  if (name === 'partners') loadPartners();
  if (name === 'news') renderNewsPage();
}
$$('.nav').forEach((b) => b.addEventListener('click', () => showPage(b.dataset.page)));

$$('[data-folder]').forEach((b) => b.addEventListener('click', () => api.profiles.folder(selectedProfile().id, b.dataset.folder)));

// ---------------- Design ----------------
function applyTheme() {
  const s = state.settings;
  const accent = ACCENTS.includes(s.accent) || /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent : ACCENTS[0];
  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-ink', inkFor(accent) === '#ffffff' ? '#ffffff' : '#0e1110');
  if (landscape && LANDSCAPES.includes(s.background)) landscape.setMode(s.background);
  loadBackground();
}

// ---------------- Start ----------------
function profileMenuHtml(current) {
  return state.profiles.profiles.map((x) => `
    <button data-pid="${esc(x.id)}" class="${x.id === current ? 'sel' : ''}">
      <span class="mi" style="background:${esc(x.color)};color:${inkFor(x.color)};font-family:var(--pixel)">${initial(x.name)}</span>
      <span>${esc(x.name)}<small>${esc(loaderName(x))} ${esc(x.version)}</small></span>
    </button>`).join('') + '<hr><button data-pid="__manage"><span class="mi"><svg><use href="#i-profiles"/></svg></span><span>Profile verwalten</span></button>';
}

function bindProfileMenu(menu) {
  menu.querySelectorAll('[data-pid]').forEach((b) => (b.onclick = async () => {
    menu.classList.add('hidden');
    if (b.dataset.pid === '__manage') { showPage('profiles'); return; }
    state.profiles = await api.profiles.select(b.dataset.pid);
    renderAll();
    api.discord.presence();
  }));
}

function renderHome() {
  const p = selectedProfile();
  $('#play-sub').textContent = `${loaderName(p)} ${p.version}${p.novara ? ' • Granit Client' : ''}`;
  const ic = $('#top-profile-icon');
  if (isItemIcon(p.icon)) {
    ic.innerHTML = `<svg class="mcico"><use href="#${esc(p.icon)}"/></svg>`;
    ic.classList.add('pic-item');
    ic.style.background = 'transparent'; ic.style.color = ''; ic.style.fontFamily = '';
  } else {
    ic.innerHTML = initial(p.name);
    ic.classList.remove('pic-item');
    ic.style.background = p.color;
    ic.style.color = inkFor(p.color);
    ic.style.fontFamily = 'var(--pixel)';
  }
  $('#top-profile-name').textContent = p.name;
  $('#top-profile-menu').innerHTML = profileMenuHtml(p.id);
  bindProfileMenu($('#top-profile-menu'));
  const all = state.profiles.profiles;
  countUp($('#st-time'), all.reduce((a, x) => a + (x.playTime || 0), 0), fmtHours);
  countUp($('#st-launches'), all.reduce((a, x) => a + (x.launches || 0), 0));
  countUp($('#st-mods'), (p.mods || []).length + (p.novara ? 1 : 0) + (p.performance ? 7 : 0));
  setRunning(state.running);
}

function toggleMenu(menu, ev) {
  ev.stopPropagation();
  const open = menu.classList.contains('hidden');
  $$('.menu').forEach((m) => m.classList.add('hidden'));
  if (open) menu.classList.remove('hidden');
}
$('#top-profile').onclick = (e) => toggleMenu($('#top-profile-menu'), e);
$('#account-chip').onclick = (e) => toggleMenu($('#account-menu'), e);
document.addEventListener('click', () => $$('.menu').forEach((m) => m.classList.add('hidden')));

function setRunning(r) {
  state.running = r;
  const b = $('#play');
  b.classList.toggle('running', r);
  $('#play-label').textContent = r ? 'BEENDEN' : 'SPIELEN';
  updatePlayLocal();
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
    api.profiles.list().then((pr) => { state.profiles = pr; renderAll(); }).catch(() => {});
    loadBackground();
  }
});

async function play(server) {
  if (state.running) { api.stop(); return; }
  if (state.account && state.account.local) {
    toast('Mit einem lokalen Granit-Konto kannst du kein Minecraft spielen. Melde dich dafür mit einem Microsoft-Konto an (Konto-Menü unten links).', true, 7000);
    return;
  }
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
  fillMoreVersions();
  const sel = state.profiles.selected;
  $('#profile-grid').innerHTML = state.profiles.profiles.map((p) => `
    <div class="pcard ${p.id === sel ? 'selected' : ''}" data-id="${esc(p.id)}">
      <div class="ptop">
        ${piconHtml(p)}
        <div><b>${esc(p.name)}</b><small>${p.lastPlayed ? 'Zuletzt gespielt ' + new Date(p.lastPlayed).toLocaleDateString('de-DE') : 'Noch nie gespielt'}</small></div>
      </div>
      <div class="meta">
        <span class="tag">${esc(p.version)}</span><span class="tag">${esc(loaderName(p))}</span>
        ${p.novara ? '<span class="tag acc">Granit</span>' : ''}${p.performance ? '<span class="tag">FPS-Paket</span>' : ''}
        <span class="tag">${(p.mods || []).length} Inhalte</span><span class="tag">${esc(p.ram)} GB</span>
      </div>
      <div class="pactions">
        <button class="btn ${p.id === sel ? '' : 'primary'}" data-act="select" ${p.id === sel ? 'disabled' : ''}>${p.id === sel ? 'Ausgewählt' : 'Auswählen'}</button>
        <button class="btn" data-act="mods" title="Mods &amp; Shader für dieses Profil"><svg><use href="#i-mods"/></svg>Mods</button>
        <button class="btn" data-act="edit">Bearbeiten</button>
        <button class="btn icon" data-act="folder" title="Spielordner öffnen"><svg><use href="#i-folder"/></svg></button>
      </div>
    </div>`).join('');
  $$('#profile-grid .pcard').forEach((c) => {
    c.querySelector('[data-act=select]').onclick = async () => { state.profiles = await api.profiles.select(c.dataset.id); renderAll(); toast('Profil ausgewählt'); };
    c.querySelector('[data-act=edit]').onclick = () => openProfileEditor(state.profiles.profiles.find((p) => p.id === c.dataset.id));
    c.querySelector('[data-act=folder]').onclick = () => api.profiles.folder(c.dataset.id, '');
    c.querySelector('[data-act=mods]').onclick = () => { modProfileId = c.dataset.id; showPage('mods'); renderMods(); };
  });
  stagger('#profile-grid .pcard');
}

// Granit-Basis: weitere Versionen ohne Granit-Funktionen
function fabricOk(v) {
  const m = /^1\.(\d+)/.exec(v);
  return !m || Number(m[1]) >= 14;   // Fabric gibt es ab 1.14 (und fuer alle neuen Versionen)
}
async function fillMoreVersions() {
  await ensureVersions();
  const have = new Set(state.profiles.profiles.map((p) => p.version));
  const rel = versionList.filter((v) => v.type === 'release' && !(state.novaraVersions || []).includes(v.id));
  const prev = $('#mv-version').value;
  $('#mv-version').innerHTML = rel.map((v) => `<option value="${esc(v.id)}">${esc(v.id)}${fabricOk(v.id) ? ' · Fabric' : ' · Vanilla'}${have.has(v.id) ? ' (hast du)' : ''}</option>`).join('');
  $('#mv-version').value = prev && rel.some((v) => v.id === prev) ? prev : (rel.find((v) => v.id === '1.20.1') || rel[0] || {}).id || '';
}
$('#mv-add').onclick = () => guard(async () => {
  const v = $('#mv-version').value;
  if (!v) return;
  const fab = fabricOk(v);
  const p = await api.profiles.save({
    name: 'Granit Basis ' + v, version: v, loader: fab ? 'fabric' : 'vanilla', novara: false, performance: fab,
    color: '#8a8d96', ram: 4, jvmArgs: '',
  });
  state.profiles = await api.profiles.list();
  renderAll();
  toast(`Profil „${p.name}“ angelegt – ${fab ? 'Fabric + FPS-Paket' : 'Vanilla'}, ohne Granit-Funktionen`);
});

let editing = null;
async function ensureVersions() {
  if (!versionList.length) versionList = await guard(() => api.versions(true)) || [];
}

async function openProfileEditor(p) {
  editing = p ? JSON.parse(JSON.stringify(p)) : {
    name: 'Neues Profil', icon: '', color: COLORS[2], version: state.novaraVersion, loader: 'fabric',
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
  $('#pm-voice').checked = editing.voiceChat !== false;
  $('#pm-shaders').checked = !!editing.shaders;
  $('#pm-delete').classList.toggle('hidden', !p);
  $('#pm-duplicate').classList.toggle('hidden', !p);
  renderSwatches();
  $('#profile-modal').classList.remove('hidden');
  await ensureVersions();
  const isGranit = (state.novaraVersions || []).includes(editing.version);
  const cur = versionList.find((v) => v.id === editing.version);
  $('#pm-vtype').value = isGranit ? 'granit' : cur ? (cur.type === 'release' ? 'release' : cur.type === 'snapshot' ? 'snapshot' : 'old') : 'release';
  $('#pm-vsearch').value = '';
  fillVersions();
  updateNovaraRow();
}

const VTYPE = { release: 'Release', snapshot: 'Snapshot', old_beta: 'Beta', old_alpha: 'Alpha' };
function fillVersions() {
  const type = $('#pm-vtype').value;
  const q = $('#pm-vsearch').value.trim().toLowerCase();
  const granit = state.novaraVersions || [];
  let list = versionList.filter((v) => {
    if (type === 'granit') return granit.includes(v.id);
    if (type === 'release') return v.type === 'release';
    if (type === 'snapshot') return v.type === 'snapshot';
    if (type === 'old') return v.type === 'old_beta' || v.type === 'old_alpha';
    return true;
  });
  if (q) list = list.filter((v) => v.id.toLowerCase().includes(q));
  const keep = $('#pm-version').value || editing.version;
  const opts = list.map((v) => `<option value="${esc(v.id)}">${esc(v.id)}${granit.includes(v.id) ? '  ★ Granit' : v.type !== 'release' ? '  (' + (VTYPE[v.type] || v.type) + ')' : ''}</option>`);
  if (!list.some((v) => v.id === keep) && editing && keep === editing.version && !q) opts.unshift(`<option value="${esc(keep)}">${esc(keep)}</option>`);
  $('#pm-version').innerHTML = opts.join('') || '<option value="">Keine Version gefunden</option>';
  if (list.some((v) => v.id === keep) || (!q && keep === editing.version)) $('#pm-version').value = keep;
  const v = versionList.find((x) => x.id === $('#pm-version').value);
  const fabricOk = v && (v.type === 'release' || v.type === 'snapshot') && v.date >= '2018-10';
  $('#pm-vinfo').textContent = `${list.length} Versionen` + (v ? ` · ${VTYPE[v.type] || v.type} vom ${new Date(v.date).toLocaleDateString('de-DE')}` : '') + (v && !fabricOk ? ' · nur Vanilla (Fabric gibt es erst ab 1.14)' : '');
  if (v && !fabricOk && $('#pm-loader').value === 'fabric') $('#pm-loader').value = 'vanilla';
  updateNovaraRow();
}
$('#pm-vtype').addEventListener('change', fillVersions);
$('#pm-vsearch').addEventListener('input', () => { if ($('#pm-vsearch').value && $('#pm-vtype').value === 'granit') $('#pm-vtype').value = 'all'; fillVersions(); });
$('#pm-version').addEventListener('change', fillVersions);

function renderSwatches() {
  $('#pm-colors').innerHTML = COLORS.map((c) => `<button class="swatch ${!editing.icon && c === editing.color ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`).join('');
  $$('#pm-colors .swatch').forEach((b) => (b.onclick = () => { editing.color = b.dataset.color; editing.icon = ''; renderSwatches(); }));
  const picker = $('#pm-icons');
  if (picker) {
    const letter = initial(($('#pm-name') && $('#pm-name').value) || editing.name || 'P');
    const none = `<button class="swatch ${!editing.icon ? 'active' : ''}" data-icon="" title="Buchstabe + Farbe" style="background:${esc(editing.color)};color:${inkFor(editing.color)};font-family:var(--pixel);font-size:15px">${letter}</button>`;
    const items = PROFILE_ICONS.map((id) => `<button class="swatch ${editing.icon === id ? 'active' : ''}" data-icon="${id}" title="Item-Icon" style="background:rgba(255,255,255,.05)"><svg style="width:22px;height:22px"><use href="#${id}"/></svg></button>`).join('');
    picker.innerHTML = none + items;
    $$('#pm-icons [data-icon]').forEach((b) => (b.onclick = () => { editing.icon = b.dataset.icon; renderSwatches(); }));
  }
}

function updateNovaraRow() {
  const fabric = $('#pm-loader').value === 'fabric';
  const novaraOk = fabric && (state.novaraVersions || [state.novaraVersion]).includes($('#pm-version').value);
  $('#pm-novara-row').classList.toggle('hidden', !novaraOk);
  $('#pm-perf-row').classList.toggle('hidden', !fabric);
  $('#pm-shaders-row').classList.toggle('hidden', !fabric);
  $('#pm-voice-row').classList.toggle('hidden', !novaraOk || !$('#pm-novara').checked);
}
$('#pm-loader').addEventListener('change', updateNovaraRow);
$('#pm-novara').addEventListener('change', updateNovaraRow);
$('#pm-version').addEventListener('change', updateNovaraRow);
$('#pm-ram').addEventListener('input', () => ($('#pm-ram-value').textContent = $('#pm-ram').value + ' GB'));
$('#pm-cancel').onclick = () => $('#profile-modal').classList.add('hidden');
$('#new-profile').onclick = () => openProfileEditor(null);

// ---------- Profil importieren ----------
let imSel = null;
function imShow(step) { $('#im-step1').classList.toggle('hidden', step !== 1); $('#im-step2').classList.toggle('hidden', step !== 2); }
async function openImport() {
  $('#import-modal').classList.remove('hidden'); imShow(1);
  $('#im-list').innerHTML = '<p class="muted">Suche nach Profilen anderer Launcher …</p>';
  let list = [];
  try { list = await api.profileImport.detect(); } catch (e) { toast(e.message, true); }
  $('#im-list').innerHTML = list.length ? list.map((x) => `<button class="im-item" data-k="${esc(x.key)}">
      <span class="tag">${esc(x.source)}</span><b>${esc(x.name)}</b>
      <span class="muted small">${esc(x.version || 'Version?')} · ${esc(x.loader ? x.loader[0].toUpperCase() + x.loader.slice(1) : '?')}${x.mods ? ` · ${x.mods} Mods` : ''}${x.worlds ? ` · ${x.worlds} Welten` : ''}</span></button>`).join('')
    : '<p class="muted">Keine anderen Launcher gefunden (Prism, MultiMC, CurseForge, Modrinth App, Minecraft Launcher). Wähle unten einen Ordner oder eine Modpack-Datei.</p>';
  $$('#im-list [data-k]').forEach((b) => (b.onclick = () => imPick(list.find((x) => x.key === b.dataset.k))));
}
function imPick(x) {
  imSel = x; imShow(2);
  $('#im-from').textContent = `Aus ${x.source}: ${x.where}`;
  $('#im-name').value = x.name;
  $('#im-version').value = x.version || '';
  $('#im-versions').innerHTML = (versionList || []).filter((v) => v.type === 'release').slice(0, 60).map((v) => `<option value="${esc(v.id)}">`).join('');
  const forge = x.loader === 'forge' || x.loader === 'neoforge';
  $('#im-forge').classList.toggle('hidden', !forge);
  $('#im-forge').textContent = forge ? `Das ist ein ${x.loader === 'forge' ? 'Forge' : 'NeoForge'}-Profil. Granit startet Fabric und Vanilla – Welten, Ressourcenpakete, Einstellungen und Server werden übernommen, die Forge-Mods nicht.` : '';
  $('#im-mods').checked = !forge && x.mods > 0; $('#im-mods').disabled = forge || !x.mods;
  $('#im-mods-n').textContent = x.mods ? `(${x.mods})` : '(keine)';
  $('#im-saves').checked = false; $('#im-saves').disabled = !x.worlds;
  $('#im-saves-n').textContent = x.worlds ? `(${x.worlds}${x.worlds === 1 ? ' Welt' : ' Welten'})` : '(keine)';
  if (x.worlds) api.profileImport.size(x.key).then((b) => { if (imSel === x && b) $('#im-saves-n').textContent = `(${x.worlds} ${x.worlds === 1 ? 'Welt' : 'Welten'}, ${b > 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(b / 1048576)) + ' MB'})`; }).catch(() => {});
  imGranit();
  $('#im-prog').textContent = '';
}
function imGranit() {
  const ok = (state.novaraVersions || []).includes($('#im-version').value.trim()) && !(imSel && (imSel.loader === 'forge' || imSel.loader === 'neoforge'));
  $('#im-granit-row').classList.toggle('hidden', !ok);
}
$('#im-version').oninput = imGranit;
$('#import-profile').onclick = () => openImport();
$('#im-close').onclick = () => $('#import-modal').classList.add('hidden');
$('#im-back').onclick = () => imShow(1);
$('#im-folder').onclick = () => guard(async () => { const x = await api.profileImport.folder(); if (x) imPick(x); });
$('#im-pack').onclick = () => guard(async () => {
  $('#import-modal').classList.add('hidden');
  const r = await api.modpacks.installFile();
  if (r) { state.profiles = await api.profiles.list(); renderProfiles(); toast('Modpack importiert'); }
});
api.on('import:progress', (t) => { if (t) $('#im-prog').textContent = t; });
$('#im-go').onclick = () => guard(async () => {
  if (!imSel) return;
  const version = $('#im-version').value.trim();
  if (!/^\d[\w.\-]*$/.test(version)) throw new Error('Bitte die Minecraft-Version eintragen');
  const btn = $('#im-go'); btn.disabled = true; btn.textContent = 'Importiert …';
  try {
    const granit = !$('#im-granit-row').classList.contains('hidden') && $('#im-granit').checked;
    const r = await api.profileImport.run(imSel.key, {
      name: $('#im-name').value.trim() || imSel.name, version, loader: imSel.loader === 'vanilla' && !$('#im-mods').checked ? 'vanilla' : imSel.loader,
      granit,
      parts: { mods: $('#im-mods').checked, resourcepacks: $('#im-rp').checked, shaderpacks: $('#im-rp').checked, config: $('#im-cfg').checked, options: $('#im-cfg').checked, servers: $('#im-servers').checked, saves: $('#im-saves').checked, screenshots: false, schematics: $('#im-mods').checked },
    });
    $('#import-modal').classList.add('hidden');
    state.profiles = await api.profiles.list(); renderProfiles();
    let msg = `„${r.name}“ importiert`;
    if (r.modsKnown || r.modsOther) msg += ` – ${r.modsKnown + r.modsOther} Mods${r.modsOther ? ` (${r.modsOther} davon als eigene Dateien)` : ''}`;
    toast(msg);
  } finally { btn.disabled = false; btn.textContent = 'Importieren'; }
});

$('#pm-save').onclick = () => guard(async () => {
  const old = state.profiles.profiles.find((p) => p.id === editing.id);
  const next = {
    ...editing, name: $('#pm-name').value.trim() || 'Profil', version: $('#pm-version').value, loader: $('#pm-loader').value,
    novara: $('#pm-novara').checked, performance: $('#pm-performance').checked, voiceChat: $('#pm-voice').checked, shaders: $('#pm-shaders').checked, ram: Number($('#pm-ram').value), jvmArgs: $('#pm-jvm').value.trim(),
  };
  if (old && (old.version !== next.version || old.loader !== next.loader) && (old.mods || []).length) {
    if (!await ask('Durch den Versionswechsel werden die eigenen Mods dieses Profils entfernt. Fortfahren?')) return;
  }
  const saved = await api.profiles.save(next);
  state.profiles = await api.profiles.list();
  if (!old) state.profiles = await api.profiles.select(saved.id);
  $('#profile-modal').classList.add('hidden');
  renderAll();
  toast('Profil gespeichert');
});
$('#pm-delete').onclick = () => guard(async () => {
  if (!await ask(`Profil „${editing.name}“ samt Spielordner wirklich löschen? Das lässt sich nicht rückgängig machen.`)) return;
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
    `<option value="${esc(p.id)}" ${p.id === modProfileId ? 'selected' : ''}>${esc(p.name)} (${esc(p.version)} ${esc(loaderName(p))})</option>`).join('');
  const vanilla = modProfile().loader === 'vanilla' || !modProfile().loader;
  $('#mod-type').querySelector('option[value=mod]').disabled = vanilla;
  if (vanilla && $('#mod-type').value === 'mod') $('#mod-type').value = 'resourcepack';
  $('#mods-discover').classList.toggle('hidden', modTab !== 'discover');
  $('#mods-installed').classList.toggle('hidden', modTab !== 'installed');
  $('#mods-exclusive').classList.toggle('hidden', modTab !== 'exclusive');
  $('#mods-shaders').classList.toggle('hidden', modTab !== 'shaders');
  if (modTab === 'discover') searchMods(true); else if (modTab === 'exclusive') renderExclusive(); else if (modTab === 'shaders') renderShaders(); else renderInstalled();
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
let modSource = 'modrinth';
$$('#mod-source button').forEach((b) => b.addEventListener('click', () => {
  modSource = b.dataset.src;
  $$('#mod-source button').forEach((x) => x.classList.toggle('active', x === b));
  searchMods(true);
}));

// ---------------- Modpacks ----------------
let packSource = 'modrinth', packOffset = 0, packTimer;
const LOADER_TAG = { fabric: 'Fabric', quilt: 'Quilt', forge: 'Forge', neoforge: 'NeoForge' };
async function searchPacks(reset) {
  if (reset) { packOffset = 0; $('#pack-results').innerHTML = '<p class="muted">Suche …</p>'; }
  const src = packSource;
  const res = await guard(() => api.modpacks.search({ source: src, query: $('#pack-search').value.trim(), sort: $('#pack-sort').value, offset: packOffset, limit: 20 }));
  if (!res || src !== packSource) return;
  $('#pack-note').classList.toggle('hidden', res.notice !== 'locked');
  $('#pack-note').textContent = 'Die CurseForge-Suche ist für deinen Schlüssel noch nicht freigeschaltet. Bis dahin siehst du beliebte und empfohlene Projekte, kannst nach einer Projekt-ID suchen (steht auf der CurseForge-Seite rechts unter „About Project“) oder eine heruntergeladene Modpack-Datei öffnen.';
  const html = res.hits.map((h) => `
    <div class="item">
      <img src="${esc(h.icon || 'icon.png')}" alt="">
      <div class="info">
        <b>${esc(h.title)}</b> <span class="by">von ${esc(h.author)}</span>
        <p>${esc(h.description || '')}</p>
        <div class="stat">${fmt(h.downloads)} Downloads ${h.loaders.map((l) => `<span class="tag ${['fabric', 'quilt'].includes(l) ? '' : 'off'}">${esc(LOADER_TAG[l] || l)}</span>`).join(' ')} ${h.versions.map((v) => `<span class="tag">${esc(v)}</span>`).join(' ')}</div>
      </div>
      ${h.supported ? `<button class="btn primary" data-pack="${esc(h.id)}" data-name="${esc(h.title)}">Installieren</button>` : '<button class="btn" disabled title="Der Launcher kann bisher nur Fabric- und Quilt-Packs starten">Braucht Forge</button>'}
    </div>`).join('');
  if (reset) { $('#pack-results').innerHTML = html || '<p class="muted">Nichts gefunden.</p>'; stagger('#pack-results .item'); }
  else $('#pack-results').insertAdjacentHTML('beforeend', html);
  packOffset += res.hits.length;
  $('#pack-more').classList.toggle('hidden', packOffset >= res.total);
  $$('#pack-results button[data-pack]').forEach((b) => {
    if (b._bound) return;
    b._bound = true;
    b.onclick = () => installPack(src, b.dataset.pack, b.dataset.name);
  });
}
async function installPack(src, id, name) {
  if (!(await ask(`„${name}“ als neues Profil installieren? Das kann je nach Größe ein paar Minuten dauern.`, 'Installieren', 'Modpack installieren'))) return;
  $$('#pack-results button[data-pack]').forEach((x) => { x.disabled = true; });
  const r = await guard(() => api.modpacks.install(src, id));
  $$('#pack-results button[data-pack]').forEach((x) => { x.disabled = false; });
  packDone(r);
}
async function installPackFile(file) {
  $('#pack-file').disabled = true;
  const r = await guard(() => api.modpacks.installFile(file || null));
  $('#pack-file').disabled = false;
  packDone(r);
}
async function packDone(r) {
  if (!r) return;
  state.profiles = await api.profiles.list();
  renderAll();
  if (r.blocked && r.blocked.length) {
    const ok = await ask(`${r.blocked.length} Mod(s) erlauben keinen Download über andere Launcher: ${r.blocked.map((b) => b.name).join(', ')}. Lade sie auf CurseForge herunter und leg sie in den Ordner „mods“ des Profils. Seiten jetzt öffnen?`, 'Seiten öffnen', 'Fast fertig');
    if (ok) for (const b of r.blocked) if (b.page) api.openUrl(b.page);
  } else toast(`„${r.name}“ ist installiert und ausgewählt – einfach auf Spielen klicken.`);
}
$('#pack-file').addEventListener('click', () => installPackFile());
// Modpack-Datei auf die Seite ziehen
$('#page-packs').addEventListener('dragover', (e) => { e.preventDefault(); $('#page-packs').classList.add('drop'); });
$('#page-packs').addEventListener('dragleave', (e) => { if (e.target === $('#page-packs')) $('#page-packs').classList.remove('drop'); });
$('#page-packs').addEventListener('drop', (e) => {
  e.preventDefault();
  $('#page-packs').classList.remove('drop');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  const p = f && (api.pathForFile ? api.pathForFile(f) : f.path);
  if (!p) return toast('Datei konnte nicht gelesen werden');
  installPackFile(p);
});
$('#pack-search').addEventListener('input', () => { clearTimeout(packTimer); packTimer = setTimeout(() => searchPacks(true), 350); });
$('#pack-sort').addEventListener('change', () => searchPacks(true));
$('#pack-more').addEventListener('click', () => searchPacks(false));
$$('#pack-source button').forEach((b) => b.addEventListener('click', () => {
  packSource = b.dataset.src;
  $$('#pack-source button').forEach((x) => x.classList.toggle('active', x === b));
  searchPacks(true);
}));
api.on('pack:progress', (d) => {
  $('#pack-progress').classList.toggle('hidden', !d);
  if (!d) return;
  $('#pack-progress-text').textContent = d.text;
  $('#pack-progress-bar').style.width = `${Math.round((d.p || 0) * 100)}%`;
});

async function searchMods(reset) {
  const p = modProfile();
  if (reset) { modOffset = 0; $('#mod-results').innerHTML = '<p class="muted">Suche …</p>'; }
  const src = modSource;
  const res = await guard(() => api.modrinth.search({
    query: $('#mod-search').value.trim(), type: $('#mod-type').value, gameVersion: p.version,
    loader: p.loader, offset: modOffset, limit: 20, sort: $('#mod-sort').value, source: src,
  }));
  if (src !== modSource) return;
  if (!res) return;
  $('#mod-note').classList.toggle('hidden', res.notice !== 'locked');
  $('#mod-note').textContent = 'Die CurseForge-Suche ist für deinen Schlüssel noch nicht freigeschaltet. Bis dahin siehst du beliebte und empfohlene Projekte, kannst nach einer Projekt-ID suchen (steht auf der CurseForge-Seite rechts unter „About Project“).';
  const installed = new Set((p.mods || []).map((m) => m.projectId));
  const html = res.hits.map((h) => `
    <div class="item">
      <img src="${esc(h.icon || 'icon.png')}" alt="">
      <div class="info">
        <b>${esc(h.title)}</b> <span class="by">von ${esc(h.author)}</span>
        <p>${esc(h.description)}</p>
        <div class="stat">${fmt(h.downloads)} Downloads${h.source === 'curseforge' ? ' · CurseForge' : ''}</div>
      </div>
      <button class="btn ${installed.has(h.id) ? '' : 'primary'}" data-id="${esc(h.id)}" ${installed.has(h.id) ? 'disabled' : ''}>${installed.has(h.id) ? 'Installiert' : 'Installieren'}</button>
    </div>`).join('');
  if (reset) { $('#mod-results').innerHTML = html || '<p class="muted">Nichts gefunden.</p>'; stagger('#mod-results .item'); }
  else $('#mod-results').insertAdjacentHTML('beforeend', html);
  modOffset += res.hits.length;
  $('#mod-more').classList.toggle('hidden', modOffset >= res.total);
  $$('#mod-results button[data-id]').forEach((b) => {
    if (b._bound) return;
    b._bound = true;
    b.onclick = () => guard(async () => {
      b.disabled = true;
      b.textContent = 'Lädt …';
      if (b.dataset.id.startsWith('cf:')) await api.curseforge.install(p.id, b.dataset.id, $('#mod-type').value);
      else await api.modrinth.install(p.id, b.dataset.id, $('#mod-type').value);
      state.profiles = await api.profiles.list();
      b.textContent = 'Installiert';
      b.className = 'btn';
      toast('Installiert – inklusive benötigter Abhängigkeiten');
    }).finally(() => { if (b.textContent === 'Lädt …') { b.disabled = false; b.textContent = 'Installieren'; } });
  });
}

function renderInstalled() {
  const p = modProfile();
  const mods = p.mods || [];
  const typeName = { mod: 'Mod', resourcepack: 'Ressourcenpaket', shader: 'Shader' };
  let html = '';
  if (p.novara) html += `<div class="item"><img src="icon.png" alt=""><div class="info"><b>Granit Client</b><p>Wird automatisch installiert und aktuell gehalten</p></div><span class="tag acc">Automatisch</span></div>`;
  if (p.novara && p.voiceChat !== false) html += `<div class="item"><img src="icon.png" alt=""><div class="info"><b>Simple Voice Chat</b><p>Sprachchat – Taste V. Granit zeigt an, wer gerade spricht.</p></div><span class="tag acc">Automatisch</span></div>`;
  if (p.shaders) html += `<div class="item"><img src="icon.png" alt=""><div class="info"><b>Iris Shaders</b><p>Shader-Unterstützung${p.shaderPack ? ' – aktiv: ' + esc(p.shaderPack) : ''}</p></div><span class="tag acc">Automatisch</span></div>`;
  if (p.performance) html += `<div class="item"><img src="icon.png" alt=""><div class="info"><b>FPS-Paket</b><p>Fabric API, Sodium, Lithium, FerriteCore, Entity Culling, ImmediatelyFast, Mod Menu</p></div><span class="tag acc">Automatisch</span></div>`;
  html += mods.map((m) => `
    <div class="item">
      <img src="${esc(m.icon || 'icon.png')}" alt="">
      <div class="info"><b>${esc(m.title)}</b> ${m.exclusive ? '<span class="tag acc">Exklusiv</span> ' : ''}<span class="by">${esc(typeName[m.type] || 'Mod')} • ${esc(m.version)}</span><p>${esc(m.filename)}</p></div>
      <label class="switch"><input type="checkbox" data-id="${esc(m.projectId)}" ${m.enabled ? 'checked' : ''}><span></span></label>
      <button class="btn danger small" data-remove="${esc(m.projectId)}">Entfernen</button>
    </div>`).join('');
  setTimeout(() => stagger('#installed-list .item'), 0);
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

// ---------- Shader ----------
const SHADER_PICKS = [
  { slug: 'complementary-reimagined', note: 'Allrounder – schön und schnell' },
  { slug: 'bsl-shaders', note: 'Klassiker, warme Farben' },
  { slug: 'complementary-unbound', note: 'Kräftiger Look' },
  { slug: 'makeup-ultra-fast-shaders', note: 'Sehr leicht – für schwache PCs' },
  { slug: 'sildurs-vibrant-shaders', note: 'Bunt und lebendig' },
  { slug: 'photon-shader', note: 'Realistisches Licht' },
  { slug: 'solas-shader', note: 'Weiche Schatten, schöner Himmel' },
  { slug: 'miniature-shader', note: 'Gemütlich, leicht' },
];
let shaderSearch = null;
async function renderShaders() {
  const p = modProfile();
  const fabric = p.loader === 'fabric';
  const packs = (p.mods || []).filter((m) => m.type === 'shader');
  $('#sh-on').checked = !!p.shaders;
  $('#sh-on').disabled = !fabric;
  $('#sh-info').textContent = fabric
    ? 'Schöneres Licht, Schatten und Wasser – mit Iris. Granit installiert alles automatisch beim nächsten Start.'
    : 'Shader brauchen ein Fabric-Profil. Wähle oben ein Granit-/Fabric-Profil.';
  $('#sh-active').innerHTML = packs.length ? `<div class="sh-chips">
      <button class="sh-chip ${!p.shaderPack || !p.shaders ? 'on' : ''}" data-pack="">Aus</button>
      ${packs.map((m) => `<button class="sh-chip ${p.shaders && p.shaderPack === m.filename ? 'on' : ''}" data-pack="${esc(m.filename)}"><img src="${esc(m.icon || 'icon.png')}" alt="">${esc(m.title)}</button>`).join('')}
    </div>` : '<p class="muted small">Noch kein Shader installiert – such dir unten einen aus.</p>';
  $$('#sh-active [data-pack]').forEach((b) => (b.onclick = () => guard(async () => {
    const pack = b.dataset.pack;
    await api.shaders.set(p.id, pack ? { pack } : { enabled: false });
    state.profiles = await api.profiles.list();
    toast(pack ? 'Shader ausgewählt – gilt beim nächsten Start' : 'Shader ausgeschaltet');
    renderShaders();
  })));
  const box = $('#sh-list');
  if (!shaderSearch || shaderSearch.v !== p.version) {
    box.innerHTML = '<p class="muted">Lädt …</p>';
    try {
      const r = await api.modrinth.search({ query: '', type: 'shader', gameVersion: p.version, sort: 'downloads', limit: 30 });
      shaderSearch = { v: p.version, hits: r.hits };
    } catch (e) { box.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  }
  const bySlug = Object.fromEntries(shaderSearch.hits.map((h) => [h.slug, h]));
  const picks = SHADER_PICKS.filter((x) => bySlug[x.slug]).map((x) => ({ ...bySlug[x.slug], note: x.note }));
  for (const h of shaderSearch.hits) if (picks.length < 12 && !picks.some((x) => x.id === h.id)) picks.push({ ...h, note: '' });
  const have = new Set(packs.map((m) => m.projectId));
  box.innerHTML = picks.map((h) => `<div class="sh-card">
      <img src="${esc(h.icon || 'icon.png')}" alt="">
      <div class="info"><b>${esc(h.title)}</b><p>${esc(h.note || h.description || '')}</p><span class="by">${(h.downloads / 1e6).toFixed(1).replace('.', ',')} Mio. Downloads</span></div>
      ${have.has(h.id) ? '<button class="btn small" disabled>Installiert</button>' : `<button class="btn primary small" data-sh="${esc(h.id)}" ${fabric ? '' : 'disabled'}>Installieren</button>`}
    </div>`).join('') || '<p class="muted">Für diese Version gibt es keine Shader auf Modrinth.</p>';
  $$('#sh-list [data-sh]').forEach((b) => (b.onclick = () => guard(async () => {
    b.disabled = true; b.textContent = 'Lädt …';
    await api.modrinth.install(p.id, b.dataset.sh, 'shader');
    state.profiles = await api.profiles.list();
    toast('Shader installiert und ausgewählt');
    renderShaders();
  }).finally(() => { if (b.textContent === 'Lädt …') { b.disabled = false; b.textContent = 'Installieren'; } })));
}
$('#sh-on').addEventListener('change', (e) => guard(async () => {
  const p = modProfile();
  await api.shaders.set(p.id, { enabled: e.target.checked });
  state.profiles = await api.profiles.list();
  toast(e.target.checked ? 'Shader an – Iris wird beim nächsten Start installiert' : 'Shader aus');
  renderShaders();
}));

async function renderExclusive() {
  const p = modProfile();
  $('#exclusive-list').innerHTML = '<p class="muted">Lädt …</p>';
  let mods;
  try { mods = (await api.granit('GET', '/api/exclusive-mods')).mods || []; } catch (e) {
    $('#exclusive-list').innerHTML = `<p class="muted">${esc(e.message)}<br>Exklusive Mods gibt es nur mit Granit-Konto – melde dich an oder starte einmal das Spiel.</p>`;
    return;
  }
  const have = {};
  for (const m of p.mods || []) if (m.exclusive) have[m.exclusiveId] = m;
  const fabric = p.loader === 'fabric';
  $('#exclusive-list').innerHTML = mods.filter((m) => m.ready).map((m) => {
    const inst = have[m.id];
    const outdated = inst && m.sha1 && inst.sha1 && inst.sha1 !== m.sha1;
    const fits = !m.mcVersion || m.mcVersion.split(/[ ,;]+/).some((v) => v === p.version || (v.endsWith('.x') && p.version.startsWith(v.slice(0, -1))));
    let btn;
    if (m.locked) btn = '<button class="btn" disabled><svg><use href="#i-lock"/></svg>Nur VIP</button>';
    else if (!fabric) btn = '<button class="btn" disabled>Braucht Fabric</button>';
    else if (outdated) btn = `<button class="btn primary" data-x="${esc(m.id)}">Aktualisieren</button>`;
    else if (inst) btn = '<button class="btn" disabled>Installiert</button>';
    else btn = `<button class="btn primary" data-x="${esc(m.id)}">Installieren</button>`;
    return `<div class="item">
      <img src="icon.png" alt="">
      <div class="info"><b>${esc(m.name)}</b> <span class="tag acc">Exklusiv</span>${m.vipOnly ? ' <span class="tag lock">VIP</span>' : ''} <span class="by">${m.author ? 'von ' + esc(m.author) : ''}</span>
        <p>${esc(m.description || '')}</p>
        <div class="stat">MINECRAFT ${esc(m.mcVersion || 'alle')}${m.version ? ' · V' + esc(m.version) : ''} · ${kb(m.size)}${!fits ? ' · <span style="color:var(--danger)">PASST NICHT ZU ' + esc(p.version) + '</span>' : ''}</div>
      </div>${btn}</div>`;
  }).join('') || '<p class="muted">Noch keine exklusiven Mods.</p>';
  stagger('#exclusive-list .item');
  $$('#exclusive-list [data-x]').forEach((b) => (b.onclick = () => guard(async () => {
    const m = mods.find((x) => x.id === b.dataset.x);
    const fits = !m.mcVersion || m.mcVersion.split(/[ ,;]+/).some((v) => v === p.version || (v.endsWith('.x') && p.version.startsWith(v.slice(0, -1))));
    if (!fits && !await ask(`„${m.name}“ ist für Minecraft ${m.mcVersion}, dein Profil ist ${p.version}. Trotzdem installieren?`, 'Trotzdem')) return;
    b.disabled = true; b.textContent = 'Lädt …';
    await api.exmods.install(p.id, m);
    state.profiles = await api.profiles.list();
    toast(`${m.name} installiert`);
    renderExclusive();
  }).finally(() => { if (b.textContent === 'Lädt …') { b.disabled = false; b.textContent = 'Installieren'; } })));
}

// ---------------- Cosmetics ----------------
function quietCosmetics() { renderCosmetics._quiet = true; renderCosmetics().finally(() => { renderCosmetics._quiet = false; }); }
// Cape-Vorschau: Rueckseite (10x16 Pixel) aus der Textur ausschneiden, animierte Capes Bild fuer Bild abspielen
const capeAnims = new Set();
function drawCapePreview(cv) {
  const img = new Image();
  img.onload = () => {
    const s = img.width / 64;
    const frames = Math.max(1, Math.round(img.height / (img.width / 2)));
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const draw = (f) => { ctx.clearRect(0, 0, 10, 16); ctx.drawImage(img, 1 * s, (1 + f * 32) * s, 10 * s, 16 * s, 0, 0, 10, 16); };
    draw(0);
    if (frames > 1) capeAnims.add({ cv, draw, frames, f: 0 });
  };
  img.src = cv.dataset.cape;
}
setInterval(() => {
  for (const a of capeAnims) {
    if (!a.cv.isConnected) { capeAnims.delete(a); continue; }
    a.f = (a.f + 1) % a.frames;
    a.draw(a.f);
  }
}, 110);

let cosmSlot = 'cape';
let ownCosmetics = null;
let cosmPreview = null; // { slot, id } – gerade anprobiert
let viewerCosm = null;
const SLOT_KEY = { emote: 'emotes', cape: 'capes', hat: 'hats', wings: 'wings', pet: 'pets', aura: 'auras', trail: 'trails' };

$$('#cosm-tabs .tab').forEach((t) => t.addEventListener('click', () => {
  $$('#cosm-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
  const plush = t.dataset.slot === 'plush';
  $('#cosm-plush').classList.toggle('hidden', !plush);
  $('#page-cosmetics .cosm-wrap').classList.toggle('hidden', plush);
  if (plush) { loadPlush(); return; }
  cosmSlot = t.dataset.slot;
  renderCosmetics();
}));

/** Was der Avatar gerade traegt: angelegte Cosmetics + das anprobierte Teil. */
function wornCosmetics(withPreview) {
  const c = { ...((ownCosmetics && typeof ownCosmetics === 'object') ? ownCosmetics : (currentSkin && currentSkin.cosmetics) || {}) };
  if (withPreview && cosmPreview) c[cosmPreview.slot] = cosmPreview.id || null;
  return c;
}

/** Cosmetics (Cape, Hut, Fluegel, Haustier, Aura, Spur) an einen 3D-Viewer haengen. */
async function dressViewer(v, c) {
  if (!v || !currentSkin) return;
  c = c || {};
  try {
    if (c.cape) {
      const data = await api.cosmetics.cape(c.cape).catch(() => null);
      const frame = data ? await firstCapeFrame(data) : null;
      if (frame) await v.loadCape(frame); else v.resetCape();
    } else if (currentSkin.cape && !c.hasOwnProperty('cape')) {
      await v.loadCape(await firstCapeFrame(currentSkin.cape));
    } else v.resetCape();
  } catch { /* Cape nicht ladbar */ }
  if (window.Cosm3D) await Cosm3D.apply(v, c);
}

function refreshAvatars() {
  const worn = wornCosmetics(false);
  dressViewer(viewerHome, worn);
  if (!previewBytes) dressViewer(viewerSkins, worn);
  dressViewer(viewerCosm, wornCosmetics(true));
}

function initCosmViewer() {
  if (viewerCosm || !window.skinview3d) return;
  viewerCosm = makeViewer($('#cosm-canvas'), 260, 320);
  if (!viewerCosm) return;
  viewerCosm.autoRotate = false;
  viewerCosm.zoom = 0.78;
  viewerCosm.playerObject.rotation.y = Math.PI + 0.5; // leicht von hinten – Cape & Fluegel sichtbar
  viewerCosm.controls.enableRotate = true;
  $$('[data-canim]').forEach((b) => (b.onclick = () => {
    $$('[data-canim]').forEach((x) => x.classList.toggle('active', x === b));
    const map = { idle: 'IdleAnimation', walk: 'WalkingAnimation', fly: 'FlyingAnimation' };
    viewerCosm.animation = new skinview3d[map[b.dataset.canim]]();
  }));
}

async function updateCosmStage() {
  if (!viewerCosm || !currentSkin) return;
  if (viewerCosm._skinFor !== currentSkin) { await applySkin(viewerCosm, { ...currentSkin, cape: null }); viewerCosm._skinFor = currentSkin; }
  await dressViewer(viewerCosm, wornCosmetics(true));
  // Dreh die Figur passend zum Teil: Cape/Fluegel von hinten, sonst von vorne
  const back = cosmPreview ? ['cape', 'wings'].includes(cosmPreview.slot) : true;
  viewerCosm.playerObject.rotation.y = back ? Math.PI + 0.5 : 0.5;
  viewerCosm.playerObject.position.y = cosmPreview && cosmPreview.slot === 'hat' ? -5 : 0; // hohe Huete nicht abschneiden
  setCosmEmote(cosmPreview && cosmPreview.slot === 'emote' ? cosmPreview.id : null);
  updateCosmAction();
}

/** Emote am Vorschau-Avatar abspielen (null = normale Animation). */
function setCosmEmote(id) {
  if (!viewerCosm || !window.Cosm3D) return;
  if (viewerCosm._emote === (id || null)) return;
  viewerCosm._emote = id || null;
  Cosm3D.resetPose(viewerCosm);
  const anim = id ? Cosm3D.emoteAnimation(id) : null;
  if (anim) {
    viewerCosm.animation = anim;
    if (viewerCosm.playerObject) viewerCosm.playerObject.rotation.y = 0.35;
  } else {
    const act = $('[data-canim].active');
    const map = { idle: 'IdleAnimation', walk: 'WalkingAnimation', fly: 'FlyingAnimation' };
    viewerCosm.animation = new skinview3d[map[act ? act.dataset.canim : 'idle']]();
  }
}

function emoteItems() {
  const cat = granitData && granitData.shop.categories ? granitData.shop.categories.find((c) => c.id === 'emotes') : null;
  if (cat) return cat.items;
  const E = window.GRANIT_EMOTES ? window.GRANIT_EMOTES.ALL : {};
  return Object.values(E).map((e) => ({ id: e.id, name: e.name }));
}

function cosmItemInfo(slot, id) {
  const key = SLOT_KEY[slot];
  const cat = granitData && granitData.shop.categories ? granitData.shop.categories.find((c) => c.id === key) : null;
  const info = cat ? cat.items.find((x) => x.id === id) : null;
  const item = slot === 'emote' ? emoteItems().find((x) => x.id === id) || null
    : (overview && overview.catalog && (overview.catalog[key] || []).find((x) => x.id === id)) || null;
  return { info, item };
}

function updateCosmAction() {
  const btn = $('#cp-action');
  const canSelect = !!state.account || !!granitData;
  const own = wornCosmetics(false);
  if (!cosmPreview) {
    $('#cp-name').textContent = currentSkin ? currentSkin.name : 'Dein Avatar';
    $('#cp-sub').textContent = 'Klick ein Cosmetic an, um es anzuprobieren.';
    btn.textContent = 'Anlegen'; btn.disabled = true; btn.onclick = null;
    $('#cp-reset').disabled = true;
    return;
  }
  const { slot, id } = cosmPreview;
  const { info, item } = cosmItemInfo(slot, id);
  $('#cp-name').textContent = id ? (item ? item.name : id) : 'Nichts';
  $('#cp-reset').disabled = false;
  const worn = (own[slot] || '') === (id || '');
  const locked = !!(id && info && !info.owned);
  btn.onclick = null;
  if (!canSelect) {
    $('#cp-sub').textContent = 'Melde dich an, um zu kaufen oder anzulegen.';
    btn.textContent = locked ? `Kaufen · ● ${fmtNum(info.price)}` : 'Anlegen';
    btn.disabled = true;
    return;
  }
  if (slot === 'emote') {
    if (!id) { $('#cp-sub').textContent = 'Klick ein Emote an, um es abzuspielen.'; btn.textContent = 'Emote'; btn.disabled = true; return; }
    if (locked) {
      const coins = granitData ? granitData.me.coins : 0;
      $('#cp-sub').textContent = coins >= info.price ? `Du hast ● ${fmtNum(coins)} Coins.` : `Dir fehlen ● ${fmtNum(info.price - coins)} Coins.`;
      btn.textContent = `Kaufen · ● ${fmtNum(info.price)}`;
      btn.disabled = coins < info.price;
      btn.onclick = () => buyEmote(id, info.price);
    } else {
      $('#cp-sub').textContent = 'Gehört dir – im Spiel mit B (Emote-Kreis) abspielen.';
      btn.textContent = 'Im Besitz ✓'; btn.disabled = true;
    }
    return;
  }
  if (worn) {
    $('#cp-sub').textContent = id ? 'Trägst du gerade.' : 'Nichts angelegt.';
    btn.textContent = 'Angelegt ✓'; btn.disabled = true;
    return;
  }
  if (locked && info.teamOnly) {
    $('#cp-sub').textContent = 'Gibt es nur für das Granit-Team.';
    btn.textContent = 'Nur Team'; btn.disabled = true;
    return;
  }
  if (locked && info.vipOnly) {
    $('#cp-sub').textContent = 'Gibt es nur mit VIP.';
    btn.textContent = 'VIP holen'; btn.disabled = false;
    btn.onclick = () => showPage('granit');
    return;
  }
  if (locked) {
    const coins = granitData ? granitData.me.coins : 0;
    $('#cp-sub').textContent = coins >= info.price ? `Du hast ● ${fmtNum(coins)} Coins.` : `Dir fehlen ● ${fmtNum(info.price - coins)} Coins.`;
    btn.textContent = `Kaufen · ● ${fmtNum(info.price)}`;
    btn.disabled = coins < info.price;
    btn.onclick = () => buyAndWear(slot, id, info.price);
    return;
  }
  $('#cp-sub').textContent = id ? 'Gehört dir schon.' : 'Legt das aktuelle Teil ab.';
  btn.textContent = id ? 'Anlegen' : 'Ablegen';
  btn.disabled = false;
  btn.onclick = () => wearCosmetic(slot, id);
}

const wearCosmetic = (slot, id) => guard(async () => {
  await api.cosmetics.select(slot, id);
  ownCosmetics = { ...wornCosmetics(false), [slot]: id || null };
  if (currentSkin) currentSkin.cosmetics = ownCosmetics;
  quietCosmetics();
  refreshAvatars();
  updateCosmAction();
  toast('Gespeichert – im Spiel sichtbar, sobald du verbunden bist');
});

const buyAndWear = (slot, id, price) => guard(async () => {
  const { item } = cosmItemInfo(slot, id);
  if (!(await ask(`„${item ? item.name : id}“ für ${fmtNum(price)} Coins kaufen und gleich anlegen?`, 'Kaufen', 'Kaufen?'))) return;
  await api.granit('POST', '/api/shop/buy', { category: SLOT_KEY[slot], id });
  await loadGranit(false);
  toast('Gekauft!');
  await wearCosmetic(slot, id);
});

const buyEmote = (id, price) => guard(async () => {
  const { item } = cosmItemInfo('emote', id);
  if (!(await ask(`Emote „${item ? item.name : id}“ für ${fmtNum(price)} Coins kaufen?`, 'Kaufen', 'Kaufen?'))) return;
  await api.granit('POST', '/api/shop/buy', { category: 'emotes', id });
  await loadGranit(false);
  toast('Gekauft! Im Spiel mit B abspielen.');
  quietCosmetics();
});

$('#cp-reset').onclick = () => { cosmPreview = null; quietCosmetics(); updateCosmStage(); };

async function renderCosmetics() {
  initCosmViewer();
  if (!overview || !overview.catalog) {
    $('#cosm-grid').innerHTML = '<p class="muted">Der Granit-Dienst ist gerade nicht erreichbar.</p>';
    updateCosmStage();
    return;
  }
  const canSelect = !!state.account || !!granitData;
  const slotAtStart = cosmSlot;
  if ($('#cosm-coins')) $('#cosm-coins').textContent = granitData && granitData.me ? `● ${fmtNum(granitData.me.coins)} Coins` : '';
  $('#cosm-hint').textContent = canSelect
    ? 'Nur deine eigenen Cosmetics. Klick zum Anlegen – alle Granit-Spieler sehen deine Auswahl. Neues gibt es im Shop.'
    : 'Melde dich an oder starte einmal das Spiel mit Granit, um deine Cosmetics zu sehen.';
  if (canSelect && ownCosmetics === null) ownCosmetics = (await api.cosmetics.own().catch(() => ({}))) || {};
  if (cosmSlot !== slotAtStart) return; // inzwischen anderer Reiter
  const own = wornCosmetics(false)[cosmSlot] || '';
  const key = SLOT_KEY[cosmSlot];
  $('#cosm-count').textContent = `${(overview.catalog[key] || []).length} verfügbar`;
  const shopCat = granitData && granitData.shop.categories ? granitData.shop.categories.find((c) => c.id === key) : null;
  const shopInfo = {};
  if (shopCat) for (const it of shopCat.items) shopInfo[it.id] = it;
  let items = cosmSlot === 'emote' ? emoteItems() : [{ id: '', name: 'Nichts' }, ...(overview.catalog[key] || [])];
  $('#own-capes').classList.toggle('hidden', cosmSlot !== 'cape' || !canSelect);
  if (cosmSlot === 'cape' && canSelect) {
    if (myCapes === null) await loadMyCapes();
    if (cosmSlot !== slotAtStart) return; // inzwischen anderer Reiter
    const approved = (myCapes || []).filter((x) => x.status === 'approved' && !items.some((i) => i.id === x.id));
    items = [items[0], ...approved.map((x) => ({ id: x.id, name: x.title, own: true })), ...items.slice(1)];
  }
  // Nur Eigenes anzeigen (Wardrobe vom Server). Ohne Anmeldung: alles zum Anschauen.
  const ward = granitData && granitData.me && granitData.me.wardrobe;
  if (ward && canSelect) {
    const owned = new Set(ward[key] || []);
    if (cosmSlot === 'emote') items = items.filter((it) => owned.has(it.id));
    else items = items.filter((it) => !it.id || it.own || owned.has(it.id));
  }
  $('#cosm-count').textContent = cosmSlot === 'emote'
    ? `${items.length} ${items.length === 1 ? 'Emote' : 'Emotes'}`
    : `${Math.max(0, items.length - 1)} in Besitz`;
  if (items.length <= (cosmSlot === 'emote' ? 0 : 1) && ward && canSelect) {
    $('#cosm-grid').innerHTML = `<p class="muted" style="padding:10px">Hier hast du noch nichts. Im <a href="#" id="to-shop-${cosmSlot}">Shop</a> gibt es ${cosmSlot === 'emote' ? 'Emotes' : 'neue Sachen'}.</p>`;
    const link = $('#to-shop-' + cosmSlot); if (link) link.onclick = (e) => { e.preventDefault(); showPage('shop'); };
    if (cosmSlot !== 'emote') { /* 'Nichts' trotzdem erlauben */ } else { updateCosmStage(); return; }
  }
  const prev = cosmPreview && cosmPreview.slot === cosmSlot ? cosmPreview.id || '' : null;
  $('#cosm-grid').innerHTML = items.map((it) => {
    let visual;
    if (!it.id) visual = '<div class="glyph" style="color:var(--dim)"><svg><use href="#i-none"/></svg></div>';
    else if (cosmSlot === 'cape') {
      visual = `<canvas class="cape" width="10" height="16" data-cape="${esc(overview.capeBase + it.id)}.png"></canvas>`;
    } else visual = `<div class="glyph"><img class="cicon" src="cosm/${cosmSlot}/${esc(it.id)}.png" alt="" data-fallback="${SLOT_ICON[cosmSlot]}"></div>`;
    const info = it.id ? shopInfo[it.id] : null;
    const locked = info && !info.owned;
    const price = locked ? (info.teamOnly ? '<small class="price vip">⛨ Nur Team</small>' : info.vipOnly ? '<small class="price vip">★ Nur VIP</small>' : `<small class="price">● ${fmtNum(info.price)}</small>`) : '';
    const cls = [it.id === own && canSelect && cosmSlot !== 'emote' ? 'selected' : '', locked ? 'locked' : '', prev !== null && prev === it.id ? 'previewing' : ''].join(' ');
    return `<button class="citem ${cls}" data-id="${esc(it.id)}" title="Anprobieren">
      ${visual}<b>${esc(it.name)}</b>${price}${it.animated ? '<small>animiert</small>' : ''}${it.exclusive ? '<small>Exklusiv</small>' : ''}${it.own ? '<small>Eigenes</small>' : ''}</button>`;
  }).join('');
  $$('#cosm-grid canvas[data-cape]').forEach(drawCapePreview);
  if (!renderCosmetics._quiet) stagger('#cosm-grid .citem');
  $$('#cosm-grid .citem').forEach((b) => {
    b.onclick = () => {
      cosmPreview = { slot: cosmSlot, id: b.dataset.id || '' };
      $$('#cosm-grid .citem').forEach((x) => x.classList.toggle('previewing', x === b));
      updateCosmAction();
      updateCosmStage();
    };
    // Doppelklick: direkt anlegen, wenn es einem schon gehoert
    b.ondblclick = () => {
      const info = shopInfo[b.dataset.id];
      if (canSelect && cosmSlot !== 'emote' && !(info && !info.owned)) wearCosmetic(cosmSlot, b.dataset.id || '');
    };
  });
  if (!renderCosmetics._quiet) updateCosmStage(); else updateCosmAction();
}


// ---------------- Shop (eigene Seite, täglich wechselnd + Lootboxen) ----------------
const SHOP_SLOT = { emotes: 'emote', capes: 'cape', hats: 'hat', wings: 'wings', pets: 'pet', auras: 'aura', trails: 'trail' };
const RARITY = {
  common: { name: 'Gewöhnlich', color: '#9aa0aa' }, uncommon: { name: 'Ungewöhnlich', color: '#3ddc84' },
  rare: { name: 'Selten', color: '#4aa3ff' }, epic: { name: 'Episch', color: '#b06bff' },
  legendary: { name: 'Legendär', color: '#ffb02e' }, limited: { name: 'Limitiert', color: '#ff5470' },
  team: { name: 'Team', color: '#2dd4bf' }, vip: { name: 'VIP', color: '#ffd23f' },
};
// Kurzer Infotext je Kategorie für die Shop-Karten
const CATDESC = {
  capes: 'Umhang auf deinem Rücken', auras: 'Leuchtender Effekt rund um dich', trails: 'Spur, die dir beim Laufen folgt',
  hats: 'Schmuck auf deinem Kopf', wings: 'Flügel auf deinem Rücken', pets: 'Begleiter an deiner Seite',
  icons: 'Logo neben deinem Namen', emotes: 'Geste für das Emote-Rad',
};
const BOX_ICON = { common: '📦', rare: '🧰', legendary: '💎' };
function shopPrice(price, base) {
  if (!price && price !== 0) return '';
  const old = base && base > price ? `<s>${fmtNum(base)}</s> ` : '';
  return `${old}● ${fmtNum(price)}`;
}
function shopPic(category, id, glyph) {
  if (category === 'capes') return `<canvas class="cape" width="10" height="16" data-cape="${esc((overview ? overview.capeBase : '') + id)}.png"></canvas>`;
  if (category === 'icons') return `<div class="sglyph">${esc(glyph || '?')}</div>`;
  const slot = SHOP_SLOT[category] || category;
  return `<img src="cosm/${esc(slot)}/${esc(id)}.png" alt="" onerror="this.style.visibility='hidden'">`;
}
let dailyShop = null, shopResetTimer = null;
async function loadDailyShop() {
  try { dailyShop = await api.granit('GET', '/api/shop/daily'); granitError = null; }
  catch (e) { dailyShop = null; granitError = e.message; }
  renderShop();
}
function renderShop() {
  if (!dailyShop) {
    $('#shop-coins').textContent = '–';
    $('#feat-grid').innerHTML = `<p class="muted">${esc(granitError || 'Lade …')}</p>`;
    $('#box-grid').innerHTML = ''; $('#vip-grid').innerHTML = '';
    return;
  }
  const d = dailyShop;
  $('#shop-coins').textContent = `● ${fmtNum(d.coins)} Coins`;
  const dt = new Date(d.day + 'T00:00:00');
  $('#shop-daydate').textContent = '— ' + dt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  // Countdown bis zum Wechsel
  clearInterval(shopResetTimer);
  let left = d.resetsIn;
  const tick = () => {
    left -= 1000;
    if (left <= 0) { clearInterval(shopResetTimer); $('#shop-reset').textContent = 'Neue Angebote …'; loadDailyShop(); return; }
    const h = Math.floor(left / 3600000), m = Math.floor(left % 3600000 / 60000), sec = Math.floor(left % 60000 / 1000);
    $('#shop-reset').textContent = `Neue Auswahl in ${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };
  tick(); shopResetTimer = setInterval(tick, 1000);
  // Lootboxen
  $('#box-grid').innerHTML = d.boxes.map((b) => {
    const best = Object.entries(b.odds).sort((x, y) => (RARITY_ORDER_I[y[0]] || 0) - (RARITY_ORDER_I[x[0]] || 0));
    const odds = best.filter(([, v]) => v >= 0.1).slice(0, 3).map(([r, v]) => `<span style="color:${(RARITY[r] || {}).color || '#aaa'}">${(RARITY[r] || {}).name || r} ${v}%</span>`).join(' · ');
    return `<div class="box-card box-${esc(b.id)}">
      <div class="box-ico"><img src="box/${esc(b.id)}.png" alt="" onerror="this.replaceWith(document.createTextNode('🎁'))"></div>
      <b>${esc(b.name)}</b>
      <div class="box-odds">${odds}</div>
      <button class="btn primary" data-box="${esc(b.id)}" ${d.coins < b.price ? 'disabled' : ''}>${shopPrice(b.price, b.basePrice)}</button>
    </div>`;
  }).join('');
  $$('#box-grid [data-box]').forEach((b) => (b.onclick = () => openBoxReveal(b.dataset.box)));
  // Heutige Auswahl
  $('#feat-grid').innerHTML = d.items.map((it) => {
    const rar = RARITY[it.rarity] || RARITY.common;
    const act = it.owned ? '<span class="owned">Gehört dir</span>'
      : `<button class="btn primary" data-buy="${esc(it.category)}|${esc(it.id)}" ${d.coins < it.price ? 'disabled' : ''}>${shopPrice(it.price, it.basePrice)}</button>`;
    return `<div class="feat-card ${it.owned ? 'is-owned' : ''}">
      <div class="fc-viz">${shopPic(it.category, it.id, it.glyph)}</div>
      <b>${esc(it.name)}</b>
      <small class="fc-info">${esc(CATDESC[it.category] || CATN[it.category] || it.category)}</small>
      <div class="fc-meta"><span class="fc-chip">${esc(CATN[it.category] || it.category)}</span><span class="fc-chip" style="color:${rar.color};border-color:${rar.color}66">${esc(rar.name)}</span></div>
      ${act}</div>`;
  }).join('') || '<p class="muted">Heute ist alles ausverkauft – morgen gibt es Neues.</p>';
  $$('#feat-grid canvas[data-cape]').forEach(drawCapePreview);
  $$('#feat-grid [data-buy]').forEach((b) => {
    const [category, id] = b.dataset.buy.split('|');
    const it = d.items.find((x) => x.category === category && x.id === id);
    b.onclick = () => buyShop(category, id, it.name, it.price);
  });
  // VIP
  const v = d.vip;
  const pass = (id, title, sub) => `<div class="vip-card"><div class="sv">★</div><div class="vip-txt"><b>${title}</b><span class="muted">${sub}</span></div>
    <button class="btn primary" data-vip="${id}" ${v.lifetime ? 'disabled' : ''}>${v.lifetime ? 'Hast du schon' : shopPrice(v.prices[id], v.basePrices && v.basePrices[id])}</button></div>`;
  $('#vip-grid').innerHTML = pass('30d', '30 Tage VIP', 'Goldener Name, alle Logos, VIP-Cape, mehr Coins') + pass('lifetime', 'VIP für immer', 'Einmal zahlen, nie wieder ablaufen');
  $$('#vip-grid [data-vip]').forEach((b) => (b.onclick = () => buyShop('vip', b.dataset.vip, b.dataset.vip === '30d' ? '30 Tage VIP' : 'VIP für immer', v.prices[b.dataset.vip])));
  // Creator-Code
  const cr = d.creator;
  $('#cb-state').innerHTML = cr ? `Du unterstützt <b>${esc(cr.name)}</b> (${esc(cr.code)}) – ${cr.discount} % Rabatt auf alles.` : 'Unterstütze einen Creator und spar bei jedem Kauf.';
  if (document.activeElement !== $('#cb-input')) $('#cb-input').value = cr ? cr.code : '';
  $('#cb-clear').classList.toggle('hidden', !cr);
}
const CATN = { capes: 'Cape', hats: 'Hut', wings: 'Flügel', pets: 'Haustier', auras: 'Aura', trails: 'Spur', icons: 'Nametag-Logo', emotes: 'Emote' };
const RARITY_ORDER_I = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5 };

// Lootbox öffnen – mit Aufdeck-Animation
const openBoxReveal = (boxId) => guard(async () => {
  const box = dailyShop.boxes.find((b) => b.id === boxId);
  if (!box) return;
  if (dailyShop.coins < box.price) { toast('Zu wenig Coins.', true); return; }
  if (!(await ask(`${box.name} für ${fmtNum(box.price)} Coins öffnen?`, 'Öffnen', 'Lootbox öffnen?'))) return;
  let r;
  try { r = await api.granit('POST', '/api/shop/lootbox', { id: boxId }); }
  catch (e) { toast(e.message, true); return; }
  const res = r.result;
  const rar = RARITY[res.rarity] || RARITY.common;
  const el = document.createElement('div');
  el.className = 'lootbox-ov';
  const inner = res.item
    ? `<div class="lb-pic">${shopPic(res.item.category, res.item.id, res.item.glyph)}</div><b>${esc(res.item.name)}</b><span class="muted">${esc(CATN[res.item.category] || '')}</span>`
    : `<div class="lb-pic">●</div><b>+${fmtNum(res.coins)} Coins</b><span class="muted">Alles aus dieser Stufe hast du schon</span>`;
  el.innerHTML = `<div class="lb-card" style="--rar:${rar.color}">
      <div class="lb-box" id="lb-box"><img src="box/${esc(boxId)}.png" alt=""></div>
      <div class="lb-reveal">
        <span class="lb-rar" style="color:${rar.color}">${esc(rar.name)}</span>
        ${inner}
        <button class="btn primary" id="lb-ok">Super!</button>
      </div></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('shake'));
  setTimeout(() => { el.classList.add('open'); el.querySelectorAll('canvas[data-cape]').forEach(drawCapePreview); }, 1100);
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); dailyShop.coins = r.coins; ownCosmetics = null; loadGranit(false); renderShop(); };
  el.querySelector('#lb-ok').onclick = close;
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
});

const buyShop = (category, id, name, price) => guard(async () => {
  if (!(await ask(`„${name}“ für ${fmtNum(price)} Coins kaufen?`, 'Kaufen', 'Kaufen?'))) return;
  await api.granit('POST', '/api/shop/buy', { category, id });
  toast(`„${name}“ gekauft.`);
  ownCosmetics = null;
  await loadGranit(false);
  await loadDailyShop();
});
async function saveCreator(code) {
  await guard(async () => {
    if (code) await api.granit('GET', '/api/creator/' + encodeURIComponent(code));
    const r = await api.granit('POST', '/api/me/creator', { code: code || null });
    toast(r.creator ? `Danke! Du unterstützt jetzt ${r.creator.name}.` : 'Creator-Code entfernt.');
    await loadGranit(false);
    await loadDailyShop();
  });
}
$('#cb-save').onclick = () => saveCreator($('#cb-input').value.trim().toUpperCase());
$('#cb-input').onkeydown = (e) => { if (e.key === 'Enter') saveCreator($('#cb-input').value.trim().toUpperCase()); };
$('#cb-clear').onclick = () => saveCreator('');

// ---------------- Granit-Konto (Coins, Belohnungen, VIP, Freunde) ----------------
let granitData = null;
const DAILY_EXTRA_ICON = { emote: '☺', cosmetic: '✦', vip: '★', mystery: '?', random: '?' };
const DAILY_EXTRA_SHORT = { emote: 'Emote', cosmetic: 'Cosmetic', vip: 'VIP', mystery: 'Box', random: 'Zufall' };

/** Kleines Fenster mit dem, was es heute gab (Mystery-Box wird aufgedeckt). */
function showDailyReward(r) {
  const bonus = r.items[r.items.length - 1] || { type: 'coins', amount: r.amount };
  const inner = bonus.type === 'mystery' ? bonus.inner : bonus;
  let pic = '';
  if (inner.type === 'emote') pic = `<img src="cosm/emote/${esc(inner.id)}.png" alt="">`;
  else if (inner.type === 'cosmetic' && inner.category !== 'capes') pic = `<img src="cosm/${esc({ hats: 'hat', wings: 'wings', pets: 'pet', auras: 'aura', trails: 'trail' }[inner.category] || '')}/${esc(inner.id)}.png" alt="">`;
  else pic = `<div class="dr-glyph">${inner.type === 'vip' ? '★' : inner.type === 'coins' ? '●' : '✦'}</div>`;
  const title = r.title || (bonus.type === 'mystery' ? (bonus.big ? 'Große Mystery-Box!' : 'Mystery-Box!') : `Tag ${r.day}`);
  const what = inner.type === 'coins' ? `+${fmtNum(inner.amount)} Coins` : inner.type === 'vip' ? `${inner.days} ${inner.days === 1 ? 'Tag' : 'Tage'} VIP` : inner.type === 'emote' ? `Emote „${inner.name}“` : `${inner.categoryName}: „${inner.name}“`;
  const el = document.createElement('div');
  el.className = 'daily-reward' + (bonus.type === 'mystery' ? ' mystery' : '');
  el.innerHTML = `<div class="dr-card"><small>${esc(title)}</small><div class="dr-box">${pic}</div><b>${esc(what)}</b><span class="muted">+${fmtNum(r.amount)} Coins</span><button class="btn primary">Super!</button></div>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('open'));
  const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 250); };
  el.querySelector('button').onclick = close;
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
}
let granitError = null;
const fmtNum = (n) => Number(n || 0).toLocaleString('de-DE');
async function loadGranit(render) {
  try {
    const [me, shop, friends] = await Promise.all([
      api.granit('GET', '/api/me'), api.granit('GET', '/api/shop'), api.granit('GET', '/api/friends'),
    ]);
    granitData = { me, shop, friends };
    granitError = null;
    granitData.advent = await api.granit('GET', '/api/advent').catch(() => null);
  } catch (e) {
    granitError = e.message;
  }
  updateGranitBadge();
  checkAdmin();
  if (render || $('#page-granit').classList.contains('active')) renderGranit();
  if (granitData && granitData.me && granitData.me.season && granitData.me.season.intro) playSeasonIntro(granitData.me.season.current);
  return granitData;
}

// ---------------- Season-Intro (nur beim allerersten Start) ----------------
let seasonShown = false;
const SEASON_NEWS = [
  ['🛒', 'Neuer Shop', 'Jeden Tag frische Angebote und ein ganz neues Layout.'],
  ['🎁', 'Lootboxen', 'Holz-, Eisen- und Diamantkiste mit kleiner Chance auf Legendäres.'],
  ['⭐', 'Seltenheiten', 'Jedes Item hat jetzt einen Seltenheitsgrad.'],
  ['🎅', 'Weihnachtsmütze', 'Limitiert – gab es nur für alle, die zum Start dabei waren.'],
  ['🧥', 'Cosmetics', 'Deine Seite zeigt jetzt nur noch deine eigenen Sachen.'],
];
function playSeasonIntro(season) {
  if (seasonShown) return; seasonShown = true;
  const ov = document.createElement('div');
  ov.className = 'season-ov';
  ov.innerHTML = `<canvas class="season-cv"></canvas>
    <div class="season-mid">
      <div class="season-label">GRANIT · SEASON</div>
      <div class="season-num"><span class="s-from">0</span><span class="s-to">${season}</span></div>
      <div class="season-sub">Willkommen in Season ${season}</div>
      <div class="season-news">
        <div class="sn-title">Das ist neu</div>
        ${SEASON_NEWS.map(([ic, t, d]) => `<div class="sn-row"><span class="sn-ic">${ic}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></div>`).join('')}
      </div>
      <button class="btn primary season-skip">Los geht's</button>
    </div>`;
  document.body.appendChild(ov);
  requestAnimationFrame(() => ov.classList.add('show'));
  setTimeout(() => ov.classList.add('flip'), 1300);
  setTimeout(() => ov.classList.add('to'), 1600);
  setTimeout(() => ov.classList.add('burst'), 1750);
  setTimeout(() => ov.classList.add('news'), 2600);
  const cv = ov.querySelector('canvas'); const ctx = cv.getContext('2d');
  let W, H, raf, parts = [], t0 = performance.now();
  const resize = () => { W = cv.width = ov.clientWidth; H = cv.height = ov.clientHeight; };
  resize(); window.addEventListener('resize', resize);
  const COLORS = ['#e8833a', '#ffb02e', '#ffd23f', '#ffffff', '#ff7a3c'];
  let bursted = false;
  function spawnBurst() {
    const cy = H * 0.32;
    for (let i = 0; i < 170; i++) {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 7.5;
      parts.push({ x: W / 2, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, c: COLORS[i % COLORS.length], r: 1 + Math.random() * 3 });
    }
  }
  function frame(now) {
    const el = now - t0;
    ctx.clearRect(0, 0, W, H);
    if (!bursted && el >= 1750) { spawnBurst(); bursted = true; }
    for (const pt of parts) {
      pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.12; pt.vx *= 0.99; pt.life -= 0.012;
      if (pt.life <= 0) continue;
      ctx.globalAlpha = Math.max(0, pt.life); ctx.fillStyle = pt.c;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((pt) => pt.life > 0 && pt.y < H + 20);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  let closed = false;
  const done = () => {
    if (closed) return; closed = true;
    cancelAnimationFrame(raf); window.removeEventListener('resize', resize);
    ov.classList.remove('show'); setTimeout(() => ov.remove(), 400);
    api.granit('POST', '/api/me/season/seen', {}).catch(() => {});
    if (granitData && granitData.me && granitData.me.season) granitData.me.season.intro = false;
  };
  ov.querySelector('.season-skip').onclick = done;
  ov.addEventListener('click', (e) => { if (e.target === ov) done(); });
}

function updateGranitBadge() {
  const b = $('#granit-badge');
  if (!granitData) { b.classList.add('hidden'); return; }
  const n = (granitData.me.daily && !granitData.me.daily.claimedToday ? 1 : 0) + ((granitData.friends.incoming || []).length) + (granitData.advent && granitData.advent.active ? granitData.advent.openable : 0);
  b.textContent = n ? String(n) : '';
  b.classList.toggle('hidden', !n);
}
function passIcon(kind) { return { coins: '🪙', emote: '😃', cosmetic: '🎽', vip: '★', mystery: '🎁' }[kind] || '🎁'; }
function fmtGoalVal(metric, v) {
  if (metric === 'ms') { const h = v / 3600000; return (Number.isInteger(h) ? h : h.toFixed(1)) + ' h'; }
  if (metric === 'coins') return fmtNum(v);
  return String(v);
}
function renderPass() {
  const el = $('#g-pass'); if (!el) return;
  const me = granitData && granitData.me;
  const p = me && me.pass, ch = me && me.challenges;
  if (!p) { el.innerHTML = ''; return; }
  const pct = Math.round(100 * p.inLevel / p.perLevel);
  const tiles = p.levels.map((lv) => {
    const f = lv.free, pr = lv.prem;
    const fCls = f.claimed ? 'done' : f.claimable ? 'can' : 'locked';
    const pCls = pr.claimed ? 'done' : pr.claimable ? 'can' : pr.locked ? 'vip' : 'locked';
    return `<div class="ptile ${lv.reached ? 'reached' : ''}">
      <div class="plvl">${lv.level}</div>
      <button class="prw ${fCls}" data-lvl="${lv.level}" data-track="free" ${f.claimable ? '' : 'disabled'} title="Gratis: ${esc(f.name)}">${passIcon(f.kind)}${f.claimed ? '<i class="pchk">✔</i>' : ''}</button>
      <button class="prw prem ${pCls}" data-lvl="${lv.level}" data-track="prem" ${pr.claimable ? '' : 'disabled'} title="Premium: ${esc(pr.name)}${pr.locked ? ' (nur VIP)' : ''}">${pr.locked ? '🔒' : passIcon(pr.kind)}${pr.claimed ? '<i class="pchk">✔</i>' : ''}</button>
    </div>`;
  }).join('');
  const chHtml = ch && ch.list ? ch.list.map((c) => {
    const cpct = Math.round(100 * c.have / c.goal);
    return `<div class="chal ${c.done ? 'done' : ''}">
      <div class="chal-top"><b>${esc(c.name)}</b><span class="muted">+${fmtNum(c.coins)} 🪙 · ${fmtNum(c.xp)} XP</span></div>
      <div class="gbar"><i style="width:${cpct}%"></i></div>
      <div class="chal-bot"><small class="muted">${fmtGoalVal(c.metric, c.have)} / ${fmtGoalVal(c.metric, c.goal)}</small>
      ${c.claimed ? '<span class="chal-ok">✔ abgeholt</span>' : c.done ? `<button class="btn primary sm" data-chal="${esc(c.id)}">Abholen</button>` : ''}</div>
    </div>`;
  }).join('') : '';
  const resetDays = ch ? Math.max(1, Math.ceil(ch.resetIn / 86400000)) : 7;
  el.innerHTML = `<h2>🎫 Season ${p.season} · Battle Pass</h2>
    <div class="pass-head"><div><b>Stufe ${p.level}</b>${p.level >= p.maxLevel ? ' <span class="muted">(max)</span>' : ''}<span class="muted"> · ${fmtNum(p.xp)} XP</span></div>
      ${p.vip ? '<span class="chip vip">VIP – Premium frei</span>' : '<span class="chip">Premium nur mit VIP</span>'}</div>
    <div class="gbar big"><i style="width:${pct}%"></i></div>
    <small class="muted">${p.level >= p.maxLevel ? 'Höchste Stufe erreicht' : `noch ${fmtNum(p.perLevel - p.inLevel)} XP bis Stufe ${p.level + 1}`} · XP fürs Spielen und die Tagesbelohnung</small>
    <div class="ptrack">${tiles}</div>
    <h3 class="pass-sub">Wochen-Challenges <span class="muted">· neu in ${resetDays} Tg.</span></h3>
    <div class="chals">${chHtml || '<p class="muted">Keine aktiven Challenges.</p>'}</div>`;
  el.querySelectorAll('.prw.can:not([disabled])').forEach((btn) => {
    btn.onclick = () => guard(async () => {
      const r = await api.granit('POST', '/api/pass/claim', { level: Number(btn.dataset.lvl), track: btn.dataset.track });
      toast('Belohnung: ' + (r.text || 'abgeholt'));
      ownCosmetics = null;
      await loadGranit(true);
    });
  });
  el.querySelectorAll('[data-chal]').forEach((btn) => {
    btn.onclick = () => guard(async () => {
      const r = await api.granit('POST', '/api/challenges/claim', { id: btn.dataset.chal });
      toast(`Challenge geschafft! +${fmtNum(r.reward.coins)} Coins · ${fmtNum(r.reward.xp)} XP`);
      await loadGranit(true);
    });
  });
}
function renderGranit() {
  if (!granitData) {
    $('#granit-coins').textContent = '–';
    const msg = `<p class="muted">${esc(granitError || 'Lade …')}</p>`;
    $('#g-me').innerHTML = '<h2>Mein Granit</h2>' + msg;
    ['#g-daily', '#g-vip', '#g-friends'].forEach((id) => ($(id).innerHTML = ''));
    return;
  }
  const { me, friends } = granitData;
  $('#granit-coins').textContent = '● ' + fmtNum(me.coins) + ' Coins';
  // Konto
  const vipText = me.vip.active ? (me.vip.lifetime ? 'VIP auf Lebenszeit' : `VIP bis ${new Date(me.vip.until).toLocaleDateString('de-DE')}`) : 'Kein VIP';
  $('#g-me').innerHTML = `<h2>Mein Granit</h2>
    <div class="g-head"><img src="https://mc-heads.net/avatar/${esc(me.uuid)}/48" alt=""><div>
      <b style="${me.vip.active ? 'color:#ffc94a' : ''}">${esc(me.iconGlyph || '⛏')} ${esc(me.name)}</b><div>
      ${me.roleName ? `<span class="chip role">${esc(me.roleName)}</span>` : ''}<span class="chip ${me.vip.active ? 'vip' : ''}">${esc(vipText)}</span></div></div></div>
    <div class="g-stat"><div><b>${fmtNum(me.coins)}</b><span class="muted">Coins</span></div>
      <div><b>${me.daily.streak}</b><span class="muted">Tage in Folge</span></div>
      <div><b>${(friends.friends || []).filter((f) => f.online).length}/${(friends.friends || []).length}</b><span class="muted">Freunde online</span></div></div>
    <p class="muted" style="margin-top:12px">Im Spiel: <b>ESC → Granit Client</b> (Freunde, Shop, Welt teilen). Hier im Launcher: Shop und Cosmetics.</p>`;
  renderAdvent();
  // Tagesbelohnung + Online-Coins
  const d = me.daily;
  const days = d.rewards.map((c, i) => {
    const day = i + 1;
    const done = day < d.nextDay || (day === d.nextDay && d.claimedToday);
    const today = day === d.nextDay && !d.claimedToday;
    const ex = d.plan && d.plan[i] ? d.plan[i].extra : null;
    const exHtml = ex ? `<span class="dex dex-${ex}" title="${esc(d.plan[i].extraName)}">${DAILY_EXTRA_ICON[ex] || '+'}<small>${esc(DAILY_EXTRA_SHORT[ex] || '')}</small></span>` : '';
    const rnd = d.plan && d.plan[i] && d.plan[i].random;
    return `<div class="day ${done ? 'done' : ''} ${today ? 'today' : ''} ${day === d.rewards.length ? 'big' : ''}" ${rnd ? 'title="Zufällig: etwa die Hälfte bis fast das Doppelte"' : ''}>Tag ${day}<b>${rnd ? '~' : '+'}${c}</b>${exHtml}</div>`;
  }).join('');
  const lastHtml = d.claimedToday && d.last && d.last.text ? `<p class="daily-last">Heute bekommen: <b>${esc(d.last.text)}</b></p>` : '';
  const left = Math.max(0, me.online.stepMs - me.online.progressMs);
  const pct = Math.round(100 * me.online.progressMs / me.online.stepMs);
  $('#g-daily').innerHTML = `<h2>Belohnungen</h2><div class="days">${days}</div>${lastHtml}
    <button class="btn ${d.claimedToday ? '' : 'primary'}" id="g-claim" ${d.claimedToday ? 'disabled' : ''}>${d.claimedToday ? '✔ Heute abgeholt' : d.plan && d.plan[0] && d.plan[0].random ? `Tag ${d.nextDay}: Zufallsbelohnung abholen` : `Tag ${d.nextDay} abholen: +${d.rewards[d.nextDay - 1]} Coins`}</button>
    <p class="muted" style="margin-top:12px">Online-Belohnung: alle 30 Minuten im Spiel +${me.online.reward} Coins</p>
    <div class="gbar"><i style="width:${pct}%"></i></div><small class="muted">noch ${Math.ceil(left / 60000)} Minuten Spielzeit bis zu den nächsten Coins</small>`;
  const claim = $('#g-claim');
  if (claim && !d.claimedToday) claim.onclick = () => guard(async () => {
    const r = await api.granit('POST', '/api/daily/claim');
    toast(r.text ? `Tag ${r.day}: ${r.text}` : `+${r.amount} Coins – Tag ${r.day}`);
    showDailyReward(r);
    ownCosmetics = null;
    await loadGranit(true);
  });
  // Season 2: Battle Pass + Wochen-Challenges
  renderPass();
  // VIP
  const life = me.vip.lifetime;
  $('#g-vip').innerHTML = `<h2>★ VIP-Pass</h2><p class="muted">${esc(vipText)}</p>
    <ul class="perks"><li>Goldener Name und VIP-Abzeichen</li><li>Alle Nametag-Logos frei + VIP-Logo ✪</li><li>Animiertes VIP-Cape</li><li>+50 % Online-Coins, doppelte Tagesbelohnung</li></ul>
    ${life ? '<div class="vip-offers"><span class="vip-active">✓ VIP aktiv – für immer</span></div>' : `<div class="vip-offers">
      <button class="btn" id="vip-30">30 Tage · ${fmtNum(me.vip.prices['30d'])} Coins</button>
      <button class="btn primary" id="vip-life">Lebenslang · ${fmtNum(me.vip.prices.lifetime)} Coins</button>
    </div>`}`;
  const buyVip = (id, label, price) => guard(async () => {
    if (me.coins < price) { toast(`Dir fehlen ${fmtNum(price - me.coins)} Coins`, true); return; }
    if (!await ask(`VIP ${label} für ${fmtNum(price)} Coins kaufen?`)) return;
    await api.granit('POST', '/api/shop/buy', { category: 'vip', id });
    toast('Willkommen im VIP-Club ★');
    await loadGranit(true);
  });
  if (!life) {
    $('#vip-30').onclick = () => buyVip('30d', '30 Tage', me.vip.prices['30d']);
    $('#vip-life').onclick = () => buyVip('lifetime', 'lebenslang', me.vip.prices.lifetime);
  }
  // Freunde (kompakte Übersicht in der Granit-Seite; volle Verwaltung im Freunde-Tab)
  const onlineN = (friends.friends || []).filter((f) => f.online).length;
  const incN = (friends.incoming || []).length;
  if ($('#g-friends')) {
    $('#g-friends').innerHTML = `<h2>Freunde</h2>
      <div class="stats"><div class="stat"><b>${(friends.friends || []).length}</b><small>Freunde</small></div>
      <div class="stat"><b>${onlineN}</b><small>online</small></div>
      <div class="stat"><b>${incN}</b><small>Anfragen</small></div></div>
      <button class="btn primary" id="g-friends-open" style="margin-top:14px;width:100%">Freunde verwalten</button>`;
    $('#g-friends-open').onclick = () => showPage('friends');
  }
  updateFriendsBadge();
  renderFriends();
}

// ---------------- Freunde (eigener Tab) ----------------
function updateFriendsBadge() {
  const b = $('#friends-badge'); if (!b) return;
  const n = granitData && granitData.friends ? (granitData.friends.incoming || []).length : 0;
  b.textContent = n; b.classList.toggle('hidden', !n);
}
function renderFriends() {
  const box = $('#fr-list');
  if (!box || !granitData) return;
  const { friends } = granitData;
  const inc = (friends.incoming || []).map((p) => `<div class="friend"><span class="dot on"></span><div class="grow"><b>${esc(p.name)}</b><small>möchte dein Freund sein</small></div>
    <button class="btn primary small" data-f="accept" data-u="${esc(p.uuid)}">Annehmen</button><button class="btn small" data-f="decline" data-u="${esc(p.uuid)}">Nein</button></div>`).join('');
  const list = (friends.friends || []).map((f) => `<div class="friend"><span class="dot ${f.world ? 'world' : f.presence === 'launcher' ? 'launcher' : f.online ? 'on' : ''}"></span><img src="https://mc-heads.net/avatar/${esc(f.uuid)}/24" alt="">
    <div class="grow"><b style="${f.vip ? 'color:#ffc94a' : ''}">${esc(f.icon || 'G')} ${esc(f.name)}</b>${f.roleName ? ` <span class="chip role">${esc(f.roleName)}</span>` : ''}
    <small>${esc(f.status || (f.online ? (f.server ? 'Spielt auf ' + f.server : 'Online') : 'Offline'))}</small>
    ${f.world ? `<div class="f-world">${f.world.icon ? `<img src="${esc(f.world.icon)}" alt="">` : ''}<div><b>${f.world.server ? 'Server' : 'Welt'}: ${esc(f.world.world)}</b>${f.world.desc ? `<span>${esc(f.world.desc)}</span>` : ''}<span class="muted">${esc(f.world.version || '')}${f.world.players ? ' · ' + f.world.players + ' online' : ''} · Beitreten im Spiel: ESC → Granit Client → Freunde</span></div></div>` : ''}</div>
    <button class="btn small" data-f="remove" data-u="${esc(f.uuid)}" data-n="${esc(f.name)}">Entfernen</button></div>`).join('');
  const out = (friends.outgoing || []).map((p) => `<div class="friend"><span class="dot"></span><div class="grow"><b>${esc(p.name)}</b><small>Anfrage gesendet</small></div><button class="btn small" data-f="cancel" data-u="${esc(p.uuid)}">Zurückziehen</button></div>`).join('');
  box.innerHTML = `<div class="fr-add"><input class="field" id="fr-name" placeholder="Minecraft-Name" maxlength="16"><button class="btn primary" id="fr-add">Hinzufügen</button></div>
    ${inc ? `<div class="fr-section-title">Anfragen</div>${inc}` : ''}
    <div class="fr-section-title">Deine Freunde${(friends.friends || []).length ? ` · ${onlineN2(friends)} online` : ''}</div>
    ${list || '<p class="fr-empty">Noch keine Freunde – füge jemanden hinzu, der auch Granit nutzt.</p>'}
    ${out ? `<div class="fr-section-title">Gesendet</div>${out}` : ''}`;
  const add = () => guard(async () => {
    const n = $('#fr-name').value.trim();
    if (!n) return;
    const r = await api.granit('POST', '/api/friends/add', { name: n });
    toast(r.status === 'friends' ? `${r.name} ist jetzt dein Freund` : `Anfrage an ${r.name} gesendet`);
    await loadGranit(true);
  });
  $('#fr-add').onclick = add;
  $('#fr-name').onkeydown = (e) => { if (e.key === 'Enter') add(); };
  $$('#fr-list [data-f]').forEach((b) => (b.onclick = () => guard(async () => {
    if (b.dataset.f === 'remove' && !await ask(`${b.dataset.n} aus der Freundesliste entfernen?`)) return;
    await api.granit('POST', '/api/friends/' + b.dataset.f, { uuid: b.dataset.u });
    await loadGranit(true);
  })));
}
function onlineN2(friends) { return (friends.friends || []).filter((f) => f.online).length; }

// ---------------- Handy-App ----------------
function renderPhone(extra) {
  const box = $('#g-phone');
  if (!box) return;
  box.innerHTML = `<h2>Granit-App fürs Handy</h2>
    <p class="muted">Chat mit Fotos, Freunde, Shop, Tagesbelohnung und Support – auf Android und iPhone. Einfach den QR-Code mit der Handy-Kamera scannen.</p>
    ${extra || ''}
    <div class="row" style="gap:8px;margin-top:8px"><button class="btn primary" id="phone-link">Handy verbinden</button><button class="btn" id="phone-off">Alle Handys abmelden</button></div>`;
  $('#phone-link').onclick = () => guard(async () => {
    const r = await api.granit('POST', '/api/app/code');
    const q = await api.appQr(r.code);
    renderPhone(`<div class="phone-qr">${q.svg}<div><div class="muted">Oder öffne</div><b class="phone-url">${esc(q.base)}</b><div class="muted" style="margin-top:6px">und gib diesen Code ein:</div><div class="phone-code">${esc(r.code)}</div><div class="muted">5 Minuten gültig · ${r.devices.length} Handy(s) verbunden</div></div></div>`);
  });
  $('#phone-off').onclick = () => guard(async () => {
    await api.granit('POST', '/api/app/devices', { all: true });
    toast('Alle Handys wurden abgemeldet');
    renderPhone();
  });
}
setTimeout(renderPhone, 500);
setInterval(() => { if (granitData || !granitError) loadGranit(false); }, 60_000);
setTimeout(() => loadGranit(false), 2500);

// ---------------- Konto ----------------
let accountList = [];
async function refreshAccounts() {
  accountList = (await api.accounts.list().catch(() => [])) || [];
  renderAccount();
}
function renderAccount() {
  const a = state.account;
  $('#account-name').textContent = a ? a.name : 'Anmelden';
  $('#account-avatar').src = a ? `https://mc-heads.net/avatar/${a.uuid}/64` : 'icon.png';
  $('#account-sub').textContent = a ? (a.local ? 'Lokales Konto' : accountList.length > 1 ? `${accountList.length} Konten` : 'Angemeldet') : 'Nicht angemeldet';
  updatePlayLocal();
  const others = accountList.filter((x) => !a || x.uuid !== a.uuid);
  $('#account-menu').innerHTML = (a
    ? `<button disabled><span class="mi"><img src="https://mc-heads.net/avatar/${esc(a.uuid)}/32" alt="" style="width:28px;height:28px;image-rendering:pixelated"></span><span>${esc(a.name)}<small>aktives Konto</small></span></button>`
      + others.map((o) => `<button class="acc-switch" data-uuid="${esc(o.uuid)}"><span class="mi"><img src="https://mc-heads.net/avatar/${esc(o.uuid)}/32" alt="" style="width:28px;height:28px;image-rendering:pixelated"></span><span>${esc(o.name)}<small>wechseln</small></span></button>`).join('')
      + `<button id="menu-add"><span class="mi"><svg><use href="#i-play"/></svg></span><span>Konto hinzufügen<small>weiteres Microsoft-Konto</small></span></button>`
      + `<hr><button id="menu-logout"><span class="mi"><svg><use href="#i-none"/></svg></span><span>${esc(a.name)} abmelden</span></button>`
    : `<button id="menu-login"><span class="mi"><svg><use href="#i-play"/></svg></span><span>Mit Microsoft anmelden<small>für den eigenen Spielstart</small></span></button>`)
    + (isTeamMember() ? `<button id="menu-local"><span class="mi"><svg><use href="#i-profiles"/></svg></span><span>Lokales Granit-Konto<small>nur fürs Team – ohne Minecraft</small></span></button>` : '')
    + `<hr><button id="menu-settings"><span class="mi"><svg><use href="#i-settings"/></svg></span><span>Einstellungen</span></button>`;
  $('#menu-settings').onclick = () => showPage('settings');
  if ($('#menu-local')) $('#menu-local').onclick = () => openLocalModal();
  const ml = $('#menu-login');
  if (ml) ml.onclick = startLogin;
  const ma = $('#menu-add');
  if (ma) ma.onclick = startLogin;
  const logout = () => guard(async () => {
    state.account = await api.auth.logout();
    ownCosmetics = null; granitData = null;
    await refreshAccounts();
    loadSkin();
  });
  const mo = $('#menu-logout');
  if (mo) mo.onclick = logout;
  $$('.acc-switch').forEach((b) => (b.onclick = () => guard(async () => {
    state.account = await api.accounts.select(b.dataset.uuid);
    ownCosmetics = null; granitData = null;
    await refreshAccounts();
    loadSkin();
    toast(`Aktives Konto: ${state.account.name}` + (state.running ? ' – gilt ab dem nächsten Start' : ''));
  })));
  $('#acc-box').innerHTML = a
    ? `<div class="acc-row"><img src="https://mc-heads.net/avatar/${esc(a.uuid)}/64" alt=""><div><b>${esc(a.name)}</b><div class="muted">Aktiv${accountList.length > 1 ? ` · ${accountList.length} Konten gespeichert` : ''}</div></div></div>
       <div class="acc-list">${others.map((o) => `<button class="btn acc-switch" data-uuid="${esc(o.uuid)}"><img src="https://mc-heads.net/avatar/${esc(o.uuid)}/24" alt="">${esc(o.name)}</button>`).join('')}</div>
       <div class="row"><button class="btn" id="acc-add">+ Konto hinzufügen</button><button class="btn" id="acc-logout">Abmelden</button></div>`
    : `<p class="muted">Melde dich an, um Minecraft direkt aus dem Granit Launcher zu starten.</p><div class="row"><button class="btn primary" id="acc-login">Mit Microsoft anmelden</button></div>`;
  const lo = $('#acc-logout');
  if (lo) lo.onclick = logout;
  const li = $('#acc-login');
  if (li) li.onclick = startLogin;
  const aa = $('#acc-add');
  if (aa) aa.onclick = startLogin;
  $$('#acc-box .acc-switch').forEach((b) => (b.onclick = () => guard(async () => {
    state.account = await api.accounts.select(b.dataset.uuid);
    ownCosmetics = null; granitData = null;
    await refreshAccounts();
    loadSkin();
  })));
}

async function startLogin() {
  await saveSettingsFromForm();
  const res = await guard(() => api.auth.login());
  if (res) toast('Anmeldefenster geöffnet – melde dich mit deinem Microsoft-Konto an.');
}
api.on('auth:done', (acc) => {
  state.account = acc;
  ownCosmetics = null;
  granitData = null;
  refreshAccounts();
  loadSkin();
  toast(`Angemeldet als ${acc.name}`);
});
api.on('accounts:changed', (acc) => { state.account = acc; ownCosmetics = null; granitData = null; refreshAccounts(); loadSkin(); toast(`Konto gewechselt: ${acc.name}`); });
api.on('navigate', (page) => {
  if (page === 'accounts') { showPage('settings'); toast('Hier ein weiteres Konto hinzufügen – danach im Spiel wechseln.'); }
  else showPage(page);
});
api.on('auth:error', (e) => {
  if (e.cancelled) return;
  toast(e.message, true, 12000);
});

// ---------------- Hintergrund ----------------
async function loadBackground() {
  const bg = await api.bg.get().catch(() => ({ type: 'plain' }));
  const el = $('#home-bg'), cv = $('#landscape');
  const isLand = bg.type === 'landscape';
  cv.classList.toggle('hidden', !isLand);
  el.classList.toggle('hidden', isLand);
  el.classList.toggle('plain', bg.type !== 'image');
  if (bg.type === 'image' && bg.url) {
    el.style.backgroundImage = `url("${bg.url}")`;
    el.classList.remove('kb'); void el.offsetWidth; el.classList.add('kb');
  } else el.style.backgroundImage = '';
  $('.home').classList.toggle('photo', !isLand);
  if (bg.empty) $('#bg-change span').textContent = 'Bild wählen';
}
async function pickBackground() {
  const s = await api.bg.pick();
  if (!s) return;
  state.settings = s;
  toast('Hintergrund geändert');
  loadBackground();
  if ($('#page-settings').classList.contains('active')) fillSettings();
}
$('#bg-change').onclick = () => guard(pickBackground);

// ---------------- Discord ----------------
function renderDiscord() {
  // Discord wird nur noch ueber /verify auf dem Granit-Discord verknuepft (keine Discord-Anmeldung im Launcher)
  const box = $('#discord-box');
  if (box) box.innerHTML = '';
}
$('#set-discordRpc').addEventListener('change', async () => { await saveSettingsFromForm(); api.discord.presence(); });

// Discord-Server: /verify-Code eingeben -> Rollen werden verknuepft
const DC_ROLE = { owner: 'Inhaber', admin: 'Admin', dev: 'Dev', mod: 'Moderator', supporter: 'Supporter', vip: 'VIP', creator: 'Creator' };
async function renderDcVerify() {
  const box = $('#dc-verify');
  if (!box) return;
  let st = null;
  try { st = await api.granit('GET', '/api/me/discord'); } catch { st = null; }
  if (!st) { box.innerHTML = '<p class="muted small">Melde dich an, um deinen Discord-Server-Rang zu verknüpfen.</p>'; return; }
  const roles = ['Verifiziert', ...(st.roles || []).map((r) => DC_ROLE[r]).filter(Boolean)];
  box.innerHTML = st.discord
    ? `<div class="dc-ok"><b>Granit-Discord verknüpft</b><span class="muted small">als ${esc(st.discord.name)} · Rollen: ${roles.map(esc).join(', ')}</span></div><button class="btn ghost" id="dcv-unlink">Trennen</button>`
    : `<div class="dc-ok"><b>Rollen auf dem Granit-Discord</b><span class="muted small">Schreib im Discord <code>/verify</code> und gib den Code hier ein – dann bekommst du automatisch deine Rollen.</span></div>
       <input id="dcv-code" class="field" maxlength="7" placeholder="CODE" spellcheck="false" style="text-transform:uppercase;width:120px;letter-spacing:2px">
       <button class="btn primary" id="dcv-go">Verknüpfen</button>`;
  const go = $('#dcv-go');
  if (go) {
    const send = () => guard(async () => {
      const code = $('#dcv-code').value.trim();
      if (code.length < 6) { toast('Der Code hat 6 Zeichen', true); return; }
      const r = await api.granit('POST', '/api/me/discord', { code });
      toast(`Discord verknüpft (${r.discord.name}) – deine Rollen kommen gleich.`);
      renderDcVerify();
    });
    go.onclick = send;
    $('#dcv-code').onkeydown = (e) => { if (e.key === 'Enter') send(); };
  }
  const un = $('#dcv-unlink');
  if (un) un.onclick = () => guard(async () => {
    if (!(await ask('Discord-Verknüpfung trennen? Deine Rollen auf dem Server werden entfernt.', 'Trennen', 'Trennen?'))) return;
    await api.granit('DELETE', '/api/me/discord');
    toast('Getrennt.'); renderDcVerify();
  });
}

// ---------------- Einstellungen ----------------
function fillSettings() {
  const s = state.settings;
  $('#set-startMode').value = s.startMode;
  $('#set-afterLaunch').value = s.afterLaunch;
  $('#set-defaultRam').value = s.defaultRam;
  $('#ram-value').textContent = s.defaultRam + ' GB';
  $('#set-width').value = s.width || '';
  $('#set-height').value = s.height || '';
  $('#set-fullscreen').checked = !!s.fullscreen;
  $('#set-showSnapshots').checked = !!s.showSnapshots;
  $('#set-autoUpdate').checked = s.autoUpdate !== false;
  $('#set-discordRpc').checked = s.discordRpc !== false;
  renderDiscord();
  $('#accent-swatches').innerHTML = ACCENTS.map((a) =>
    `<button class="swatch ${a === s.accent ? 'active' : ''}" data-a="${a}" style="background:${a}"></button>`).join('')
    + `<input type="color" id="accent-custom" value="${esc(s.accent)}" title="Eigene Farbe">`;
  $('#bg-swatches').innerHTML = BACKGROUNDS.map(([id, name]) => `<button class="swatch wide ${id === s.background ? 'active' : ''}" data-bg="${id}">${name}</button>`).join('');
  $$('#accent-swatches .swatch').forEach((b) => (b.onclick = () => { s.accent = b.dataset.a; applyTheme(); saveSettingsFromForm(); fillSettings(); }));
  $('#accent-custom').oninput = (e) => { s.accent = e.target.value; applyTheme(); };
  $('#accent-custom').onchange = () => { saveSettingsFromForm(); fillSettings(); };
  $$('#bg-swatches .swatch').forEach((b) => (b.onclick = async () => {
    if (b.dataset.bg === 'image') { await pickBackground(); return; }
    s.background = b.dataset.bg; await saveSettingsFromForm(); applyTheme(); fillSettings();
  }));
}

async function saveSettingsFromForm() {
  const s = state.settings;
  s.startMode = $('#set-startMode').value;
  s.afterLaunch = $('#set-afterLaunch').value;
  s.defaultRam = Number($('#set-defaultRam').value);
  s.width = Number($('#set-width').value) || 0;
  s.height = Number($('#set-height').value) || 0;
  s.fullscreen = $('#set-fullscreen').checked;
  s.showSnapshots = $('#set-showSnapshots').checked;
  s.autoUpdate = $('#set-autoUpdate').checked;
  s.discordRpc = $('#set-discordRpc').checked;
  state.settings = await api.saveSettings(s);
}
['#set-startMode', '#set-afterLaunch', '#set-defaultRam', '#set-width', '#set-height', '#set-fullscreen', '#set-showSnapshots', '#set-autoUpdate']
  .forEach((id) => $(id).addEventListener('change', saveSettingsFromForm));
$('#set-defaultRam').addEventListener('input', () => ($('#ram-value').textContent = $('#set-defaultRam').value + ' GB'));

// ---------------- Granit-Dienst ----------------
async function loadOverview() {
  overview = await api.overview().catch(() => null);
  const st = $('#server-status');
  const online = overview && overview.online;
  st.className = 'server-status ' + (online ? 'ok' : 'bad');
  st.querySelector('span').textContent = online ? `${overview.players} Granit-Spieler online` : 'Granit-Dienst offline';
  const news = online && overview.news.length ? overview.news.slice(0, 4) : [{ title: 'Willkommen bei Granit', text: 'Rechte Shift-Taste im Spiel öffnet das Granit-Menü.', date: '' }];
  $('#news').innerHTML = news.map((n) => `
    <div class="ncard">
      ${n.image ? `<div class="nimg" style="background-image:url('${esc(n.image)}')"></div>` : ''}
      ${n.date ? `<time>${esc(new Date(n.date).toLocaleDateString('de-DE'))}</time>` : ''}
      <b>${esc(n.title)}</b><p>${esc(n.text)}</p>
    </div>`).join('');
  if ($('#page-cosmetics').classList.contains('active')) quietCosmetics();
  if ($('#page-news') && $('#page-news').classList.contains('active')) renderNewsPage();
}

// Eigene News-Seite: alle (nicht gelöschten) Neuigkeiten
async function renderNewsPage() {
  const box = $('#news-all');
  if (!box) return;
  if (!box.children.length) box.innerHTML = '<p class="muted">Lädt …</p>';
  if (!overview) await loadOverview().catch(() => {});
  const list = (overview && Array.isArray(overview.news)) ? overview.news : [];
  if (!list.length) { box.innerHTML = '<div class="empty">Noch keine Neuigkeiten.</div>'; return; }
  box.innerHTML = list.map((n) => `
    <article class="ncard news-item">
      ${n.image ? `<div class="nimg" style="background-image:url('${esc(n.image)}')"></div>` : ''}
      ${n.date ? `<time>${esc(new Date(n.date).toLocaleDateString('de-DE'))}</time>` : ''}
      <b>${esc(n.title)}</b><p>${esc(n.text)}</p>
    </article>`).join('');
  stagger('#news-all .ncard');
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
  viewerHome = makeViewer($('#skin-canvas'), 300, 380);
  viewerSkins = makeViewer($('#skin-canvas-2'), 360, 440);
  if (viewerHome) { viewerHome.zoom = 0.72; viewerHome.autoRotate = false; viewerHome.playerObject.rotation.y = 0.45; viewerHome.animation = new skinview3d.WalkingAnimation(); viewerHome.animation.speed = 0.55; }
  if (viewerSkins) viewerSkins.autoRotate = false;
  $$('[data-anim]').forEach((b) => (b.onclick = () => {
    $$('[data-anim]').forEach((x) => x.classList.toggle('active', x === b));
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
  if (ownCosmetics === null) ownCosmetics = (await api.cosmetics.own().catch(() => null)) || null;
  refreshAvatars();
  if ($('#page-cosmetics').classList.contains('active')) updateCosmStage();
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
      <span class="scount">${count}</span><span class="bars ${bars}"><i></i><i></i><i></i><i></i></span><span class="join">JOIN</span>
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

// ---------------- Screenshots ----------------
async function renderShots() {
  const grid = $('#shots-grid');
  grid.innerHTML = '<p class="muted">Lade …</p>';
  const list = await guard(() => api.shots.list()) || [];
  if (!list.length) { grid.innerHTML = '<div class="empty">Noch keine Screenshots. Drück im Spiel F2.</div>'; return; }
  grid.innerHTML = list.map((x, i) => `
    <div class="shot">
      <img src="${x.thumb}" alt="" data-i="${i}">
      <div class="sbar">
        <span>${esc(x.profile)} • ${new Date(x.time).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</span>
        <button data-copy="${i}" title="In Zwischenablage kopieren"><svg><use href="#i-copy"/></svg></button>
        <button data-del="${i}" title="Löschen (Papierkorb)"><svg><use href="#i-trash"/></svg></button>
      </div>
    </div>`).join('');
  stagger('#shots-grid .shot');
  $$('#shots-grid img').forEach((im) => (im.onclick = () => api.shots.open(list[im.dataset.i].file)));
  $$('#shots-grid [data-copy]').forEach((b) => (b.onclick = () => guard(async () => { await api.shots.copy(list[b.dataset.copy].file); toast('Bild kopiert'); })));
  $$('#shots-grid [data-del]').forEach((b) => (b.onclick = () => guard(async () => { await api.shots.remove(list[b.dataset.del].file); toast('In den Papierkorb verschoben'); renderShots(); })));
}
$('#shots-folder').onclick = () => api.shots.folder();

// ---------------- Team ----------------
let teamTab = 'players', teamUsers = [], teamMe = null, teamSel = null, teamMods = [], xmEditing = null;
const ROLE_LABEL = { owner: 'Inhaber', admin: 'Admin', dev: 'Dev', mod: 'Moderator', supporter: 'Supporter' };

/** Team-Bereich zeigen, wenn das Granit-Konto eine Rolle hat oder ein gueltiger Admin-Schluessel eingetragen ist. */
function isTeamMember() { return !!(granitData && granitData.me && granitData.me.role); }
async function checkAdmin() {
  const role = granitData && granitData.me && granitData.me.role;
  let ok = !!role;
  if (!ok && state.settings.adminKey) ok = await api.admin.check(state.settings.adminKey).catch(() => false);
  $('#nav-admin').classList.toggle('hidden', !ok);
  // Erweiterungen nur fuer Team und VIP sichtbar
  const vip = !!(granitData && granitData.me && granitData.me.vip && granitData.me.vip.active);
  if ($('#nav-ext')) $('#nav-ext').classList.toggle('hidden', !(!!role || vip || ok));
  renderAccount(); // Konto-Menü neu aufbauen, damit „Lokales Konto" nur fürs Team erscheint
  return ok;
}

$$('#team-tabs .tab').forEach((t) => t.addEventListener('click', () => {
  teamTab = t.dataset.ttab;
  $$('#team-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
  renderAdmin();
}));

const can = (perm) => !!teamMe && (teamMe.perms || []).includes(perm);

async function renderAdmin() {
  $('#team-players').classList.toggle('hidden', teamTab !== 'players');
  $('#team-news').classList.toggle('hidden', teamTab !== 'news');
  $('#team-mods').classList.toggle('hidden', teamTab !== 'mods');
  $('#team-creators').classList.toggle('hidden', teamTab !== 'creators');
  $('#team-capes').classList.toggle('hidden', teamTab !== 'capes');
  if (teamTab === 'players') return loadTeamUsers();
  if (teamTab === 'capes') return loadTeamCapes();
  if (teamTab === 'news') return renderNewsAdmin();
  if (teamTab === 'creators') return loadCreators();
  return loadTeamMods();
}

async function loadTeamUsers() {
  const r = await guard(() => api.team('GET', '/api/admin/users'));
  if (!r) return;
  teamUsers = r.users || [];
  teamMe = { role: r.myRole, perms: r.perms || [] };
  $('#team-role').textContent = ROLE_LABEL[r.myRole] || r.myRole || '';
  $('#team-sub').textContent = `${r.total} Spieler · ${r.online} online`;
  renderTeamList();
  if (teamSel) renderTeamDetail();
}

function renderTeamList() {
  const q = $('#tm-search').value.trim().toLowerCase(), f = $('#tm-filter').value;
  const list = teamUsers.filter((u) => (!q || u.name.toLowerCase().includes(q) || u.uuid.includes(q))
    && (f === 'all' || (f === 'online' && u.online) || (f === 'team' && u.role) || (f === 'vip' && u.vip) || (f === 'banned' && (u.banned || u.muted))));
  $('#tm-count').textContent = `${list.length} von ${teamUsers.length}`;
  $('#tm-list').innerHTML = list.map((u) => `
    <div class="tm-row ${teamSel === u.uuid ? 'sel' : ''}" data-uuid="${esc(u.uuid)}">
      <span class="dot ${u.online ? 'on' : ''}"></span>
      <img src="https://mc-heads.net/avatar/${esc(u.uuid)}/28" alt="">
      <span class="nm">${esc(u.name)} ${u.role ? `<span class="tag role-tag r-${esc(u.role)}">${esc(u.roleName || u.role)}</span>` : ''} ${u.vip ? '<span class="tag lock">VIP</span>' : ''} ${u.supporter ? '<span class="tag acc">♥</span>' : ''} ${u.banned ? '<span class="tag danger-tag">gebannt</span>' : ''}${u.muted ? '<span class="tag lock">stumm</span>' : ''}</span>
      <span class="coins">● ${fmtNum(u.coins)}</span>
      <span class="muted small">${u.online ? 'online' : u.lastSeen ? new Date(u.lastSeen).toLocaleDateString('de-DE') : ''}</span>
    </div>`).join('') || '<p class="muted">Keine Spieler gefunden.</p>';
  $$('#tm-list .tm-row').forEach((r) => (r.onclick = () => { teamSel = r.dataset.uuid; renderTeamList(); renderTeamDetail(); }));
}
$('#tm-search').addEventListener('input', renderTeamList);
$('#tm-filter').addEventListener('change', renderTeamList);

function renderTeamDetail() {
  const u = teamUsers.find((x) => x.uuid === teamSel);
  const box = $('#tm-detail');
  if (!u) { box.innerHTML = '<p class="muted">Wähle links einen Spieler aus.</p>'; return; }
  const roles = [['none', 'Keine Rolle'], ['supporter', 'Supporter'], ['mod', 'Moderator'], ['dev', 'Dev'], ['admin', 'Admin']];
  const isOwner = u.role === 'owner';
  box.innerHTML = `
    <h2><img src="https://mc-heads.net/avatar/${esc(u.uuid)}/36" alt="">${esc(u.name)}</h2>
    <p class="muted small">${u.online ? '● online' : 'offline'} · ${fmtNum(u.coins)} Coins · ${u.emotes} Emotes${u.discord ? ' · Discord: ' + esc(u.discord) : ''}</p>
    ${can('coins') || can('coins_small') ? `<div class="tm-sec"><h3>Coins</h3>
      <div class="row"><button class="btn small" data-c="100">+100</button><button class="btn small" data-c="500">+500</button><button class="btn small" data-c="1000">+1.000</button>
      ${can('coins') ? '<button class="btn small" data-c="-100">−100</button>' : ''}</div>
      <div class="row" style="margin-top:6px"><input type="number" id="tm-coins" class="field grow" placeholder="Anzahl">
      <button class="btn small primary" id="tm-coins-give">Geben</button>${can('coins') ? '<button class="btn small" id="tm-coins-set">Setzen</button>' : ''}</div></div>` : ''}
    ${can('roles') && !isOwner ? `<div class="tm-sec"><h3>Rolle</h3><div class="row">
      <select id="tm-role" class="field grow">${roles.filter(([r]) => r !== 'admin' || teamMe.role === 'owner').map(([r, l]) => `<option value="${r}" ${(u.role || 'none') === r ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <button class="btn small primary" id="tm-role-save">Speichern</button></div></div>` : ''}
    ${can('vip') ? `<div class="tm-sec"><h3>VIP ${u.vip ? '· aktiv' + (u.vipLifetime ? ' (lebenslang)' : '') : ''}</h3><div class="row">
      <button class="btn small" data-vip="30d">+30 Tage</button><button class="btn small" data-vip="lifetime">Lebenslang</button>${u.vip ? '<button class="btn small danger" data-vip="remove">Entfernen</button>' : ''}</div></div>` : ''}
    ${can('grant') || teamMe.role === 'mod' ? `<div class="tm-sec"><h3>Unterstützer</h3><div class="row"><button class="btn small" id="tm-supp">${u.supporter ? '♥ Abzeichen entfernen' : '♥ Unterstützer-Abzeichen geben'}</button><span class="muted small">nach geprüfter Spende</span></div></div>` : ''}
    ${can('grant') ? `<div class="tm-sec"><h3>Geschenke</h3><div class="row">
      <button class="btn small" data-grant="emotes">Alle Emotes</button><button class="btn small" data-grant="all">Alle Cosmetics</button></div></div>` : ''}
    ${(can('ban') || can('mute')) && !u.role ? `<div class="tm-sec"><h3>Strafen ${u.banned ? '<span class="tag danger-tag">gebannt</span>' : ''} ${u.muted ? '<span class="tag lock">stumm</span>' : ''}</h3>
      <div class="row"><select id="tm-dur" class="field"><option value="30m">30 Minuten</option><option value="1h">1 Stunde</option><option value="12h">12 Stunden</option><option value="1d" selected>1 Tag</option><option value="7d">7 Tage</option><option value="30d">30 Tage</option>${teamMe.role !== 'mod' ? '<option value="perm">Für immer</option>' : ''}</select>
      <input type="text" id="tm-reason" class="field grow" placeholder="Grund (sieht der Spieler)" maxlength="120"></div>
      <div class="row" style="margin-top:6px">
        ${can('mute') ? (u.muted ? '<button class="btn small" id="tm-unmute">Stummschaltung aufheben</button>' : '<button class="btn small" id="tm-mute">Im Chat stummschalten</button>') : ''}
        ${can('ban') ? (u.banned ? '<button class="btn small" id="tm-unban">Entbannen</button>' : '<button class="btn small danger" id="tm-ban">Bannen</button>') : ''}
      </div>
      ${can('mute') && !u.banned ? `<div class="row" style="margin-top:8px"><span class="muted small">Timeout (Granit + Discord):</span>${[5, 10, 30, 60].map((m) => `<button class="btn small" data-tmo="${m}">${m} Min</button>`).join('')}</div>` : ''}</div>` : ''}
    <div class="tm-sec"><div class="row"><button class="btn small" id="tm-copy">UUID kopieren</button></div></div>`;
  const reload = async (msg) => { toast(msg); await loadTeamUsers(); };
  const punish = (path, verb) => guard(async () => {
    const dur = $('#tm-dur').value, reason = $('#tm-reason').value.trim();
    if (path === '/api/admin/ban' && !(await ask(`${u.name} ${dur === 'perm' ? 'für immer' : 'für ' + $('#tm-dur').selectedOptions[0].textContent} von Granit bannen?`, 'Bannen', 'Bannen?'))) return;
    await api.team('POST', path, { target: u.uuid, duration: dur, reason });
    reload(`${u.name} ${verb}`);
  });
  if ($('#tm-supp')) $('#tm-supp').onclick = () => guard(async () => { await api.team('POST', '/api/admin/supporter', { target: u.uuid, on: !u.supporter }); reload(u.supporter ? 'Abzeichen entfernt' : `${u.name} ist jetzt Unterstützer ♥`); });
  $$('#team-detail [data-tmo], [data-tmo]').forEach((b) => (b.onclick = () => guard(async () => {
    const r = await api.team('POST', '/api/admin/timeout', { target: u.uuid, minutes: Number(b.dataset.tmo), reason: $('#tm-reason') ? $('#tm-reason').value.trim() : '' });
    reload(`${u.name}: ${r.minutes} Min Timeout${r.discord ? ' (auch auf Discord)' : ''}`);
  })));
  if ($('#tm-ban')) $('#tm-ban').onclick = () => punish('/api/admin/ban', 'gebannt');
  if ($('#tm-mute')) $('#tm-mute').onclick = () => punish('/api/admin/mute', 'stummgeschaltet');
  if ($('#tm-unban')) $('#tm-unban').onclick = () => guard(async () => { await api.team('POST', '/api/admin/unban', { target: u.uuid }); reload(`${u.name} entbannt`); });
  if ($('#tm-unmute')) $('#tm-unmute').onclick = () => guard(async () => { await api.team('POST', '/api/admin/unmute', { target: u.uuid }); reload(`Stummschaltung von ${u.name} aufgehoben`); });
  $$('#tm-detail [data-c]').forEach((b) => (b.onclick = () => guard(async () => {
    await api.team('POST', '/api/admin/coins', { target: u.uuid, amount: Number(b.dataset.c), mode: 'add' });
    reload(`${b.dataset.c} Coins für ${u.name}`);
  })));
  const give = $('#tm-coins-give'), set = $('#tm-coins-set');
  if (give) give.onclick = () => guard(async () => { const n = Number($('#tm-coins').value); if (!n) return; await api.team('POST', '/api/admin/coins', { target: u.uuid, amount: n, mode: 'add' }); reload(`${n} Coins für ${u.name}`); });
  if (set) set.onclick = () => guard(async () => { const n = Number($('#tm-coins').value); if (isNaN(n) || $('#tm-coins').value === '') return; if (!await ask(`Coins von ${u.name} auf ${fmtNum(n)} setzen?`, 'Setzen')) return; await api.team('POST', '/api/admin/coins', { target: u.uuid, amount: n, mode: 'set' }); reload('Coins gesetzt'); });
  const rs = $('#tm-role-save');
  if (rs) rs.onclick = () => guard(async () => {
    const role = $('#tm-role').value;
    if (role === 'admin' && !await ask(`${u.name} zum Admin machen? Admins dürfen alles außer den Inhaber ändern.`, 'Ja, Admin')) return;
    await api.team('POST', '/api/admin/role', { target: u.uuid, role }); reload('Rolle gespeichert');
  });
  $$('#tm-detail [data-vip]').forEach((b) => (b.onclick = () => guard(async () => {
    if (b.dataset.vip === 'remove' && !await ask(`VIP von ${u.name} entfernen?`, 'Entfernen')) return;
    await api.team('POST', '/api/admin/vip', { target: u.uuid, mode: b.dataset.vip }); reload('VIP geändert');
  })));
  $$('#tm-detail [data-grant]').forEach((b) => (b.onclick = () => guard(async () => {
    const all = b.dataset.grant === 'all';
    if (!await ask(`${u.name} ${all ? 'alle Cosmetics und Emotes' : 'alle Emotes'} schenken?`, 'Schenken')) return;
    await api.team('POST', '/api/admin/grant', all ? { target: u.uuid, category: 'all' } : { target: u.uuid, category: 'emotes', id: '*' });
    reload('Geschenkt!');
  })));
  $('#tm-copy').onclick = () => { navigator.clipboard.writeText(u.uuid); toast('UUID kopiert'); };
}

async function renderNewsAdmin() {
  const list = await guard(() => api.news.list()) || [];
  $('#nw-list').innerHTML = list.map((n, i) => `
    <div class="item">
      <div class="info"><b>${esc(n.title)}</b> <span class="by">${esc(n.date || '')}</span><p>${esc(n.text)}</p></div>
      <button class="btn danger small" data-del="${esc(n.id || i)}">Löschen</button>
    </div>`).join('') || '<p class="muted">Keine News.</p>';
  $$('#nw-list [data-del]').forEach((b) => (b.onclick = () => guard(async () => {
    if (!await ask('Diese News wirklich löschen?', 'Löschen')) return;
    await api.team('DELETE', '/api/news/' + encodeURIComponent(b.dataset.del));
    toast('News gelöscht');
    renderNewsAdmin();
    loadOverview();
  })));
}
$('#nw-post').onclick = () => guard(async () => {
  const title = $('#nw-title').value.trim();
  if (!title) { toast('Bitte einen Titel eingeben', true); return; }
  const item = { title, text: $('#nw-text').value.trim() };
  const img = $('#nw-image').value.trim();
  if (img) item.image = img;
  await api.team('POST', '/api/news', item);
  $('#nw-title').value = ''; $('#nw-text').value = ''; $('#nw-image').value = '';
  toast('News veröffentlicht');
  renderNewsAdmin();
  loadOverview();
});
$('#tm-bc-send').onclick = () => guard(async () => {
  const text = $('#tm-bc-text').value.trim();
  if (!text) { toast('Bitte einen Text eingeben', true); return; }
  if (!await ask(`Diese Durchsage an alle senden?\n\n„${text}“`, 'Senden')) return;
  await api.team('POST', '/api/admin/broadcast', { text });
  $('#tm-bc-text').value = '';
  toast('Durchsage gesendet');
});

// ---- Exklusive Mods (Team) ----
function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
async function loadTeamMods() {
  const r = await guard(() => api.team('GET', '/api/admin/exclusive-mods'));
  if (!r) return;
  teamMods = r.mods || [];
  $('#xm-list').innerHTML = teamMods.map((m) => `
    <div class="item">
      <img src="icon.png" alt="">
      <div class="info"><b>${esc(m.name)}</b> <span class="by">${esc(m.mcVersion || '?')}${m.version ? ' · v' + esc(m.version) : ''}${m.vipOnly ? ' · nur VIP' : ''}</span>
        <p>${m.ready ? esc(m.fileName) + ' · ' + kb(m.size) + (m.updatedAt ? ' · ' + new Date(m.updatedAt).toLocaleDateString('de-DE') : '') : '<span style="color:var(--danger)">Noch keine Datei hochgeladen</span>'}</p></div>
      <button class="btn small" data-up="${esc(m.id)}">${m.ready ? 'Neue Datei' : 'Datei hochladen'}</button>
      <button class="btn small" data-edit="${esc(m.id)}">Bearbeiten</button>
      <button class="btn small danger" data-del="${esc(m.id)}">Löschen</button>
    </div>`).join('') || '<p class="muted">Noch keine exklusiven Mods.</p>';
  $$('#xm-list [data-up]').forEach((b) => (b.onclick = () => uploadMod(b.dataset.up)));
  $$('#xm-list [data-edit]').forEach((b) => (b.onclick = () => editMod(teamMods.find((m) => m.id === b.dataset.edit))));
  $$('#xm-list [data-del]').forEach((b) => (b.onclick = () => guard(async () => {
    const m = teamMods.find((x) => x.id === b.dataset.del);
    if (!await ask(`„${m.name}“ löschen? Spieler können sie dann nicht mehr herunterladen.`, 'Löschen')) return;
    await api.team('DELETE', '/api/admin/exclusive-mods/' + m.id);
    toast('Gelöscht'); loadTeamMods();
  })));
}
function editMod(m) {
  xmEditing = m ? m.id : null;
  $('#xm-form-title').textContent = m ? 'Mod bearbeiten' : 'Exklusive Mod anlegen';
  $('#xm-name').value = m ? m.name : ''; $('#xm-desc').value = m ? m.description : '';
  $('#xm-mc').value = m ? m.mcVersion : ''; $('#xm-ver').value = m ? m.version : '';
  $('#xm-author').value = m ? m.author : ''; $('#xm-vip').checked = !!(m && m.vipOnly);
  $('#xm-save').textContent = m ? 'Speichern' : 'Speichern & .jar hochladen';
}
async function uploadMod(id) {
  return guard(async () => {
    toast('Wähle die .jar-Datei aus …');
    const m = await api.teamUploadMod(id);
    if (m) { toast(`Hochgeladen: ${m.fileName} (${kb(m.size)})`); loadTeamMods(); }
  });
}
$('#xm-reset').onclick = () => editMod(null);
$('#xm-save').onclick = () => guard(async () => {
  const name = $('#xm-name').value.trim();
  if (!name) { toast('Bitte einen Namen eingeben', true); return; }
  const isNew = !xmEditing;
  const r = await api.team('POST', '/api/admin/exclusive-mods', {
    id: xmEditing || undefined, name, description: $('#xm-desc').value.trim(), mcVersion: $('#xm-mc').value.trim(),
    version: $('#xm-ver').value.trim(), author: $('#xm-author').value.trim(), vipOnly: $('#xm-vip').checked,
  });
  toast('Gespeichert');
  editMod(null);
  await loadTeamMods();
  if (isNew && r && r.mod) uploadMod(r.mod.id);
});

// ---------------- Updates ----------------
let updateState = null;
function mb(n) { return (n / 1048576).toFixed(1).replace('.', ',') + ' MB'; }
function showUpdate(u) {
  updateState = u;
  const pill = $('#update-pill');
  if (u.state === 'none') { toast(`Du hast die neueste Version (${state.version || ''})`); return; }
  if (u.state === 'error') { toast('Update fehlgeschlagen: ' + u.message, true, 9000); pill.classList.add('hidden'); return; }
  pill.classList.remove('hidden');
  $('#up-title').textContent = `Granit Launcher ${u.version}`;
  if (u.notes !== undefined) $('#up-notes').textContent = u.notes || 'Eine neue Version ist da.';
  const go = $('#up-go');
  if (u.state === 'available') {
    $('#update-text').textContent = `Update ${u.version}`;
    $('#up-status').textContent = u.size ? 'Größe: ' + mb(u.size) : '';
    $('#up-bar').style.width = '0%';
    go.textContent = 'Herunterladen'; go.disabled = false;
  } else if (u.state === 'downloading') {
    const pct = u.total ? Math.round((u.done / u.total) * 100) : 0;
    $('#update-text').textContent = `Update ${pct} %`;
    $('#up-bar').style.width = pct + '%';
    $('#up-status').textContent = `${mb(u.done)} von ${mb(u.total || 0)}`;
    go.textContent = 'Lädt …'; go.disabled = true;
  } else if (u.state === 'ready') {
    $('#update-text').textContent = 'Neu starten & aktualisieren';
    $('#up-bar').style.width = '100%';
    $('#up-status').textContent = 'Fertig heruntergeladen.';
    go.textContent = 'Jetzt neu starten'; go.disabled = false;
  }
}
api.on('update', showUpdate);
$('#update-pill').onclick = () => $('#update-modal').classList.remove('hidden');
$('#up-later').onclick = () => $('#update-modal').classList.add('hidden');
$('#up-go').onclick = () => guard(async () => {
  if (!updateState) return;
  if (updateState.state === 'ready') { await api.update.install(); return; }
  await api.update.download();
});
$('#update-check').onclick = () => guard(async () => {
  const r = await api.update.check();
  if (r && r.dev) toast('Update-Prüfung läuft nur in der fertigen Exe');
});

// Skin per Drag & Drop
const drop = $('.drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('over')));

function renderAll() {
  renderHome();
  renderProfiles();
  if ($('#page-mods').classList.contains('active')) renderMods();
}

(async function init() {
  const data = await api.init();
  state = { ...state, ...data };
  if (window.NovaraLandscape) landscape = NovaraLandscape.create($('#landscape'));
  applyTheme();
  fillSettings();
  renderAccount();
  refreshAccounts();
  renderAll();
  $('#about').textContent = `Granit Launcher ${data.version} • Granit Client für Minecraft ${(data.novaraVersions || [data.novaraVersion]).join(' & ')}`;
  $('#top-version').textContent = 'v' + data.version;
  checkAdmin();
  loadGranit(false);
  $('#set-skinName').value = state.settings.skinName || '';
  initSkinViewers();
  moveNavInd();
  loadSkin();
  renderServers();
  pingServers();
  setInterval(pingServers, 60_000);
  loadOverview();
  setInterval(loadOverview, 60_000);
})();

// ---------------- Team: Creator-Codes ----------------
let crEditing = null;
function resetCreatorForm() {
  crEditing = null;
  $('#cr-form-title').textContent = 'Creator anlegen';
  $('#cr-player').value = ''; $('#cr-code').value = ''; $('#cr-discount').value = 10; $('#cr-share').value = 10; $('#cr-active').checked = true;
  $('#cr-player').disabled = false;
}
async function loadCreators() {
  const r = await guard(() => api.team('GET', '/api/admin/creators'));
  if (!r) return;
  const list = r.creators || [];
  $('#cr-list').innerHTML = list.length ? list.map((c) => `
    <div class="cr-row ${c.active === false ? 'off' : ''}">
      <div class="cr-main"><b>${esc(c.code)}</b><span>${esc(c.name)}${c.active === false ? ' · pausiert' : ''}</span></div>
      <div class="cr-num"><b>${c.discount} %</b><small>Rabatt</small></div>
      <div class="cr-num"><b>${c.share} %</b><small>Anteil</small></div>
      <div class="cr-num"><b>${fmtNum(c.uses || 0)}</b><small>Käufe</small></div>
      <div class="cr-num"><b>${fmtNum(c.supporters || 0)}</b><small>Unterstützer</small></div>
      <div class="cr-num"><b>${fmtNum(c.earned || 0)}</b><small>Coins verdient</small></div>
      <button class="btn" data-cr-edit="${esc(c.code)}">Bearbeiten</button>
      <button class="btn" data-cr-del="${esc(c.code)}" title="Löschen"><svg><use href="#i-trash"/></svg></button>
    </div>`).join('') : '<p class="muted">Noch keine Creator. Leg oben den ersten an.</p>';
  $$('[data-cr-edit]').forEach((b) => { b.onclick = () => {
    const c = list.find((x) => x.code === b.dataset.crEdit);
    crEditing = c.code;
    $('#cr-form-title').textContent = `Creator ${c.name} bearbeiten`;
    $('#cr-player').value = c.name; $('#cr-player').disabled = true;
    $('#cr-code').value = c.code; $('#cr-discount').value = c.discount; $('#cr-share').value = c.share; $('#cr-active').checked = c.active !== false;
    $('#cr-code').focus();
  }; });
  $$('[data-cr-del]').forEach((b) => { b.onclick = () => guard(async () => {
    if (!(await ask(`Creator-Code ${b.dataset.crDel} löschen? Spieler, die ihn eingetragen haben, verlieren den Rabatt.`, 'Löschen', 'Löschen?'))) return;
    await api.team('DELETE', '/api/admin/creators/' + b.dataset.crDel);
    toast('Gelöscht.'); loadCreators();
  }); });
}
$('#cr-reset').onclick = resetCreatorForm;
$('#cr-save').onclick = () => guard(async () => {
  const body = { code: $('#cr-code').value.trim().toUpperCase(), discount: Number($('#cr-discount').value), share: Number($('#cr-share').value), active: $('#cr-active').checked };
  if (crEditing) body.oldCode = crEditing; else body.player = $('#cr-player').value.trim();
  await api.team('POST', '/api/admin/creators', body);
  toast(crEditing ? 'Gespeichert.' : `Creator-Code ${body.code} angelegt.`);
  resetCreatorForm(); loadCreators();
});


// ---------------- Eigene Capes (Upload) ----------------
let myCapes = null;
const CAPE_STATUS = { pending: 'Wird geprüft', approved: 'Freigegeben', rejected: 'Abgelehnt' };
async function loadMyCapes() {
  try { myCapes = (await api.granit('GET', '/api/me/capes')).uploads || []; } catch { myCapes = []; }
  renderMyCapes();
}
function renderMyCapes() {
  const list = myCapes || [];
  $('#oc-list').innerHTML = list.length ? list.map((x) => `
    <div class="oc-row ${x.status}">
      ${x.image ? `<canvas class="cape" width="10" height="16" data-cape="${x.image}"></canvas>` : '<div class="cape"></div>'}
      <div class="oc-main"><b>${esc(x.title)}</b><span class="oc-st">${CAPE_STATUS[x.status] || x.status}${x.status === 'rejected' && x.reason ? ': ' + esc(x.reason) : ''}</span></div>
      <button class="btn ghost" data-oc-del="${esc(x.id)}" title="Löschen"><svg><use href="#i-trash"/></svg></button>
    </div>`).join('') : '<p class="muted small">Noch keine eigenen Capes.</p>';
  $$('#oc-list canvas[data-cape]').forEach(drawCapePreview);
  $$('[data-oc-del]').forEach((b) => { b.onclick = () => guard(async () => {
    if (!(await ask('Dieses Cape löschen?', 'Löschen', 'Cape löschen?'))) return;
    await api.granit('DELETE', '/api/me/capes/' + b.dataset.ocDel);
    toast('Gelöscht.'); myCapes = null; ownCosmetics = null; renderCosmetics();
  }); });
}
function readPng(file) {
  return new Promise((resolve, reject) => {
    if (!file || file.type !== 'image/png') return reject(new Error('Bitte eine PNG-Datei wählen'));
    if (file.size > 1024 * 1024) return reject(new Error('Die Datei ist zu groß (max. 1 MB)'));
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const ok = [64, 128, 256, 512, 1024].includes(img.width) && img.height === img.width / 2;
        if (!ok) return reject(new Error(`Falsche Größe ${img.width}×${img.height} – erlaubt: 64×32, 128×64, 256×128, 512×256, 1024×512`));
        resolve(fr.result);
      };
      img.onerror = () => reject(new Error('Das Bild lässt sich nicht öffnen'));
      img.src = fr.result;
    };
    fr.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
    fr.readAsDataURL(file);
  });
}
$('#oc-upload').onclick = () => {
  if ($('#oc-title').value.trim().length < 2) { toast('Gib dem Cape zuerst einen Namen', true); $('#oc-title').focus(); return; }
  $('#oc-file').value = ''; $('#oc-file').click();
};
$('#oc-file').onchange = () => guard(async () => {
  const png = await readPng($('#oc-file').files[0]);
  const r = await api.granit('POST', '/api/me/capes', { title: $('#oc-title').value.trim(), png });
  $('#oc-title').value = '';
  toast(r.message || 'Hochgeladen – das Team prüft es.');
  await loadMyCapes();
});

// ---------------- Team: Capes pruefen ----------------
async function loadTeamCapes() {
  const r = await guard(() => api.team('GET', '/api/admin/capes'));
  if (!r) return;
  const pending = r.pending || [];
  $('#tc-badge').textContent = pending.length; $('#tc-badge').classList.toggle('hidden', !pending.length);
  $('#tc-pending').innerHTML = pending.length ? pending.map((x) => `
    <div class="tc-item">
      <div class="tc-imgs"><canvas class="cape big" width="10" height="16" data-cape="${x.image}"></canvas><img class="tc-full" src="${x.image}" alt=""></div>
      <b>${esc(x.title)}</b><span class="muted small">von ${esc(x.name)} · ${x.w}×${x.h} · ${new Date(x.at).toLocaleString('de-DE')}</span>
      <input class="field" data-tc-reason="${esc(x.id)}" maxlength="120" placeholder="Grund bei Ablehnung (optional)">
      <div class="row"><button class="btn" data-tc-no="${esc(x.id)}">Ablehnen</button><button class="btn primary" data-tc-ok="${esc(x.id)}">Freigeben</button></div>
    </div>`).join('') : '<p class="muted">Nichts zu prüfen.</p>';
  $$('#tc-pending canvas[data-cape]').forEach(drawCapePreview);
  $('#tc-recent').innerHTML = (r.recent || []).map((x) => `<div class="tc-rec ${x.status}"><b>${esc(x.title)}</b><span class="muted small">${esc(x.name)} · ${CAPE_STATUS[x.status]}${x.by ? ' von ' + esc(x.by) : ''}${x.reason ? ' – ' + esc(x.reason) : ''}</span></div>`).join('') || '<p class="muted small">Noch nichts.</p>';
  const decide = (id, action) => guard(async () => {
    const reason = ($(`[data-tc-reason="${id}"]`) || {}).value || '';
    await api.team('POST', '/api/admin/capes/' + id, { action, reason });
    toast(action === 'approve' ? 'Freigegeben.' : 'Abgelehnt.'); loadTeamCapes();
  });
  $$('[data-tc-ok]').forEach((b) => { b.onclick = () => decide(b.dataset.tcOk, 'approve'); });
  $$('[data-tc-no]').forEach((b) => { b.onclick = () => decide(b.dataset.tcNo, 'reject'); });
}


// ---------------- Bestenliste ----------------
let lbTab = 'coins', lbData = null;
const LB_UNIT = {
  coins: (x) => `${fmtNum(x.coins)} Coins`,
  playtime: (x) => { const h = Math.floor(x.playMs / 3600000), m = Math.floor((x.playMs % 3600000) / 60000); return h ? `${fmtNum(h)} Std ${m} Min` : `${m} Min`; },
  streak: (x) => `${x.streak} ${x.streak === 1 ? 'Tag' : 'Tage'} am Stück`,
};
$$('#lb-tabs .tab').forEach((t) => t.addEventListener('click', () => {
  lbTab = t.dataset.lb;
  $$('#lb-tabs .tab').forEach((x) => x.classList.toggle('active', x === t));
  renderLeaders();
}));
async function loadLeaders() {
  try { lbData = await api.granit('GET', '/api/leaderboard'); }
  catch (e) { lbData = null; $('#lb-list').innerHTML = `<p class="muted">${esc(e.message || 'Bestenliste gerade nicht erreichbar')}</p>`; $('#lb-podium').innerHTML = ''; return; }
  renderLeaders();
}
function renderLeaders() {
  if (!lbData) return;
  const b = lbData[lbTab] || { top: [] };
  const val = LB_UNIT[lbTab];
  const myId = state.account && state.account.uuid ? state.account.uuid.replace(/-/g, '') : '';
  const isMe = (x) => myId && x.uuid.replace(/-/g, '') === myId;
  const tag = (x) => `${x.role ? '<span class="lb-role">Team</span>' : ''}${x.vip ? '<span class="lb-vip">VIP</span>' : ''}`;
  $('#lb-sub').textContent = b.total ? `${b.total} Spieler in dieser Wertung` : 'Noch niemand in dieser Wertung.';
  const podium = b.top.slice(0, 3);
  const order = [podium[1], podium[0], podium[2]].filter(Boolean);
  $('#lb-podium').innerHTML = order.map((x) => `
    <div class="lb-pod p${x.rank} ${isMe(x) ? 'me' : ''}">
      <img src="https://mc-heads.net/avatar/${esc(x.uuid)}/56" alt="">
      <b>${esc(x.name)}</b>${tag(x)}<span>${val(x)}</span><div class="lb-step">${x.rank}</div>
    </div>`).join('');
  $('#lb-list').innerHTML = b.top.slice(3).map((x) => `
    <div class="lb-row ${isMe(x) ? 'me' : ''}"><span class="lb-rank">${x.rank}</span><img src="https://mc-heads.net/avatar/${esc(x.uuid)}/24" alt=""><b>${esc(x.name)}</b>${tag(x)}<span class="lb-val">${val(x)}</span></div>`).join('');
  const me = b.me;
  $('#lb-me').classList.toggle('hidden', !me || me.rank <= 25);
  if (me && me.rank > 25) $('#lb-me').innerHTML = `<div class="lb-row me"><span class="lb-rank">${me.rank}</span><img src="https://mc-heads.net/avatar/${esc(me.uuid)}/24" alt=""><b>${esc(me.name)} (du)</b><span class="lb-val">${val(me)}</span></div>`;
  stagger('#lb-list .lb-row');
}


// Weihnachtszeit: Logo oben links mit Mütze
(() => {
  const d = new Date();
  if (!(d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6))) return;
  document.documentElement.classList.add('xmas');
  // Alle Granit-Logos in der App bekommen die Weihnachts-Variante
  const swap = (root) => root.querySelectorAll && root.querySelectorAll('img').forEach((im) => {
    if (im.getAttribute('src') === 'icon.png') im.setAttribute('src', 'icon-xmas.png');
  });
  swap(document);
  new MutationObserver((ms) => ms.forEach((mu) => {
    if (mu.type === 'attributes') { if (mu.target.getAttribute('src') === 'icon.png') mu.target.setAttribute('src', 'icon-xmas.png'); }
    else mu.addedNodes.forEach((nd) => { if (nd.nodeType === 1) { if (nd.tagName === 'IMG') swap(nd.parentNode || nd); else swap(nd); } });
  })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
})();


// ---------------- Adventskalender ----------------
function renderAdvent() {
  const box = $('#g-advent');
  if (!box) return;
  const a = granitData && granitData.advent;
  box.classList.toggle('hidden', !a || !a.active);
  if (!a || !a.active) return;
  // feste, "zufaellige" Reihenfolge der Tuerchen wie bei einem echten Kalender
  const order = [7, 19, 3, 14, 22, 1, 10, 17, 5, 24, 12, 8, 20, 2, 15, 9, 23, 4, 13, 18, 6, 11, 21, 16];
  box.innerHTML = `<h2>🎄 Adventskalender</h2><p class="muted small">${a.openable ? `${a.openable} ${a.openable === 1 ? 'Türchen wartet' : 'Türchen warten'} auf dich` : 'Heute schon geöffnet – morgen geht das nächste auf.'}</p>
    <div class="advent">${order.map((n) => { const dr = a.doors[n - 1]; return `<button class="adoor ${dr.opened ? 'opened' : ''} ${dr.open ? 'ready' : ''} ${dr.locked ? 'locked' : ''} ${n === 24 ? 'big' : ''}" data-door="${n}" title="${dr.opened ? esc(dr.text || '') : dr.locked ? `Geht am ${n}. Dezember auf` : 'Öffnen!'}">${dr.opened ? '<span class="aopen">✓</span>' : ''}<b>${n}</b>${dr.special && !dr.opened ? `<small>${esc(dr.special)}</small>` : ''}</button>`; }).join('')}</div>`;
  $$('#g-advent [data-door]').forEach((b) => { b.onclick = () => {
    const dr = a.doors[Number(b.dataset.door) - 1];
    if (dr.opened) { toast(`Türchen ${dr.day}: ${dr.text}`); return; }
    if (dr.locked) { toast(`Türchen ${dr.day} geht erst am ${dr.day}. Dezember auf`, true); return; }
    guard(async () => {
      b.classList.add('opening');
      const r = await api.granit('POST', '/api/advent/open', { day: dr.day });
      granitData.advent = r.advent;
      showDailyReward({ day: r.day, amount: (r.items.find((x) => x.type === 'coins') || { amount: 0 }).amount, items: r.items, title: `Türchen ${r.day}` });
      ownCosmetics = null;
      await loadGranit(true);
    });
  }; });
}


// ---------------- Eigener Server (Paper) ----------------
let srvList = [], srvSel = null, srvTab = 'console', srvRel = '.';
const MC_COLORS = { 0: '#000', 1: '#00a', 2: '#0a0', 3: '#0aa', 4: '#a00', 5: '#a0a', 6: '#fa0', 7: '#aaa', 8: '#555', 9: '#55f', a: '#5f5', b: '#5ff', c: '#f55', d: '#f5f', e: '#ff5', f: '#fff' };
function motdHtml(t) {
  let out = '', col = '#aaa';
  const parts = String(t || '').split(/[§&]([0-9a-fk-or])/i);
  for (let i = 0; i < parts.length; i++) {
    if (i % 2) { const c = parts[i].toLowerCase(); if (MC_COLORS[c]) col = MC_COLORS[c]; else if (c === 'r') col = '#aaa'; continue; }
    if (parts[i]) out += `<span style="color:${col}">${esc(parts[i])}</span>`;
  }
  return out || '<span style="color:#aaa">A Minecraft Server</span>';
}
const DEFAULT_ICON = 'icon.png';
const fmtSize = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b > 1024 ? Math.round(b / 1024) + ' KB' : b + ' B';

async function loadServers() {
  srvList = (await guard(() => api.hosting.list())) || [];
  if (srvSel && !srvList.some((s) => s.id === srvSel)) srvSel = null;
  if (!srvSel && srvList.length) srvSel = srvList[0].id;
  renderSrvList();
  renderSrvDetail();
}
function srvBadge() {
  const n = srvList.filter((s) => s.status && s.status.running).length;
  $('#srv-badge').textContent = n ? '●' : ''; $('#srv-badge').classList.toggle('hidden', !n);
}
function renderSrvList() {
  $('#srv-list').innerHTML = srvList.map((s) => {
    const st = s.status || {};
    const dot = st.running ? (st.ready ? 'on' : 'busy') : 'off';
    return `<button class="srv-item ${s.id === srvSel ? 'active' : ''}" data-srv="${esc(s.id)}"><img src="${s.icon || DEFAULT_ICON}" alt=""><div><b>${esc(s.name)}</b><span>${esc(s.version || '?')} · ${st.running ? (st.ready ? `läuft · ${st.players} online` : 'startet …') : 'aus'}</span></div><i class="dot ${dot}"></i></button>`;
  }).join('') || '<p class="muted small">Noch kein Server.</p>';
  $$('[data-srv]').forEach((b) => { b.onclick = () => { srvSel = b.dataset.srv; srvRel = '.'; renderSrvList(); renderSrvDetail(); }; });
  $('#srv-empty').classList.toggle('hidden', !!srvList.length || !$('#srv-create').classList.contains('hidden'));
  srvBadge();
}
const curSrv = () => srvList.find((s) => s.id === srvSel);
async function renderSrvDetail() {
  const s = curSrv();
  $('#srv-detail').classList.toggle('hidden', !s || !$('#srv-create').classList.contains('hidden'));
  if (!s) return;
  const st = s.status || {};
  $('#sd-icon').src = s.icon || DEFAULT_ICON;
  $('#sd-name').textContent = s.name;
  $('#sd-sub').textContent = `${SRV_NAME[s.type] || 'Paper'} ${s.version || '?'} · ${st.running ? (st.ready ? `läuft · ${st.players} Spieler · Granit: ${st.granit === 'an' ? 'verbunden' : st.granit}` : 'startet …') : 'gestoppt'}${s.exists === false ? ' · Ordner fehlt!' : ''}`;
  $('#sd-start').textContent = st.running ? 'Stoppen' : 'Starten';
  $('#sd-start').classList.toggle('danger', !!st.running);
  $('#sd-granit').checked = s.granit !== false;
  $$('#sd-tabs .tab').forEach((t) => t.classList.toggle('active', t.dataset.st === srvTab));
  $$('.st-pane').forEach((p) => p.classList.toggle('hidden', p.id !== 'st-' + srvTab));
  if (srvTab === 'console') { const l = (await api.hosting.logs(s.id)) || []; $('#sd-log').textContent = l.join('\n') || (st.running ? '' : 'Server ist aus. Klick auf „Starten“.'); $('#sd-log').scrollTop = 1e9; }
  if (srvTab === 'plugins') loadPlugins();
  if (srvTab === 'files') loadFiles();
  if (srvTab === 'look' || srvTab === 'settings') loadSrvSettings();
}
$$('#sd-tabs .tab').forEach((t) => { t.onclick = () => { srvTab = t.dataset.st; renderSrvDetail(); }; });

api.on('server:log', ({ id, line }) => {
  if (id !== srvSel || srvTab !== 'console') return;
  const el = $('#sd-log');
  const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 30;
  el.textContent += (el.textContent ? '\n' : '') + line;
  if (el.textContent.length > 200000) el.textContent = el.textContent.slice(-150000);
  if (atEnd) el.scrollTop = 1e9;
});
api.on('server:state', ({ id, status }) => {
  const s = srvList.find((x) => x.id === id);
  if (!s) return;
  s.status = status;
  renderSrvList();
  if (id === srvSel) {
    const st = status;
    $('#sd-sub').textContent = `${SRV_NAME[s.type] || 'Paper'} ${s.version || '?'} · ${st.running ? (st.ready ? `läuft · ${st.players} Spieler · Granit: ${st.granit === 'an' ? 'verbunden' : st.granit}` : 'startet …') : 'gestoppt'}`;
    $('#sd-start').textContent = st.running ? 'Stoppen' : 'Starten';
    $('#sd-start').classList.toggle('danger', !!st.running);
  }
});
api.on('server:progress', ({ text }) => { $('#sc-progress').textContent = text; if (srvSel && srvTab === 'console') { const el = $('#sd-log'); if (!el.textContent.endsWith(text)) el.textContent += (el.textContent ? '\n' : '') + '[Granit] ' + text; } });

$('#sd-start').onclick = () => guard(async () => {
  const s = curSrv(); if (!s) return;
  if (s.status && s.status.running) { await api.hosting.stop(s.id); toast('Server wird gespeichert und gestoppt …'); return; }
  srvTab = 'console'; await renderSrvDetail();
  $('#sd-log').textContent = '';
  s.status = await api.hosting.start(s.id);
  renderSrvList();
});
$('#sd-granit').onchange = () => guard(async () => { const s = curSrv(); if (!s) return; await api.hosting.setGranit(s.id, $('#sd-granit').checked); s.granit = $('#sd-granit').checked; toast(s.granit ? 'Freunde können über Granit beitreten.' : 'Granit-Beitritt aus.'); });
const sendCmd = () => guard(async () => { const s = curSrv(); const c = $('#sd-cmd').value.trim(); if (!s || !c) return; await api.hosting.command(s.id, c); $('#sd-cmd').value = ''; });
$('#sd-send').onclick = sendCmd;
$('#sd-cmd').onkeydown = (e) => { if (e.key === 'Enter') sendCmd(); };

// Neu / Import
// Server-Software (Paper, Purpur, Folia, Spigot, Bukkit, Velocity, Fabric, Vanilla)
let srvTypes = null;
const verCache = {};
async function srvTypeList() { if (!srvTypes) srvTypes = await api.hosting.types(); return srvTypes; }
async function fillVersions(sel, type, keep) {
  sel.innerHTML = '<option>Lade …</option>'; sel.disabled = true;
  try {
    const vs = verCache[type] || (verCache[type] = await api.hosting.paperVersions(type));
    sel.innerHTML = vs.map((v) => `<option ${v === keep ? 'selected' : ''}>${esc(v)}</option>`).join('');
  } finally { sel.disabled = false; }
}
async function fillTypes(sel, cur) {
  const T = await srvTypeList();
  sel.innerHTML = Object.entries(T).map(([id, t]) => `<option value="${id}" ${id === cur ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
}
$('#sc-type').onchange = () => guard(async () => { const T = await srvTypeList(); $('#sc-type-desc').textContent = T[$('#sc-type').value].desc; await fillVersions($('#sc-version'), $('#sc-type').value); });
$('#srv-new').onclick = () => guard(async () => {
  $('#srv-create').classList.remove('hidden'); $('#srv-detail').classList.add('hidden'); $('#srv-empty').classList.add('hidden');
  if (!$('#sc-type').options.length) { await fillTypes($('#sc-type'), 'paper'); $('#sc-type').onchange(); }
});
$('#sc-cancel').onclick = () => { $('#srv-create').classList.add('hidden'); renderSrvList(); renderSrvDetail(); };
$('#sc-eula-link').onclick = (e) => { e.preventDefault(); api.openUrl('https://aka.ms/MinecraftEULA'); };
$('#sc-go').onclick = () => guard(async () => {
  if (!$('#sc-eula').checked) { toast('Bitte die Minecraft-EULA bestätigen', true); return; }
  $('#sc-go').disabled = true;
  try {
    const s = await api.hosting.create({ name: $('#sc-name').value.trim() || 'Mein Server', type: $('#sc-type').value, version: $('#sc-version').value, ram: Number($('#sc-ram').value), eula: true });
    $('#srv-create').classList.add('hidden'); srvSel = s.id; srvTab = 'console';
    toast('Server erstellt! Klick auf „Starten“.');
    await loadServers();
  } finally { $('#sc-go').disabled = false; $('#sc-progress').textContent = ''; }
});
$('#srv-import').onclick = () => guard(async () => {
  const s = await api.hosting.importFolder();
  if (!s) return;
  srvSel = s.id; toast(`„${s.name}“ hinzugefügt.`); await loadServers();
});

// Plugins
async function loadPlugins() {
  const s = curSrv(); if (!s) return;
  const list = (await guard(() => api.hosting.plugins(s.id))) || [];
  $('#sp-installed').innerHTML = list.map((p) => `<div class="pl-row ${p.enabled ? '' : 'off'}"><div class="pl-main"><b>${esc(p.name)}</b><span>${p.version ? esc(p.version) + ' · ' : ''}${fmtSize(p.size)}${p.enabled ? '' : ' · deaktiviert'}</span></div>
    <label class="switch" title="An/Aus"><input type="checkbox" data-pt="${esc(p.file)}" ${p.enabled ? 'checked' : ''}><span></span></label>
    <button class="btn ghost" data-pr="${esc(p.file)}" title="Löschen"><svg><use href="#i-trash"/></svg></button></div>`).join('') || '<p class="muted small">Noch keine Plugins.</p>';
  $$('[data-pt]').forEach((c) => { c.onchange = () => guard(async () => { await api.hosting.pluginToggle(s.id, c.dataset.pt, c.checked); toast('Gilt nach dem nächsten Neustart.'); loadPlugins(); }); });
  $$('[data-pr]').forEach((b) => { b.onclick = () => guard(async () => { if (!(await ask(`„${b.dataset.pr}“ löschen?`, 'Löschen', 'Plugin löschen?'))) return; await api.hosting.pluginRemove(s.id, b.dataset.pr); loadPlugins(); }); });
  if (!$('#sp-results').innerHTML) searchPlugins();
}
async function searchPlugins() {
  const s = curSrv(); if (!s) return;
  $('#sp-results').innerHTML = '<p class="muted small">Suche …</p>';
  const r = await guard(() => api.hosting.pluginSearch(s.id, $('#sp-q').value.trim()));
  if (!r) { $('#sp-results').innerHTML = ''; return; }
  $('#sp-results').innerHTML = r.hits.map((h) => `<div class="pl-row"><img src="${esc(h.icon || '')}" alt="" onerror="this.style.visibility='hidden'"><div class="pl-main"><b>${esc(h.title)}</b><span>${esc(h.description || '')}</span><span class="muted small">von ${esc(h.author)} · ${Number(h.downloads).toLocaleString('de-DE')} Downloads</span></div>
    <button class="btn ${h.installed ? 'ghost' : 'primary'}" data-pi="${esc(h.id)}" ${h.installed ? 'disabled' : ''}>${h.installed ? 'Installiert' : 'Installieren'}</button></div>`).join('') || '<p class="muted small">Nichts gefunden – vielleicht gibt es das Plugin noch nicht für diese Version.</p>';
  $$('[data-pi]').forEach((b) => { b.onclick = () => guard(async () => { b.disabled = true; b.textContent = 'Lädt …'; const f = await api.hosting.pluginInstall(s.id, b.dataset.pi); b.textContent = 'Installiert'; toast(`Installiert: ${f.join(', ')} – gilt nach dem nächsten Neustart.`); loadPlugins(); }); });
}
$('#sp-search').onclick = searchPlugins;
$('#sp-q').onkeydown = (e) => { if (e.key === 'Enter') searchPlugins(); };
$('#sp-upload').onclick = () => guard(async () => { const s = curSrv(); const r = await api.hosting.addFiles(s.id, 'plugins'); if (r) { toast(`Hinzugefügt: ${r.added.join(', ')}`); loadPlugins(); } });

// Dateien
async function loadFiles() {
  const s = curSrv(); if (!s) return;
  const r = await guard(() => api.hosting.browse(s.id, srvRel));
  if (!r) return;
  srvRel = r.rel;
  $('#sf-rel').textContent = r.rel === '.' ? s.name + '/' : r.rel.replace(/\\/g, '/') + '/';
  $('#sf-up').disabled = r.rel === '.';
  $('#sf-list').innerHTML = r.entries.map((e) => `<div class="pl-row file ${e.dir ? 'dir' : ''}" ${e.dir ? `data-fd="${esc(e.name)}"` : ''}><svg><use href="#${e.dir ? 'i-folder' : 'i-pack'}"/></svg><div class="pl-main"><b>${esc(e.name)}</b><span>${e.dir ? 'Ordner' : fmtSize(e.size)}</span></div></div>`).join('') || '<p class="muted small">Leer.</p>';
  $$('[data-fd]').forEach((d) => { d.onclick = () => { srvRel = (srvRel === '.' ? '' : srvRel + '/') + d.dataset.fd; loadFiles(); }; });
}
$('#sf-up').onclick = () => { srvRel = srvRel.split(/[\\/]/).slice(0, -1).join('/') || '.'; loadFiles(); };
$('#sf-open').onclick = () => { const s = curSrv(); if (s) api.hosting.openFolder(s.id, srvRel); };
$('#sf-pick').onclick = () => guard(async () => { const s = curSrv(); const r = await api.hosting.addFiles(s.id, $('#sf-target').value); if (r) { toast(`Hinzugefügt: ${r.added.join(', ')}`); loadFiles(); } });
const sfDrop = $('#sf-drop');
sfDrop.addEventListener('dragover', (e) => { e.preventDefault(); sfDrop.classList.add('over'); });
sfDrop.addEventListener('dragleave', () => sfDrop.classList.remove('over'));
sfDrop.addEventListener('drop', (e) => {
  e.preventDefault(); sfDrop.classList.remove('over');
  const files = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
  if (!files.length) return;
  guard(async () => { const s = curSrv(); const r = await api.hosting.addFiles(s.id, $('#sf-target').value, files); toast(`Hinzugefügt: ${r.added.join(', ')}`); loadFiles(); });
});

// Text & Bild + Einstellungen
async function loadSrvSettings() {
  const s = curSrv(); if (!s) return;
  const v = await guard(() => api.hosting.settings(s.id));
  if (!v) return;
  $('#sl-icon').src = $('#sl-prev-icon').src = s.icon || DEFAULT_ICON;
  $('#sl-motd').value = v.motd.replace(/§/g, '&'); $('#sl-desc').value = v.desc;
  $('#sl-prev-name').textContent = v.name; $('#sl-prev-motd').innerHTML = motdHtml(v.motd);
  $('#ss-name').value = v.name; $('#ss-ram').value = v.ram; $('#ss-ram-info').textContent = v.pcRam ? `(dein PC hat ${v.pcRam} GB)` : ''; srvPcRam = v.pcRam || 0; $('#ss-port').value = v.port; $('#ss-max').value = v.maxPlayers; $('#ss-wl').checked = v.whitelist; $('#ss-panel').checked = v.panel !== false;
  $('#ss-info').textContent = `Du selbst trittst bei über Multiplayer → Direkt verbinden → localhost${v.port !== 25565 ? ':' + v.port : ''}. Ordner: ${s.dir}`;
  $('#ss-bedrock').checked = !!v.bedrock;
  srvSoft = { type: v.type, version: v.version };
  $('#ss-soft-cur').textContent = `– jetzt: ${v.typeName} ${v.version || ''}`;
  await fillTypes($('#ss-type'), v.type);
  const T = await srvTypeList(); $('#ss-type-desc').textContent = T[v.type].desc;
  $('#ss-bedrock').closest('label').classList.toggle('hidden', !T[v.type].bedrock && !v.bedrock);
  fillVersions($('#ss-ver'), v.type, v.version).catch(() => {});
  $('#ss-bedrock-info').classList.toggle('hidden', !v.bedrock);
  $('#ss-bedrock-info').textContent = `Handy im gleichen WLAN: Minecraft → Spielen → Server → Server hinzufügen → Adresse ${v.lanIp || 'IP dieses PCs'}, Port ${v.bedrockPort}. Von unterwegs: in der FritzBox Port ${v.bedrockPort} (UDP) zu diesem PC freigeben. Handy-Spieler erscheinen mit einem Punkt vor dem Namen (z. B. .Spieler123).`;
}
$('#sl-motd').oninput = () => { $('#sl-prev-motd').innerHTML = motdHtml($('#sl-motd').value); };
$('#sl-save').onclick = () => guard(async () => { const s = curSrv(); await api.hosting.saveSettings(s.id, { motd: $('#sl-motd').value, desc: $('#sl-desc').value }); toast('Gespeichert. Die Serverliste zeigt den Text nach dem nächsten Neustart.'); loadServers(); });
$('#sl-pick').onclick = () => {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => guard(async () => {
    const f = inp.files[0]; if (!f) return;
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Bild lässt sich nicht öffnen')); i.src = url; });
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    const side = Math.min(img.width, img.height);
    g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 64, 64);
    const png = c.toDataURL('image/png');
    const s = curSrv(); await api.hosting.setIcon(s.id, png);
    s.icon = png; $('#sl-icon').src = $('#sl-prev-icon').src = $('#sd-icon').src = png; renderSrvList();
    toast('Bild gespeichert.');
  });
  inp.click();
};
let srvPcRam = 0, srvSoft = null;
$('#ss-type').onchange = () => guard(async () => { const T = await srvTypeList(); $('#ss-type-desc').textContent = T[$('#ss-type').value].desc; await fillVersions($('#ss-ver'), $('#ss-type').value, srvSoft && srvSoft.version); });
$('#ss-soft-go').onclick = () => guard(async () => {
  const s = curSrv(); if (!s) return;
  const type = $('#ss-type').value, version = $('#ss-ver').value, T = await srvTypeList();
  if (!version || version === 'Lade …') return;
  if (srvSoft && type === srvSoft.type && version === srvSoft.version) { toast('Das ist schon die aktuelle Version.'); return; }
  if (s.status && s.status.running) { toast('Stoppe den Server zuerst.', true); return; }
  const mcOld = srvSoft && srvSoft.type !== 'velocity' ? srvSoft.version : '', mcNew = type !== 'velocity' ? version : '';
  const older = mcOld && mcNew && cmpVer(mcNew, mcOld) < 0;
  let msg = `Auf ${T[type].name} ${version} wechseln? Vorher wird automatisch ein Backup gemacht.`;
  if (older) msg += `\n\nAchtung: ${version} ist älter als ${mcOld}. Eine Welt lässt sich nicht auf eine ältere Version zurückstellen – sie kann kaputtgehen. Nimm dafür besser ein altes Backup.`;
  if (srvSoft && (srvSoft.type === 'fabric') !== (type === 'fabric') && type !== 'vanilla' && srvSoft.type !== 'vanilla') msg += '\n\nPlugins und Fabric-Mods passen nicht zueinander – nach dem Wechsel musst du sie neu installieren.';
  if (type === 'velocity' || (srvSoft && srvSoft.type === 'velocity')) msg += '\n\nVelocity ist ein Proxy und kein normaler Minecraft-Server – Welt und Plugins passen nicht zum Wechsel.';
  if (T[type].desc.includes('gebaut')) msg += '\n\nSpigot und Bukkit werden beim ersten Mal auf deinem PC gebaut. Das lädt ein Java-Paket (ca. 200 MB) und dauert 10–30 Minuten.';
  if (!(await ask(msg, 'Wechseln', 'Server-Software ändern?'))) return;
  $('#ss-soft-go').disabled = true;
  const off = api.on('server:progress', ({ text }) => { $('#ss-soft-prog').textContent = text; });
  try {
    await api.hosting.changeSoftware(s.id, { type, version });
    toast(`Fertig – jetzt ${T[type].name} ${version}. Starte den Server.`);
    await loadServers(); loadSrvSettings();
  } finally { $('#ss-soft-go').disabled = false; $('#ss-soft-prog').textContent = ''; if (typeof off === 'function') off(); }
});
function cmpVer(a, b) { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }
$('#ss-save').onclick = () => guard(async () => {
  const s = curSrv();
  const ramWant = Math.max(1, Math.min(100, Number($('#ss-ram').value) || 4));
  $('#ss-ram').value = ramWant;
  if (srvPcRam && ramWant > srvPcRam - 2 && !(await ask(`Dein PC hat ${srvPcRam} GB RAM. Mit ${ramWant} GB für den Server bleibt für Windows und Minecraft zu wenig übrig – der PC kann einfrieren oder der Server startet nicht.`, 'Trotzdem speichern', 'So viel RAM?'))) return;
  if ($('#ss-bedrock').checked) toast('Geyser und Floodgate werden geladen …');
  await api.hosting.saveSettings(s.id, { name: $('#ss-name').value.trim(), ram: Number($('#ss-ram').value), port: Number($('#ss-port').value), maxPlayers: Number($('#ss-max').value), whitelist: $('#ss-wl').checked, panel: $('#ss-panel').checked, bedrock: $('#ss-bedrock').checked });
  toast('Gespeichert – Port und Spieler gelten nach dem nächsten Neustart.'); loadServers();
});
$('#ss-remove').onclick = () => guard(async () => {
  const s = curSrv();
  if (!(await ask(`„${s.name}“ aus der Liste entfernen? ${s.managed ? 'Der Server wurde im Launcher erstellt – seine Dateien werden gelöscht.' : 'Deine Dateien im Ordner bleiben erhalten.'}`, 'Entfernen', 'Server entfernen?'))) return;
  await api.hosting.remove(s.id, !!s.managed); srvSel = null; loadServers();
});

// ---------------- Chat (Freunde + globaler Granit-Chat) ----------------
const chat = { convs: [], sel: 'global', msgs: {}, seq: 0, unread: {}, timer: null, busy: false, muted: null };
const ROLE_SHORT = { owner: 'Inhaber', admin: 'Admin', dev: 'Dev', mod: 'Mod', supporter: 'Support' };
function chatTime(t) {
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? hm : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' ' + hm;
}
const convOf = (m) => (m.to === 'global' ? 'global' : m.mine ? m.to : m.from);
function updateChatBadge() {
  const n = Object.values(chat.unread).reduce((a, b) => a + b, 0);
  const b = $('#chat-badge');
  b.textContent = n > 99 ? '99+' : String(n);
  b.classList.toggle('hidden', !n);
}
function renderChatConvs() {
  $('#chat-convs').innerHTML = chat.convs.map((c) => {
    const last = c.last ? `${c.last.mine ? 'Du: ' : c.with === 'global' ? c.last.name + ': ' : ''}${chatPreview(c.last)}` : c.with === 'global' ? 'Alle Granit-Spieler' : 'Noch keine Nachrichten';
    const un = chat.unread[c.with] || 0;
    return `<button class="chat-conv ${chat.sel === c.with ? 'sel' : ''}" data-with="${esc(c.with)}">
      ${c.with === 'global' ? '<span class="gico">G</span>' : `<img src="https://mc-heads.net/avatar/${esc(c.with)}/28" alt="">`}
      <span class="ct"><b>${esc(c.name)}</b><small>${esc(last)}</small></span>
      ${un ? `<span class="unread">${un}</span>` : c.with !== 'global' ? `<span class="dot ${c.online ? 'on' : ''}"></span>` : ''}
    </button>`;
  }).join('') || '<p class="muted small" style="padding:8px">Lade …</p>';
  $$('#chat-convs .chat-conv').forEach((b) => (b.onclick = () => openChat(b.dataset.with)));
}
async function openAllMessages() {
  if (!chat.convs.length) { try { await loadChat(); } catch { /* egal */ } }
  const all = [];
  await Promise.all(chat.convs.map(async (c) => {
    if (!chat.msgs[c.with]) { try { await loadChatHistory(c.with); } catch { /* egal */ } }
    for (const m of (chat.msgs[c.with] || [])) all.push(Object.assign({}, m, { conv: c.name }));
  }));
  all.sort((a, b) => a.at - b.at);
  chat.sel = '__all__';
  renderChatConvs();
  const box = $('#chat-msgs');
  box.classList.add('msg-all');
  $('#chat-head').innerHTML = '<b>Alle Nachrichten</b> <span class="muted small" style="font-weight:400">· alle Unterhaltungen zusammen, nach Zeit</span>';
  box.innerHTML = all.length ? all.map((m) => `
    <div class="chat-msg ${m.mine ? 'mine' : ''}">
      <img src="https://mc-heads.net/avatar/${esc(m.from)}/24" alt="">
      <div><div class="who"><b>${esc(m.name)}</b> <span class="chip role">${esc(m.conv)}</span> · ${chatTime(m.at)}</div>
      ${m.media ? `<div class="chat-media" data-media="${esc(m.media.id)}" style="aspect-ratio:${Number(m.media.w) || 16}/${Number(m.media.h) || 9}">${m.media.type === 'clip' ? '<span class="cm-tag">▶ Clip</span>' : ''}</div>` : ''}
      ${m.text ? `<div class="bub">${esc(m.text)}</div>` : ''}</div>
    </div>`).join('') : '<div class="chat-empty">Noch keine Nachrichten.</div>';
  hydrateChatMedia(box);
  box.scrollTop = box.scrollHeight;
  $('#chat-input').disabled = true;
  $('#chat-input').placeholder = 'Nur-Ansicht – wähle links eine Unterhaltung zum Schreiben';
}
function renderChatMsgs(stick) {
  const box = $('#chat-msgs');
  box.classList.remove('msg-all');
  const atBottom = stick || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const list = chat.msgs[chat.sel] || [];
  const c = chat.convs.find((x) => x.with === chat.sel);
  $('#chat-head').innerHTML = chat.sel === 'global'
    ? '<span class="gico" style="width:22px;height:22px;display:grid;place-items:center;background:var(--accent);color:var(--accent-ink);font-family:var(--pixel);font-size:10px;border-radius:3px">G</span> Granit-Chat <span class="muted small" style="font-weight:400">· alle sehen das</span>'
    : `<img src="https://mc-heads.net/avatar/${esc(chat.sel)}/22" alt="" style="image-rendering:pixelated;border-radius:3px"> ${esc(c ? c.name : '?')} <span class="muted small" style="font-weight:400">· privat</span>`;
  box.innerHTML = list.length ? list.map((m) => `
    <div class="chat-msg ${m.mine ? 'mine' : ''}">
      <img src="https://mc-heads.net/avatar/${esc(m.from)}/24" alt="">
      <div><div class="who"><b>${esc(m.name)}</b>${m.role ? `<span class="role-chip">${esc(ROLE_SHORT[m.role] || m.role)}</span>` : ''} · ${chatTime(m.at)}</div>
      ${m.media ? `<div class="chat-media" data-media="${esc(m.media.id)}" style="aspect-ratio:${Number(m.media.w) || 16}/${Number(m.media.h) || 9}">${m.media.type === 'clip' ? '<span class="cm-tag">▶ Clip</span>' : ''}</div>` : ''}
      ${m.text ? `<div class="bub">${esc(m.text)}</div>` : ''}</div>
    </div>`).join('') : '<div class="chat-empty">Noch keine Nachrichten.<br>Schreib die erste!</div>';
  hydrateChatMedia(box);
  if (atBottom) box.scrollTop = box.scrollHeight;
  $('#chat-input').placeholder = chat.muted ? `Du bist stummgeschaltet (${chat.muted})` : chat.sel === 'global' ? 'Nachricht an alle …' : `Nachricht an ${c ? c.name : ''} …`;
  $('#chat-input').disabled = !!chat.muted;
}
const chatPreview = (m) => ((m.media ? (m.media.type === 'clip' ? '[Clip] ' : '[Foto] ') : '') + (m.text || '')).trim();
// Fotos/Clips aus dem Spiel anzeigen (Clips laufen in Schleife), Klick = gross
const mediaTimers = new Set();
function hydrateChatMedia(root) {
  for (const t of mediaTimers) clearInterval(t);
  mediaTimers.clear();
  root.querySelectorAll('.chat-media[data-media]').forEach(async (el) => {
    let d;
    try { d = await api.chatMedia(el.dataset.media); } catch { el.classList.add('err'); el.insertAdjacentHTML('beforeend', '<span class="cm-tag">Nicht verfügbar</span>'); return; }
    if (!d.frames.length || !el.isConnected) return;
    const img = document.createElement('img');
    img.src = d.frames[0];
    img.alt = '';
    el.prepend(img);
    if (d.frames.length > 1 && d.fps > 0) {
      let i = 0;
      const t = setInterval(() => { if (!img.isConnected) { clearInterval(t); mediaTimers.delete(t); return; } i = (i + 1) % d.frames.length; img.src = d.frames[i]; }, 1000 / d.fps);
      mediaTimers.add(t);
    }
    el.onclick = () => openMediaViewer(d);
  });
}
function openMediaViewer(d) {
  const ov = document.createElement('div');
  ov.className = 'media-viewer';
  const img = document.createElement('img');
  img.src = d.frames[0];
  ov.append(img);
  let t = null;
  if (d.frames.length > 1 && d.fps > 0) { let i = 0; t = setInterval(() => { i = (i + 1) % d.frames.length; img.src = d.frames[i]; }, 1000 / d.fps); }
  ov.onclick = () => { if (t) clearInterval(t); ov.remove(); };
  document.body.append(ov);
}
async function loadChatHistory(w) {
  const r = await api.granit('GET', '/api/chat/history?with=' + encodeURIComponent(w));
  chat.msgs[w] = r.messages || [];
  if (!chat.seq) chat.seq = r.seq || 0;
}
async function openChat(w) {
  chat.sel = w;
  chat.unread[w] = 0;
  updateChatBadge();
  renderChatConvs();
  if (!chat.msgs[w]) { renderChatMsgs(true); await guard(() => loadChatHistory(w)); }
  renderChatMsgs(true);
  $('#chat-input').focus();
}
async function loadChat() {
  try {
    const r = await api.granit('GET', '/api/chat/conversations');
    chat.convs = r.conversations || [];
    chat.muted = r.muted;
    if (!chat.convs.some((c) => c.with === chat.sel)) chat.sel = 'global';
    renderChatConvs();
    if (!chat.msgs[chat.sel]) await loadChatHistory(chat.sel);
    renderChatMsgs(true);
  } catch (e) {
    $('#chat-convs').innerHTML = `<p class="muted small" style="padding:8px">${esc(e.message)}</p>`;
    $('#chat-msgs').innerHTML = '<div class="chat-empty">Melde dich mit deinem Microsoft-Konto an, um zu chatten.</div>';
  }
}
async function pollChat() {
  if (chat.busy) return;
  chat.busy = true;
  try {
    if (!chat.seq) {
      const r = await api.granit('GET', '/api/chat/poll?since=0');
      chat.seq = r.seq || 1;
      return;
    }
    const r = await api.granit('GET', '/api/chat/poll?since=' + chat.seq);
    const open = $('#page-chat').classList.contains('active');
    let changed = false;
    for (const m of r.messages || []) {
      if (m.id <= chat.seq) continue;
      chat.seq = Math.max(chat.seq, m.id);
      const k = convOf(m);
      if (chat.msgs[k] && !chat.msgs[k].some((x) => x.id === m.id)) chat.msgs[k].push(m);
      const conv = chat.convs.find((c) => c.with === k);
      if (conv) conv.last = m;
      if (!m.mine && !(open && chat.sel === k)) {
        chat.unread[k] = (chat.unread[k] || 0) + 1;
        if (k !== 'global' && !open) toast(`💬 ${m.name}: ${m.text.slice(0, 80)}`);
      }
      changed = true;
    }
    if ((r.removed || []).length) {
      for (const k of Object.keys(chat.msgs)) {
        const before = chat.msgs[k].length;
        chat.msgs[k] = chat.msgs[k].filter((m) => !r.removed.includes(m.id));
        if (chat.msgs[k].length !== before) changed = true;
      }
    }
    chat.seq = Math.max(chat.seq, r.seq || 0);
    if (changed) { updateChatBadge(); if (open) { renderChatConvs(); renderChatMsgs(); } }
  } catch { /* nicht angemeldet / offline */ } finally { chat.busy = false; }
}
if ($('#chat-all-btn')) $('#chat-all-btn').onclick = () => guard(openAllMessages);
$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const inp = $('#chat-input');
  const text = inp.value.trim();
  if (!text) return;
  guard(async () => {
    const r = await api.granit('POST', '/api/chat/send', { text, to: chat.sel });
    inp.value = '';
    const m = r.message;
    if (!chat.msgs[chat.sel]) chat.msgs[chat.sel] = [];
    if (!chat.msgs[chat.sel].some((x) => x.id === m.id)) chat.msgs[chat.sel].push(m);
    const conv = chat.convs.find((c) => c.with === chat.sel);
    if (conv) conv.last = m;
    renderChatConvs(); renderChatMsgs(true);
    // Eigene Nachricht nicht nochmal als neu zaehlen
    if (m.id === chat.seq + 1) chat.seq = m.id;
  });
});
setInterval(() => { pollChat(); }, 4000);
setTimeout(pollChat, 3000);

// Server-Panel auf der Website (Anmeldung mit Einmal-Code)
$('#srv-panel').onclick = () => guard(async () => {
  const r = await api.panelCode();
  api.openUrl('https://granit-client.de/panel.html#code=' + encodeURIComponent(r.code));
  toast(`Web-Panel geöffnet – dein Code: ${r.code} (5 Minuten gültig)`, false, 9000);
});

// Team: Web-Panel auf der Website (Anmeldung mit Einmal-Code)
$('#team-web').onclick = () => guard(async () => {
  const r = await api.teamWebLogin();
  const code = r.code;
  api.openUrl('https://granit-client.de/team.html#code=' + encodeURIComponent(code));
  toast(`Web-Panel geöffnet – dein Code: ${code} (5 Minuten gültig)`, false, 9000);
});

// ---------------- Granit-Adresse (name.granit-client.de) ----------------
let myAddr = null;
function renderAddr() {
  const a = myAddr;
  if (!a) { $('#sd-addr').classList.add('hidden'); return; }
  $('#sd-addr').classList.remove('hidden');
  if (document.activeElement !== $('#sa-name')) $('#sa-name').value = a.name || '';
  $('#sa-domain').textContent = '.' + (a.domain || 'granit-client.de');
  $('#sa-save').textContent = a.name ? 'Ändern' : 'Sichern';
  $('#sa-copy').classList.toggle('hidden', !a.name);
  $('#sa-friends').classList.toggle('on', !a.public);
  $('#sa-all').classList.toggle('on', !!a.public);
  renderDom(a);
}
function renderDom(a) {
  const box = $('#sa-own'), st = $('#sd-dom-state');
  box.classList.toggle('hidden', !a.name);
  if (!a.name) return;
  const c = a.custom;
  if (document.activeElement !== $('#sd-dom')) $('#sd-dom').value = c ? c.domain : '';
  $('#sd-dom-save').textContent = c ? 'Ändern' : 'Verbinden';
  $('#sd-dom-check').classList.toggle('hidden', !c || c.ok);
  $('#sd-dom-del').classList.toggle('hidden', !c);
  st.className = 'sa-dom-state small' + (c ? (c.ok ? ' ok' : ' wait') : '');
  if (!c) { st.innerHTML = `<span class="muted">Du hast eine eigene Domain? Dann können Spieler auch darüber joinen.</span>`; return; }
  const parts = c.domain.split('.');
  const sub = parts.length > 2 ? parts.slice(0, -2).join('.') : null;
  const target = c.target || a.address;
  const rec = sub
    ? `Typ <code>CNAME</code> · Name <code>${esc(sub)}</code> · Ziel <code>${esc(target)}</code>`
    : `Typ <code>A</code> · Name <code>@</code> · Ziel <code>${esc(c.ip || 'IP von ' + target)}</code>`;
  st.innerHTML = c.ok
    ? `✓ <b>${esc(c.domain)}</b> ist verbunden. Spieler können darüber joinen.`
    : `Noch nicht verbunden: ${esc(c.why || '')}<br>Lege bei deinem Domain-Anbieter diesen DNS-Eintrag an: ${rec}<br>Danach auf „Prüfen“ klicken.`;
}
$('#sd-dom-save').onclick = () => guard(async () => {
  const domain = $('#sd-dom').value.trim().toLowerCase();
  if (!domain) return;
  myAddr = await api.granit('POST', '/api/me/address/domain', { domain });
  renderAddr();
  toast(myAddr.custom && myAddr.custom.ok ? `${domain} ist verbunden` : 'Domain gespeichert – jetzt den DNS-Eintrag anlegen');
});
$('#sd-dom').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#sd-dom-save').click(); });
$('#sd-dom-check').onclick = () => guard(async () => {
  myAddr = await api.granit('POST', '/api/me/address/domain/check', {});
  renderAddr();
  toast(myAddr.custom && myAddr.custom.ok ? 'Verbunden!' : 'Noch nicht – DNS braucht manchmal etwas Zeit');
});
$('#sd-dom-del').onclick = () => guard(async () => {
  if (!(await ask('Die eigene Domain wird von deinem Server getrennt. Deine Granit-Adresse bleibt.', 'Entfernen', 'Domain entfernen?'))) return;
  myAddr = await api.granit('DELETE', '/api/me/address/domain', {});
  renderAddr();
  toast('Eigene Domain entfernt');
});
async function loadAddr() {
  try { myAddr = await api.granit('GET', '/api/me/address'); } catch { myAddr = null; }
  renderAddr();
}
$('#sa-save').onclick = () => guard(async () => {
  const name = $('#sa-name').value.trim().toLowerCase();
  if (!name) return;
  if (myAddr && myAddr.name && myAddr.name !== name && !(await ask(`Adresse zu ${name}.${myAddr.domain} ändern? Die alte (${myAddr.address}) wird frei.`, 'Ändern', 'Adresse ändern?'))) return;
  myAddr = await api.granit('POST', '/api/me/address', { name });
  renderAddr();
  toast(`Deine Adresse: ${myAddr.address}`);
});
$('#sa-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#sa-save').click(); });
$('#sa-copy').onclick = () => { if (myAddr && myAddr.address) { navigator.clipboard.writeText(myAddr.address).catch(() => {}); toast('Kopiert: ' + myAddr.address); } };
$$('#sd-addr [data-pub]').forEach((b) => (b.onclick = () => guard(async () => {
  const pub = b.dataset.pub === '1';
  if (pub && !(await ask('Dann kann jeder, der deine Adresse kennt, auf deinen Server – auch ohne Granit. Für Fremde am besten eine Whitelist oder ein Login-Plugin nutzen.', 'Für alle öffnen', 'Server für alle öffnen?'))) return;
  myAddr = await api.granit('POST', '/api/me/address/public', { public: pub });
  renderAddr();
  toast(pub ? 'Jeder mit der Adresse kann jetzt joinen' : 'Nur noch deine Granit-Freunde können joinen');
})));

// ---------------- Erweiterungen (VIP + Team) ----------------
let extData = null;
const extOn = (id) => !!(extData && extData.enabled && extData.enabled.includes(id));
function applyExtNav() {
  const srvRunning = $('#srv-badge') && !$('#srv-badge').classList.contains('hidden');
  $('#nav-servers').classList.toggle('hidden', !(extOn('server') || srvRunning));
}
async function loadExt() {
  try { extData = await api.granit('GET', '/api/extensions'); } catch (e) { extData = null; $('#ext-list').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
  applyExtNav();
  if ($('#page-ext').classList.contains('active')) renderExt();
}
function renderExt() {
  if (!extData) return;
  const lock = $('#ext-lock');
  lock.classList.toggle('hidden', extData.allowed);
  if (!extData.allowed) lock.innerHTML = `<div><b>Nur für VIPs und das Team</b><p class="muted small" style="margin:4px 0 0">Mit VIP schaltest du alle Erweiterungen frei – dazu mehr Coins und exklusive Cosmetics.</p></div><button class="btn primary" id="ext-vip">VIP ansehen</button>`;
  if ($('#ext-vip')) $('#ext-vip').onclick = () => showPage('granit');
  $('#ext-list').innerHTML = extData.list.map((e) => `<div class="ext-card ${e.enabled ? 'on' : ''}">
    <span class="where">${esc(e.where)}</span>
    <h3>${esc(e.name)} ${e.beta ? '<span class="beta-chip">Beta</span>' : ''}</h3>
    <p>${esc(e.desc)}</p>
    <label class="switch-row"><span class="muted small">${e.enabled ? 'Eingeschaltet' : 'Aus'}</span>
      <label class="check"><input type="checkbox" data-ext="${esc(e.id)}" ${e.enabled ? 'checked' : ''} ${extData.allowed ? '' : 'disabled'}><span></span></label></label>
  </div>`).join('');
  $$('#ext-list [data-ext]').forEach((c) => (c.onchange = () => guard(async () => {
    extData = await api.granit('POST', '/api/extensions', { id: c.dataset.ext, enabled: c.checked });
    applyExtNav(); renderExt();
    toast(c.checked ? 'Erweiterung eingeschaltet' + (c.dataset.ext === 'phone' || c.dataset.ext === 'stand3d' ? ' – im Spiel aktiv nach dem nächsten Start oder in ein paar Sekunden' : '') : 'Erweiterung ausgeschaltet');
  })));
  $('#ext-models').classList.toggle('hidden', !extOn('stand3d'));
  if (extOn('stand3d')) loadModels();
}
async function loadModels() {
  try {
    const r = await api.granit('GET', '/api/models/mine');
    $('#model-list').innerHTML = r.models.map((m) => `<div class="model-item"><div class="mi"><b>${esc(m.name)}</b><span class="muted small">${fmtNum(m.quads)} Flächen · ${Math.round(m.size / 1024)} KB</span></div>
      <button class="btn small ghost danger" data-mdel="${esc(m.id)}" title="Löschen"><svg><use href="#i-trash"/></svg></button></div>`).join('') || `<p class="muted small">Noch keine Models (max. ${r.max}).</p>`;
    $$('#model-list [data-mdel]').forEach((b) => (b.onclick = () => guard(async () => {
      if (!(await ask('Model löschen? Es verschwindet auch von allen Rüstungsständern.', 'Löschen', 'Model löschen?'))) return;
      await api.granit('DELETE', '/api/models/' + b.dataset.mdel); toast('Gelöscht'); loadModels();
    })));
  } catch (e) { $('#model-list').innerHTML = `<p class="muted small">${esc(e.message)}</p>`; }
}

// Blockbench (.bbmodel) bzw. Java-Model (.json + PNG) in fertige Vierecke umrechnen
function bbRot(v, origin, rot) {
  if (!rot || (!rot[0] && !rot[1] && !rot[2])) return v;
  let [x, y, z] = [v[0] - origin[0], v[1] - origin[1], v[2] - origin[2]];
  const r = rot.map((d) => (d * Math.PI) / 180);
  // Reihenfolge wie Blockbench (Euler ZYX): erst X, dann Y, dann Z
  let c = Math.cos(r[0]), s = Math.sin(r[0]); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(r[1]); s = Math.sin(r[1]); [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(r[2]); s = Math.sin(r[2]); [x, y] = [x * c - y * s, x * s + y * c];
  return [x + origin[0], y + origin[1], z + origin[2]];
}
function cubeQuads(el, texSize, transforms) {
  const inf = el.inflate || 0;
  const [x1, y1, z1] = el.from.map((n) => n - inf), [x2, y2, z2] = el.to.map((n) => n + inf);
  const corners = {
    north: [[x2, y2, z1], [x1, y2, z1], [x1, y1, z1], [x2, y1, z1]],
    south: [[x1, y2, z2], [x2, y2, z2], [x2, y1, z2], [x1, y1, z2]],
    east: [[x2, y2, z2], [x2, y2, z1], [x2, y1, z1], [x2, y1, z2]],
    west: [[x1, y2, z1], [x1, y2, z2], [x1, y1, z2], [x1, y1, z1]],
    up: [[x1, y2, z1], [x2, y2, z1], [x2, y2, z2], [x1, y2, z2]],
    down: [[x1, y1, z2], [x2, y1, z2], [x2, y1, z1], [x1, y1, z1]],
  };
  const out = [];
  for (const [side, face] of Object.entries(el.faces || {})) {
    if (!face || !corners[side] || face.texture === null || face.texture === undefined || !face.uv) continue;
    const t = typeof face.texture === 'string' ? Number(face.texture.replace('#', '')) || 0 : face.texture;
    const [tw, th] = texSize(t);
    const [u1, v1, u2, v2] = face.uv;
    let uvs = [[u1, v1], [u2, v1], [u2, v2], [u1, v2]].map(([u, v]) => [u / tw, v / th]);
    const steps = ((face.rotation || 0) / 90) % 4;
    for (let i = 0; i < steps; i++) uvs = [uvs[3], uvs[0], uvs[1], uvs[2]];
    let pts = corners[side];
    for (const tr of transforms) pts = pts.map((p) => bbRot(p, tr.origin, tr.rotation));
    const [a, b, c] = pts;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(...n) || 1; n = n.map((x) => -x / len);
    const v = [];
    for (let i = 0; i < 4; i++) v.push(pts[i][0], pts[i][1], pts[i][2], uvs[i][0], uvs[i][1]);
    out.push({ t, v, n });
  }
  return out;
}
function convertBbmodel(j) {
  if (!Array.isArray(j.elements)) throw new Error('Keine Elemente im Model');
  const textures = (j.textures || []).map((t) => t.source).filter((s) => typeof s === 'string' && s.startsWith('data:image/png'));
  if (!textures.length) throw new Error('Keine eingebettete PNG-Textur – in Blockbench speichern (Textur nicht nur verlinken)');
  const res = j.resolution || { width: 16, height: 16 };
  const texSize = (i) => { const t = (j.textures || [])[i] || {}; return [t.uv_width || res.width || 16, t.uv_height || res.height || 16]; };
  const byUuid = new Map(j.elements.map((e) => [e.uuid, e]));
  const quads = [];
  let skipped = 0;
  const walk = (node, chain) => {
    if (typeof node === 'string') {
      const el = byUuid.get(node);
      if (!el || el.visibility === false) return;
      if (el.type && el.type !== 'cube') { skipped++; return; }
      quads.push(...cubeQuads(el, texSize, [{ origin: el.origin || [0, 0, 0], rotation: el.rotation }, ...chain]));
      return;
    }
    if (node.visibility === false) return;
    const tr = { origin: node.origin || [0, 0, 0], rotation: node.rotation };
    for (const c of node.children || []) walk(c, [tr, ...chain]);
  };
  if (Array.isArray(j.outliner) && j.outliner.length) j.outliner.forEach((n) => walk(n, []));
  else j.elements.forEach((e) => walk(e.uuid, []));
  return { textures, quads, skipped };
}
function convertJavaModel(j, png) {
  if (!Array.isArray(j.elements)) throw new Error('Keine Elemente im Model');
  const quads = [];
  for (const el of j.elements) {
    const rot = el.rotation ? [el.rotation.axis === 'x' ? el.rotation.angle : 0, el.rotation.axis === 'y' ? el.rotation.angle : 0, el.rotation.axis === 'z' ? el.rotation.angle : 0] : null;
    const faces = {};
    for (const [k, f] of Object.entries(el.faces || {})) faces[k] = { ...f, texture: 0, uv: f.uv || [0, 0, 16, 16] };
    quads.push(...cubeQuads({ ...el, faces }, () => [16, 16], [{ origin: el.rotation ? el.rotation.origin : [8, 8, 8], rotation: rot }]));
  }
  return { textures: [png], quads, skipped: 0 };
}
const readAs = (file, how) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('Datei nicht lesbar')); r[how](file); });
$('#model-file').addEventListener('change', (e) => guard(async () => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  const j = JSON.parse(await readAs(f, 'readAsText'));
  let m;
  if (f.name.endsWith('.bbmodel') || j.meta) m = convertBbmodel(j);
  else {
    const png = await new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.png'; i.onchange = () => ok(i.files[0]); i.click(); });
    if (!png) return;
    m = convertJavaModel(j, await readAs(png, 'readAsDataURL'));
  }
  if (!m.quads.length) throw new Error('Das Model hat keine sichtbaren Flächen');
  toast(`Lade „${f.name}“ hoch …`);
  await api.granit('POST', '/api/models', { name: f.name.replace(/\.(bbmodel|json)$/i, ''), textures: m.textures, quads: m.quads });
  toast(`Hochgeladen (${fmtNum(m.quads.length)} Flächen${m.skipped ? `, ${m.skipped} Mesh-Teile übersprungen` : ''})`);
  loadModels();
}));

// ---------------- Support-Tickets (synchron mit Discord) ----------------
const sp = { list: [], topics: {}, prios: {}, team: false, sel: null, ticket: null, form: null, timer: null, seen: {} };
function spSeen() { try { return JSON.parse(localStorage.getItem('granit-ticket-seen') || '{}'); } catch { return {}; } }
function spMarkSeen(t) { const s = spSeen(); s[t.id] = t.rev; try { localStorage.setItem('granit-ticket-seen', JSON.stringify(s)); } catch { /* egal */ } }
async function loadTickets(silent) {
  try {
    const r = await api.granit('GET', '/api/tickets' + ($('#sp-all').checked ? '?all=1' : ''));
    sp.list = r.tickets; sp.topics = r.topics; sp.prios = r.priorities; sp.team = r.team;
  } catch (e) { if (!silent) $('#sp-list').innerHTML = `<p class="muted small" style="padding:8px">${esc(e.message)}</p>`; return; }
  $('#sp-all-wrap').classList.toggle('hidden', !sp.team);
  const seen = spSeen();
  const unread = sp.list.filter((t) => t.status !== 'closed' && seen[t.id] !== undefined && t.rev > seen[t.id] && t.messages[0] && !t.messages[0].mine).length;
  $('#support-badge').textContent = unread; $('#support-badge').classList.toggle('hidden', !unread);
  if ($('#page-support').classList.contains('active')) renderTicketList();
}
function renderTicketList() {
  const seen = spSeen();
  $('#sp-list').innerHTML = sp.list.map((t) => `<button class="sp-item ${sp.sel === t.id ? 'sel' : ''}" data-t="${t.id}">
    <b>#${t.number} ${esc(t.subject)}</b>
    <small><span class="prio ${t.priority}">${esc(t.priorityName)}</span> ${esc(t.topicName)} · ${t.status === 'closed' ? 'geschlossen' : 'offen'}${sp.team ? ' · ' + esc(t.ownerName) : ''}${seen[t.id] !== undefined && t.rev > seen[t.id] ? ' · <b style="color:var(--accent);display:inline">neu</b>' : ''}</small></button>`).join('')
    || '<p class="muted small" style="padding:10px">Noch keine Tickets. Klick oben auf „Neues Ticket“.</p>';
  $$('#sp-list [data-t]').forEach((b) => (b.onclick = () => openTicket(b.dataset.t)));
  if (!sp.sel && !sp.form) renderNewTicket();
}
function renderNewTicket() {
  sp.sel = null; sp.ticket = null;
  sp.form = sp.form || { topic: null, priority: 'normal' };
  const f = sp.form;
  $('#sp-main').innerHTML = `<div class="sp-form">
    <h2 style="margin:0">Neues Ticket</h2>
    <span class="muted small">Thema</span>
    <div class="chip-row" id="sp-topic">${Object.entries(sp.topics).map(([k, t]) => `<button data-v="${k}" class="${f.topic === k ? 'on' : ''}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>
    <span class="muted small">Priorität</span>
    <div class="chip-row" id="sp-prio">${Object.entries(sp.prios).map(([k, n]) => `<button data-v="${k}" class="${f.priority === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
    <input class="field" id="sp-subject" maxlength="80" placeholder="Kurzer Betreff (optional)">
    <textarea class="field" id="sp-text" maxlength="2000" placeholder="Was ist dein Anliegen? Beschreib es kurz – der Assistent fragt nach, was fehlt."></textarea>
    <div class="row"><button class="btn primary" id="sp-create">Ticket öffnen</button><span class="muted small">Das Ticket erscheint auch auf unserem Discord.</span></div>
  </div>`;
  $$('#sp-topic button').forEach((b) => (b.onclick = () => { f.topic = b.dataset.v; $$('#sp-topic button').forEach((x) => x.classList.toggle('on', x === b)); }));
  $$('#sp-prio button').forEach((b) => (b.onclick = () => { f.priority = b.dataset.v; $$('#sp-prio button').forEach((x) => x.classList.toggle('on', x === b)); }));
  $('#sp-create').onclick = () => guard(async () => {
    if (!f.topic) throw new Error('Bitte ein Thema wählen');
    const r = await api.granit('POST', '/api/tickets', { topic: f.topic, priority: f.priority, subject: $('#sp-subject').value.trim(), text: $('#sp-text').value.trim() });
    sp.form = null;
    toast(`Ticket #${r.ticket.number} geöffnet`);
    await loadTickets(true);
    openTicket(r.ticket.id);
  });
}
async function openTicket(id) {
  sp.sel = id; sp.form = null;
  renderTicketList();
  await guard(async () => { const r = await api.granit('GET', '/api/tickets/' + id); sp.ticket = r.ticket; });
  renderTicket(true);
}
function renderTicket(stick) {
  const t = sp.ticket;
  if (!t) return;
  spMarkSeen(t);
  const box = $('#sp-msgs');
  const atBottom = stick || !box || box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const draft = $('#sp-input') ? $('#sp-input').value : '';
  $('#sp-main').innerHTML = `<div class="sp-head"><div><b>#${t.number} ${esc(t.subject)}</b><div class="muted small"><span class="prio ${t.priority}">${esc(t.priorityName)}</span> ${esc(t.topicName)} · ${t.status === 'closed' ? 'geschlossen' : 'offen'}${t.claimedBy ? ' · betreut von ' + esc(t.claimedBy) : ''}</div></div>
    <div class="row"><button class="btn small" id="sp-toggle">${t.status === 'closed' ? 'Wieder öffnen' : 'Schließen'}</button>${sp.team ? '<button class="btn small ghost danger" id="sp-del" title="Ticket endgültig löschen">🗑️ Löschen</button>' : ''}</div></div>
    ${t.summary ? `<div class="sp-sum"><b>Zusammenfassung</b>\n${esc(t.summary)}</div>` : ''}
    <div class="sp-msgs" id="sp-msgs">${t.messages.map((m) => m.kind === 'system' ? `<div class="sp-msg system">${esc(m.text)}</div>`
      : `<div class="sp-msg ${m.mine ? 'mine' : ''} ${m.kind}"><div class="who"><b>${esc(m.name)}</b>${m.kind === 'bot' ? ' · Assistent' : m.kind === 'team' ? ' · Team' : ''} · ${chatTime(m.at)}</div><div class="bub">${esc(m.text)}</div></div>`).join('')}</div>
    <form class="chat-form" id="sp-form"><input class="field grow" id="sp-input" maxlength="2000" placeholder="${t.status === 'closed' ? 'Ticket ist geschlossen' : 'Antworten …'}" ${t.status === 'closed' ? 'disabled' : ''} autocomplete="off"><button class="btn primary" type="submit" ${t.status === 'closed' ? 'disabled' : ''}>Senden</button></form>`;
  $('#sp-input').value = draft;
  const nb = $('#sp-msgs');
  if (atBottom) nb.scrollTop = nb.scrollHeight;
  $('#sp-toggle').onclick = () => guard(async () => { const r = await api.granit('POST', `/api/tickets/${t.id}/${t.status === 'closed' ? 'reopen' : 'close'}`); sp.ticket = r.ticket; renderTicket(); loadTickets(true); });
  if ($('#sp-del')) $('#sp-del').onclick = () => guard(async () => {
    if (!(await ask(`Ticket #${t.number} endgültig löschen? Der Verlauf ist danach weg (auch auf Discord).`, 'Löschen', 'Ticket löschen'))) return;
    await api.granit('POST', `/api/tickets/${t.id}/delete`);
    sp.sel = null; sp.ticket = null;
    toast('Ticket gelöscht');
    $('#sp-main').innerHTML = '<p class="muted" style="padding:20px">Ticket gelöscht.</p>';
    loadTickets();
  });
  $('#sp-form').onsubmit = (e) => { e.preventDefault(); const text = $('#sp-input').value.trim(); if (!text) return; guard(async () => { const r = await api.granit('POST', `/api/tickets/${t.id}/message`, { text }); $('#sp-input').value = ''; sp.ticket = r.ticket; renderTicket(true); }); };
}
$('#sp-new').onclick = () => { sp.form = null; renderNewTicket(); renderTicketList(); };
$('#sp-all').onchange = () => loadTickets();
setInterval(async () => {
  if ($('#page-support').classList.contains('active') && sp.sel) {
    try { const r = await api.granit('GET', '/api/tickets/' + sp.sel); if (!sp.ticket || r.ticket.rev !== sp.ticket.rev) { sp.ticket = r.ticket; renderTicket(); } } catch { /* egal */ }
  }
}, 4000);
setInterval(() => loadTickets(true), 30000);
setTimeout(() => { loadTickets(true); loadExt(); }, 2500);

// ---------------- Plüschis ----------------
let plData = null, plWork = [];
async function loadPlush() {
  try { plData = await api.granit('GET', '/api/plushes'); } catch (e) { $('#pl-slots-list').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  plWork = plData.plushes.map((p) => ({ ...p }));
  renderPlush();
}
function renderPlush() {
  const d = plData;
  const beltId = d.belt && (d.belt.id || d.belt);
  $('#pl-coins').textContent = `● ${fmtNum(d.coins)} Coins`;
  $('#pl-slots').textContent = `${plWork.length}/${d.slots}${d.vip ? '' : ' · mit VIP 3 gleichzeitig'}`;
  const owned = d.styles.filter((s) => s.owned);
  $('#pl-slots-list').innerHTML = plWork.map((p, i) => `<div class="pl-slot">
    <img src="https://mc-heads.net/body/${encodeURIComponent(p.skin || 'MHF_Steve')}/64" alt="">
    <div class="pf">
      <input class="field" data-pi="${i}" data-k="skin" value="${esc(p.skin || '')}" maxlength="16" placeholder="Minecraft-Name (Skin)">
      <select class="field" data-pi="${i}" data-k="style">${owned.map((s) => `<option value="${s.id}" ${s.id === p.style ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
      <select class="field" data-pi="${i}" data-k="pos">${Object.entries(d.positions).map(([k, n]) => `<option value="${k}" ${k === p.pos ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <label class="pl-sit"><input type="checkbox" data-psit="${i}" ${p.sit ? 'checked' : ''}> Sitzt</label>
      <button class="btn small ghost danger" data-prm="${i}">Entfernen</button>
    </div></div>`).join('') || '<p class="muted">Noch kein Plüschi. Klick auf „Plüschi hinzufügen“.</p>';
  $$('#pl-slots-list [data-pi]').forEach((el) => (el.onchange = () => {
    plWork[el.dataset.pi][el.dataset.k] = el.value.trim();
    if (el.dataset.k === 'skin') renderPlush();
  }));
  $$('#pl-slots-list [data-psit]').forEach((el) => (el.onchange = () => { plWork[el.dataset.psit].sit = el.checked; }));
  $$('#pl-slots-list [data-prm]').forEach((b) => (b.onclick = () => { plWork.splice(Number(b.dataset.prm), 1); renderPlush(); }));
  $('#pl-add').disabled = plWork.length >= d.slots;
  $('#pl-styles').innerHTML = d.styles.map((s) => `<div class="pl-style"><b>${esc(s.name)}</b>
    <span class="muted small">${s.price ? `● ${fmtNum(s.price)}` : 'Gratis'}</span>
    ${s.owned ? '<span class="tag acc">Gehört dir</span>' : `<button class="btn small primary" data-pbuy="${s.id}">Kaufen</button>`}</div>`).join('');
  $('#pl-belts').innerHTML = (d.belts || []).map((it) => `<div class="pl-style ${beltId === it.id ? 'on' : ''}"><b>${esc(it.name)}${it.id === 'neon_sword' ? ' <span class="beta-chip" style="background:#1e1433;color:#00e5ff">Neon</span>' : ''}</b>
    <span class="muted small">${it.price ? `● ${fmtNum(it.price)}` : 'Gratis'}</span>
    ${!it.owned ? `<button class="btn small primary" data-bbuy="${it.id}">Kaufen</button>` : beltId === it.id ? '<button class="btn small" data-bset="">Ablegen</button>' : `<button class="btn small" data-bset="${it.id}">Anlegen</button>`}</div>`).join('');
  const bc = $('#pl-belt-custom');
  if (bc) {
    bc.classList.toggle('hidden', !beltId);
    if (beltId) {
      const cur = (d.belt && d.belt.color) || '';
      const presets = ['#00E5FF', '#B14CFF', '#FF2E63', '#39FF14', '#FFD60A', '#FF7A00', '#FFFFFF', '#3D5AFE'];
      bc.innerHTML = `<b>Anpassen: ${esc((d.belts.find((x) => x.id === beltId) || {}).name || '')}</b>
        <div class="pl-bc-row"><span class="muted small">Farbe</span>
          <button class="pl-sw ${!cur ? 'on' : ''}" data-bcol="" title="Original">✕</button>
          ${presets.map((c) => `<button class="pl-sw ${cur.toUpperCase() === c ? 'on' : ''}" data-bcol="${c}" style="background:${c}" title="${c}"></button>`).join('')}
          <input type="color" id="pl-bc-pick" value="${cur || '#00e5ff'}" title="Eigene Farbe"></div>
        <div class="pl-bc-row"><span class="muted small">Position</span>
          ${Object.entries(d.beltPositions || { left: 'Linke Hüfte', right: 'Rechte Hüfte', back: 'Rücken' }).map(([k, n]) => `<button class="btn small ${((d.belt && d.belt.pos) || 'left') === k ? 'primary' : ''}" data-bpos="${k}">${esc(n)}</button>`).join('')}</div>`;
      const setB = (body, msg) => guard(async () => { plData = await api.granit('POST', '/api/belt/set', body); toast(msg); renderPlush(); });
      $$('#pl-belt-custom [data-bcol]').forEach((b) => (b.onclick = () => setB({ color: b.dataset.bcol || null }, 'Farbe gespeichert')));
      $('#pl-bc-pick').onchange = (e) => setB({ color: e.target.value }, 'Farbe gespeichert');
      $$('#pl-belt-custom [data-bpos]').forEach((b) => (b.onclick = () => setB({ pos: b.dataset.bpos }, 'Position gespeichert')));
    }
  }
  $$('#pl-belts [data-bbuy]').forEach((b) => (b.onclick = () => guard(async () => {
    const it = d.belts.find((x) => x.id === b.dataset.bbuy);
    if (!(await ask(`${it.name} für ${fmtNum(it.price)} Coins kaufen?`, 'Kaufen', 'Gürtel-Item kaufen'))) return;
    plData = await api.granit('POST', '/api/belt/buy', { item: it.id });
    toast(`${it.name} gekauft und angelegt`);
    renderPlush();
  })));
  $$('#pl-belts [data-bset]').forEach((b) => (b.onclick = () => guard(async () => {
    plData = await api.granit('POST', '/api/belt/set', { item: b.dataset.bset || null });
    toast(b.dataset.bset ? 'Angelegt' : 'Abgelegt');
    renderPlush();
  })));
  $$('#pl-styles [data-pbuy]').forEach((b) => (b.onclick = () => guard(async () => {
    const st = d.styles.find((x) => x.id === b.dataset.pbuy);
    if (!(await ask(`${st.name} für ${fmtNum(st.price)} Coins kaufen?`, 'Kaufen', 'Plüschi kaufen'))) return;
    plData = await api.granit('POST', '/api/plushes/buy', { style: st.id });
    toast(`${st.name} gekauft`);
    renderPlush();
  })));
}
$('#pl-add').onclick = () => {
  if (!plData || plWork.length >= plData.slots) return;
  const free = Object.keys(plData.positions).find((k) => !plWork.some((p) => p.pos === k)) || 'shoulder';
  plWork.push({ style: 'classic', skin: (state.account && state.account.name) || '', pos: free, sit: free === 'shoulder' || free === 'head' });
  renderPlush();
};
$('#pl-save').onclick = () => guard(async () => {
  plData = await api.granit('POST', '/api/plushes/set', { plushes: plWork });
  plWork = plData.plushes.map((p) => ({ ...p }));
  renderPlush();
  toast('Plüschis gespeichert – im Spiel in ein paar Sekunden sichtbar');
});

// ---------------- Spenden ----------------
let dnData = null;
async function loadDonate() {
  try { dnData = await api.granit('GET', '/api/donate'); } catch { dnData = { url: null, supporters: [] }; }
  $('#dn-go').classList.toggle('hidden', !dnData.url);
  $('#dn-none').classList.toggle('hidden', !!dnData.url);
  $('#dn-none').textContent = 'Der Spenden-Link ist noch nicht eingerichtet.';
  if (dnData.text) $('#dn-text').textContent = dnData.text;
  $('#dn-list').innerHTML = (dnData.supporters || []).map((n) => `<span><img src="https://mc-heads.net/avatar/${encodeURIComponent(n)}/18" alt="">${esc(n)}</span>`).join('') || '<span class="muted small">Sei der Erste! ♥</span>';
  const admin = teamMe && (teamMe.role === 'owner' || teamMe.role === 'admin');
  $('#dn-admin').classList.toggle('hidden', !admin);
  if (admin) { $('#dn-url').value = dnData.url || ''; $('#dn-msg').value = dnData.text || ''; }
}
$('#dn-go').onclick = () => { if (dnData && dnData.url) api.openUrl(dnData.url); };
$('#dn-save').onclick = () => guard(async () => {
  await api.team('POST', '/api/admin/donate', { url: $('#dn-url').value.trim(), text: $('#dn-msg').value.trim() });
  toast('Spenden-Link gespeichert');
  loadDonate();
});

// ---------------- Party-Lobby (wie Fortnite) ----------------
const lb = { data: null, slots: [], lastDest: null, lastChat: 0, friends: [], busy: false, firstLoad: true };
const LB_SLOTS = 5;
async function lbLoad() {
  if (lb.busy) return;
  lb.busy = true;
  try {
    const d = await api.granit('GET', '/api/party');
    lb.data = d;
    lbBadge();
    lbCheckDest();
    if ($('#page-home').classList.contains('active')) lbRender();
  } catch { /* offline */ } finally { lb.busy = false; }
}
function lbBadge() {
  const n = lb.data ? lb.data.invites.length : 0;
  const b = $('#party-badge');
  if (b) { b.textContent = n; b.classList.toggle('hidden', !n); }
  const hb = $('#home-party-badge'); if (hb) { hb.textContent = n; hb.classList.toggle('hidden', !n); }
  if (n && lb.lastInv !== lb.data.invites.map((x) => x.pid).join()) {
    lb.lastInv = lb.data.invites.map((x) => x.pid).join();
    if (!$('#page-home').classList.contains('active')) toast(`🎉 ${lb.data.invites[0].fromName} lädt dich in die Party ein – öffne „Spielen & Lobby“`, false, 8000);
  }
}
async function lbCheckDest() {
  const pt = lb.data && lb.data.party;
  const dest = pt && pt.dest;
  if (!dest) return;
  const key = pt.id + ':' + dest.seq;
  if (lb.firstLoad) { lb.lastDest = key; lb.firstLoad = false; return; } // alte Ziele beim Start nicht nochmal anbieten
  if (lb.lastDest === key) return;
  lb.lastDest = key;
  if (pt.isLeader || Date.now() - dest.at > 2 * 60 * 1000) return;
  const what = dest.kind === 'world' ? `die Welt „${dest.name}“` : `den Server ${dest.name}`;
  if (!(await ask(`${dest.leaderName} geht auf ${what}. Willst du mitkommen?`, 'Mitkommen', 'Party'))) return;
  lbFollow(dest);
}
async function lbFollow(dest) {
  if (state.running) { toast(dest.kind === 'world' ? 'Minecraft läuft schon: ESC → Granit Client → Freunde → Welt beitreten' : `Minecraft läuft schon: verbinde dich im Spiel mit ${dest.address}`, false, 9000); return; }
  if (dest.kind === 'world') {
    try { await api.party.joinFile(selectedProfile().id, dest.host, dest.leaderName); } catch (e) { toast(errText(e), true); return; }
    toast(`Starte Minecraft – du trittst automatisch der Welt von ${dest.leaderName} bei …`, false, 7000);
    play();
  } else play({ name: dest.name || dest.address, address: dest.address });
}

function lbRender() {
  const d = lb.data;
  if (!d) { $('#lob-members').innerHTML = '<p class="muted">Lade …</p>'; return; }
  const pt = d.party;
  const me = state.account && state.account.uuid;
  // Einladungen
  $('#lob-invites').innerHTML = d.invites.map((x) => `<div class="lob-inv"><img src="https://mc-heads.net/avatar/${esc(x.from)}/28" alt=""><div class="grow"><b>${esc(x.fromName)}</b><span class="muted small">lädt dich ein · ${x.size} in der Party</span></div>
    <button class="btn small primary" data-lbacc="${esc(x.pid)}">Beitreten</button><button class="btn small ghost" data-lbdec="${esc(x.pid)}">✕</button></div>`).join('');
  $$('[data-lbacc]').forEach((b) => (b.onclick = () => lbPost('/api/party/accept', { pid: b.dataset.lbacc }, 'Du bist in der Party!')));
  $$('[data-lbdec]').forEach((b) => (b.onclick = () => lbPost('/api/party/decline', { pid: b.dataset.lbdec })));
  // Mitglieder
  const members = pt ? pt.members : [];
  $('#lob-count').textContent = pt ? `${members.length}/${pt.max}` : '';
  $('#lob-leave').classList.toggle('hidden', !pt);
  $('#lob-sub').textContent = pt ? (pt.isLeader ? 'Du leitest die Party.' : `Party von ${(members.find((m) => m.leader) || {}).name || '?'}`) : 'Lade Freunde ein und spielt zusammen.';
  $('#lob-members').innerHTML = members.map((m) => `<div class="lob-mem"><span class="dot ${m.presence === 'game' ? 'on' : m.online ? 'launcher' : ''}"></span><img src="https://mc-heads.net/avatar/${esc(m.uuid)}/24" alt="">
    <b class="grow">${m.leader ? '👑 ' : ''}${esc(m.name)}${m.me ? ' <span class="muted small">(du)</span>' : ''}</b>
    ${pt.isLeader && !m.me ? `<button class="btn small ghost" data-lbpro="${esc(m.uuid)}" title="Zum Leiter machen">👑</button><button class="btn small ghost danger" data-lbkick="${esc(m.uuid)}" title="Rauswerfen">✕</button>` : ''}</div>`).join('')
    || '<p class="muted small">Du bist in keiner Party. Lade jemanden ein – dann wird automatisch eine erstellt.</p>';
  $$('[data-lbkick]').forEach((b) => (b.onclick = () => lbPost('/api/party/kick', { uuid: b.dataset.lbkick })));
  $$('[data-lbpro]').forEach((b) => (b.onclick = () => lbPost('/api/party/promote', { uuid: b.dataset.lbpro })));
  // Freunde schnell einladen
  const inParty = new Set(members.map((m) => m.uuid));
  const fr = lb.friends.filter((f) => !inParty.has(f.uuid)).sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0)).slice(0, 12);
  $('#lob-friends').innerHTML = fr.length ? '<span class="muted small">Freunde:</span>' + fr.map((f) => `<button class="lob-fr ${f.online ? 'on' : ''}" data-lbinv="${esc(f.name)}" title="${f.online ? 'Online' : 'Offline'} – einladen"><img src="https://mc-heads.net/avatar/${esc(f.uuid)}/20" alt="">${esc(f.name)} <b>+</b></button>`).join('') : '';
  $$('[data-lbinv]').forEach((b) => (b.onclick = () => lbPost('/api/party/invite', { target: b.dataset.lbinv }, `${b.dataset.lbinv} eingeladen`)));
  // Leiter: Server
  $('#lob-play').classList.toggle('hidden', !(pt && pt.isLeader));
  const svs = (state.settings && state.settings.servers) || [];
  $('#lob-servers').innerHTML = svs.map((sv, i) => `<button class="lob-sv" data-lbsv="${i}"><b>${esc(sv.name)}</b><span class="muted small">${esc(sv.address)}</span></button>`).join('');
  $$('[data-lbsv]').forEach((b) => (b.onclick = () => lbGo(svs[Number(b.dataset.lbsv)])));
  // Ziel
  const dest = pt && pt.dest && Date.now() - pt.dest.at < 10 * 60 * 1000 ? pt.dest : null;
  $('#lob-dest').classList.toggle('hidden', !dest || pt.isLeader);
  if (dest && !pt.isLeader) {
    $('#lob-dest').innerHTML = `<span>📍 ${esc(dest.leaderName)} ist ${dest.kind === 'world' ? `in der Welt „${esc(dest.name)}“` : `auf ${esc(dest.name)}`}</span><button class="btn small primary" id="lob-follow">Mitkommen</button>`;
    $('#lob-follow').onclick = () => lbFollow(dest);
  }
  // Emotes
  $('#lob-emotes').innerHTML = pt ? d.emotes.map((e) => `<button class="lob-em" data-lbem="${esc(e.id)}" title="${esc(e.name)}"><img src="cosm/emote/${esc(e.id)}.png" alt="" onerror="this.remove()"><span>${esc(e.name)}</span></button>`).join('') : '';
  $$('[data-lbem]').forEach((b) => (b.onclick = () => lbPost('/api/party/emote', { id: b.dataset.lbem })));
  // Chat
  const box = $('#lob-chat');
  const chat = pt ? pt.chat : [];
  const lastId = chat.length ? chat[chat.length - 1].id : 0;
  if (box.dataset.pid !== (pt ? pt.id : '') || Number(box.dataset.last || 0) !== lastId) {
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = chat.map((c) => c.sys ? `<div class="lob-msg sys">${esc(c.text)}</div>` : `<div class="lob-msg ${c.from === me ? 'mine' : ''}"><b>${esc(c.name)}</b> ${esc(c.text)}</div>`).join('') || '<p class="muted small">Noch keine Nachrichten.</p>';
    box.dataset.pid = pt ? pt.id : ''; box.dataset.last = lastId;
    if (stick || true) box.scrollTop = box.scrollHeight;
  }
  $('#lob-chat-input').disabled = !pt;
  lbStage(members);
}

// 3D-Bühne: bis zu 5 Figuren nebeneinander, du in der Mitte
function lbStage(members) {
  const row = $('#lob-row');
  const meIdx = members.findIndex((m) => m.me);
  const ordered = [];
  if (meIdx >= 0) ordered.push(members[meIdx]);
  members.forEach((m, i) => { if (i !== meIdx) ordered.push(m); });
  if (!members.length && state.account) ordered.push({ uuid: state.account.uuid, name: state.account.name || 'Du', me: true, leader: false, cosmetics: wornCosmetics(false), emote: null });
  const shown = ordered.slice(0, LB_SLOTS);
  // Reihenfolge auf der Buehne: Mitte, links, rechts, weiter links, weiter rechts
  const place = [2, 1, 3, 0, 4];
  while (lb.slots.length < LB_SLOTS) {
    const el = document.createElement('div');
    el.className = 'lob-fig';
    el.innerHTML = '<canvas width="210" height="330"></canvas><div class="lob-tag"></div><div class="lob-emo"></div>';
    row.appendChild(el);
    lb.slots.push({ el, viewer: null, uuid: null, cos: '', emoteAt: 0, timer: null });
  }
  lb.slots.forEach((s, i) => {
    const m = shown[place.indexOf(i)];
    s.el.style.order = i;
    s.el.classList.toggle('empty', !m);
    if (!m) { s.el.querySelector('.lob-tag').innerHTML = ''; s.el.querySelector('.lob-emo').textContent = ''; return; }
    s.el.classList.toggle('center', i === 2);
    s.el.querySelector('.lob-tag').innerHTML = `${m.leader ? '<span class="crown">👑</span>' : ''}${esc(m.name)}`;
    if (!s.viewer && window.skinview3d) {
      s.viewer = makeViewer(s.el.querySelector('canvas'), 210, 330);
      if (s.viewer) { s.viewer.autoRotate = false; s.viewer.controls.enableRotate = true; s.viewer.zoom = 0.78; s.viewer.playerObject.rotation.y = [0.5, 0.25, 0, -0.25, -0.5][i]; }
    }
    if (!s.viewer) return;
    const cosKey = JSON.stringify(m.cosmetics || {});
    if (s.uuid !== m.uuid) { s.uuid = m.uuid; s.cos = ''; s.emoteAt = 0; lbLoadSkin(s, m); }
    if (s.cos !== cosKey) { s.cos = cosKey; lbDress(s.viewer, m.cosmetics || {}); }
    const e = m.emote;
    if (e && e.at !== s.emoteAt) { s.emoteAt = e.at; lbEmote(s, e.id); }
  });
  const more = ordered.length - shown.length;
  $('#lob-more').innerHTML = more > 0 ? ordered.slice(LB_SLOTS).map((m) => `<img src="https://mc-heads.net/avatar/${esc(m.uuid)}/26" title="${esc(m.name)}" alt="">`).join('') + `<span>+${more}</span>` : '';
}
async function lbLoadSkin(s, m) {
  const v = s.viewer;
  let sk = null;
  if (m.me && currentSkin) sk = currentSkin;
  else sk = await api.skin.of(m.uuid).catch(() => null);
  if (s.uuid !== m.uuid) return;
  try { await v.loadSkin(sk && sk.skin ? sk.skin : 'assets/novara-skin.png', { model: sk && sk.slim ? 'slim' : 'default' }); } catch { /* Standard-Skin bleibt */ }
}
async function lbDress(v, c) {
  try {
    if (c.cape) {
      const data = await api.cosmetics.cape(c.cape).catch(() => null);
      const frame = data ? await firstCapeFrame(data) : null;
      if (frame) await v.loadCape(frame); else v.resetCape();
    } else v.resetCape();
  } catch { /* egal */ }
  // Lobby-Figuren sind schmal: Haustier naeher ran, sonst wird es am Rand abgeschnitten
  if (window.Cosm3D) await Cosm3D.apply(v, c, { pet: { x: -9, y: -16, z: 3, scale: 0.8 } }).catch(() => {});
}
function lbEmote(s, id) {
  const v = s.viewer;
  if (!v || !window.Cosm3D) return;
  clearTimeout(s.timer);
  const info = window.GRANIT_EMOTES && window.GRANIT_EMOTES.ALL[id];
  Cosm3D.resetPose(v);
  const anim = Cosm3D.emoteAnimation(id);
  if (!anim) return;
  v.animation = anim;
  const tag = s.el.querySelector('.lob-emo');
  tag.textContent = info ? info.name : '';
  tag.classList.remove('pop'); void tag.offsetWidth; tag.classList.add('pop');
  const secs = info ? (info.loop ? 15 : info.seconds + 0.4) : 3;
  s.timer = setTimeout(() => { Cosm3D.resetPose(v); v.animation = new skinview3d.IdleAnimation(); tag.textContent = ''; }, secs * 1000);
}
async function lbPost(path, body, msg) {
  try {
    lb.data = await api.granit('POST', path, body || {});
    if (msg) toast(msg);
    lbBadge(); lbRender();
  } catch (e) { toast(errText(e), true); }
}
async function lbGo(sv) {
  if (!sv || !sv.address) return;
  await lbPost('/api/party/go', { address: sv.address, name: sv.name || sv.address });
  toast(`Deine Party wird zu ${sv.name || sv.address} eingeladen`);
  play(sv);
}
async function lbLoadFriends() {
  try { const r = await api.granit('GET', '/api/friends'); lb.friends = r.friends || []; } catch { /* egal */ }
}
$('#lob-invite-form').onsubmit = (e) => { e.preventDefault(); const t = $('#lob-invite').value.trim(); if (!t) return; $('#lob-invite').value = ''; lbPost('/api/party/invite', { target: t }, `${t} eingeladen`); };
$('#lob-go-form').onsubmit = (e) => { e.preventDefault(); const a = $('#lob-go-addr').value.trim(); if (!a) return; lbGo({ name: a, address: a }); };
$('#lob-chat-form').onsubmit = (e) => { e.preventDefault(); const t = $('#lob-chat-input').value.trim(); if (!t) return; $('#lob-chat-input').value = ''; lbPost('/api/party/chat', { text: t }); };
$('#lob-leave').onclick = () => guard(async () => { if (await ask('Party wirklich verlassen?', 'Verlassen', 'Party')) lbPost('/api/party/leave'); });
setInterval(() => { if ($('#page-home').classList.contains('active') || !document.hidden) lbLoad(); }, 2500);
setTimeout(lbLoad, 3000);


// ---- Notausgang: nichts darf den Launcher dauerhaft blockieren ----
// Escape schliesst offene Fenster/Overlays; beim Zurueckkehren ins Fenster werden haengende Overlays entfernt.
function closeOverlays() {
  let closed = false;
  document.querySelectorAll('.media-viewer, .daily-reward').forEach((el) => { el.remove(); closed = true; });
  if (!closed) {
    const open = [...document.querySelectorAll('.modal:not(.hidden)')].filter((mm) => mm.id !== 'ask-modal');
    const top = open[open.length - 1];
    if (top && $('#ask-modal').classList.contains('hidden')) { top.classList.add('hidden'); closed = true; }
  }
  return closed;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented) closeOverlays(); });
window.addEventListener('focus', () => {
  document.querySelectorAll('.daily-reward:not(.open)').forEach((el) => el.remove());
  document.body.style.pointerEvents = '';
});

// ---- Crash-Helfer ----
api.on('game:crash', async (c) => {
  const mods = c.mods && c.mods.length ? `\n\nBetroffen: ${c.mods.join(', ')}` : '';
  const det = c.details ? `\n\nLetzte Fehler:\n${c.details}` : '';
  const open = await ask(`${c.hint}${mods}${det}`, c.hasCrash ? 'Crash-Report öffnen' : 'Log öffnen', c.title);
  if (open) api.crashOpen(c.hasCrash ? 'crash' : 'log').catch(() => {});
});

// ---- Partner ----
let partners = null;
async function loadPartners() {
  try { partners = (await api.granit('GET', '/api/partners')).partners || []; } catch (e) { $('#pt-list').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (!teamMe) {
    try { const tr = await api.team('GET', '/api/admin/users'); teamMe = { role: tr.myRole, perms: tr.perms || [] }; } catch { /* kein Team */ }
  }
  renderPartners();
}
function renderPartners() {
  const admin = can('news');
  $('#pt-admin').classList.toggle('hidden', !admin);
  const list = partners || [];
  if (!list.length) { $('#pt-list').innerHTML = '<p class="muted">Noch keine Partner. Du willst Partner werden? Klick oben auf „Partner werden“.</p>'; return; }
  $('#pt-list').innerHTML = list.map((x) => `<div class="pt-card">
    ${admin ? `<button class="btn ghost small pt-del" data-ptdel="${esc(x.id)}" title="Entfernen">✕</button>` : ''}
    <div class="pt-top">${x.image ? `<img class="pt-logo" src="${esc(x.image)}" alt="" referrerpolicy="no-referrer">` : `<div class="pt-logo">${esc(x.name.charAt(0).toUpperCase())}</div>`}
      <div><span class="pt-kind">${esc(x.kind)}</span><b>${esc(x.name)}</b></div></div>
    ${x.desc ? `<p>${esc(x.desc)}</p>` : ''}
    ${x.code ? `<p>Code: <span class="pt-code">${esc(x.code)}</span></p>` : ''}
    <div class="pt-actions">
      ${x.ip ? `<button class="btn primary small" data-ptplay="${esc(x.ip)}" data-ptname="${esc(x.name)}">Beitreten</button><button class="btn small" data-ptcopy="${esc(x.ip)}">IP kopieren</button>` : ''}
      ${x.url ? `<button class="btn small" data-pturl="${esc(x.url)}">Öffnen</button>` : ''}
    </div></div>`).join('');
  $$('#pt-list [data-pturl]').forEach((b) => (b.onclick = () => api.openUrl(b.dataset.pturl)));
  $$('#pt-list [data-ptcopy]').forEach((b) => (b.onclick = () => { navigator.clipboard.writeText(b.dataset.ptcopy).catch(() => {}); toast('Kopiert: ' + b.dataset.ptcopy); }));
  $$('#pt-list [data-ptplay]').forEach((b) => (b.onclick = () => play({ address: b.dataset.ptplay, name: b.dataset.ptname })));
  $$('#pt-list [data-ptdel]').forEach((b) => (b.onclick = () => guard(async () => {
    if (!(await ask('Diesen Partner aus der Liste entfernen?', 'Entfernen', 'Partner entfernen?'))) return;
    partners = (await api.team('DELETE', '/api/admin/partners/' + b.dataset.ptdel)).partners; renderPartners(); toast('Partner entfernt');
  })));
}
$('#pt-add').onclick = () => guard(async () => {
  const v = (id) => $('#' + id).value.trim();
  const r = await api.team('POST', '/api/admin/partners', { name: v('pt-name'), kind: $('#pt-kind').value, ip: v('pt-ip'), url: v('pt-url'), image: v('pt-image'), code: v('pt-code'), desc: v('pt-desc') });
  partners = r.partners; ['pt-name', 'pt-ip', 'pt-url', 'pt-image', 'pt-code', 'pt-desc'].forEach((id) => { $('#' + id).value = ''; });
  renderPartners(); toast('Partner hinzugefügt');
});
$('#pt-become').onclick = () => { showPage('support'); toast('Schreib uns im Support kurz, wer du bist – dann melden wir uns.'); };

// ---- Spielen & Lobby: Tabs rechts ----
function homeTab(t) {
  $$('.htab').forEach((b) => b.classList.toggle('active', b.dataset.htab === t));
  $$('.htab-pane').forEach((p) => p.classList.toggle('hidden', p.dataset.hpane !== t));
}
$$('.htab').forEach((b) => (b.onclick = () => homeTab(b.dataset.htab)));
setTimeout(() => { try { lbLoadFriends().then(() => lbRender()).catch(() => {}); lbLoad(); } catch { /* egal */ } }, 1500);

// ---- Lokale Granit-Konten (nur Launcher) ----
let lcMode = 'register';
function updatePlayLocal() {
  const loc = !!(state.account && state.account.local) && !state.running;
  $('#play').classList.toggle('play-local', loc);
  if (loc) $('#play-label').textContent = 'NUR LAUNCHER';
  else if (!state.running && $('#play-label').textContent === 'NUR LAUNCHER') $('#play-label').textContent = 'SPIELEN';
}
function lcSetMode(m) {
  lcMode = m;
  $$('#lc-mode [data-lcm]').forEach((b) => b.classList.toggle('on', b.dataset.lcm === m));
  $('#lc-pw2-row').classList.toggle('hidden', m !== 'register');
  $('#lc-ok').textContent = m === 'register' ? 'Erstellen' : 'Anmelden';
  $('#lc-pw').autocomplete = m === 'register' ? 'new-password' : 'current-password';
}
function openLocalModal() {
  $('#account-menu').classList.add('hidden');
  ['lc-name', 'lc-pw', 'lc-pw2'].forEach((id) => { $('#' + id).value = ''; });
  lcSetMode('register');
  $('#local-modal').classList.remove('hidden');
  setTimeout(() => $('#lc-name').focus(), 50);
}
$$('#lc-mode [data-lcm]').forEach((b) => (b.onclick = () => lcSetMode(b.dataset.lcm)));
$('#lc-cancel').onclick = () => $('#local-modal').classList.add('hidden');
$('#lc-ok').onclick = () => guard(async () => {
  const name = $('#lc-name').value.trim().replace(/^~/, ''), pw = $('#lc-pw').value;
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('Name: 3–16 Zeichen, nur Buchstaben, Zahlen und _');
  if (pw.length < 8) throw new Error('Passwort: mindestens 8 Zeichen');
  if (lcMode === 'register' && pw !== $('#lc-pw2').value) throw new Error('Die Passwörter sind nicht gleich');
  const acc = await api.auth.local(lcMode, name, pw);
  $('#lc-pw').value = ''; $('#lc-pw2').value = '';
  $('#local-modal').classList.add('hidden');
  state.account = acc; ownCosmetics = null; granitData = null;
  await refreshAccounts(); loadSkin();
  toast(lcMode === 'register' ? `Willkommen, ${acc.name}! Chat, Freunde und Shop sind frei – Spielen geht nur mit Minecraft.` : `Angemeldet als ${acc.name}`);
});
$('#lc-pw2').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#lc-ok').click(); });
$('#lc-pw').addEventListener('keydown', (e) => { if (e.key === 'Enter' && lcMode === 'login') $('#lc-ok').click(); });
