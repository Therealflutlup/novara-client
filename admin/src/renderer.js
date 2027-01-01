'use strict';

const $ = (id) => document.getElementById(id);
const api = (m, p, b) => window.admin.api(m, p, b);

let users = [];
let current = null; // aktuell im Drawer geöffneter Nutzer

// ---------- Toasts ----------
function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  $('toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 250); }, 3200);
}

function setConn(state, text) {
  const el = $('connStatus');
  el.className = 'tb-status ' + (state || '');
  el.textContent = text;
}

// ---------- Ansichten ----------
document.querySelectorAll('.nav').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const v = btn.dataset.view;
    document.querySelectorAll('.view').forEach((s) => s.classList.add('hidden'));
    $('view-' + v).classList.remove('hidden');
    if (v === 'users') loadUsers();
    if (v === 'maint') loadMaint();
  });
});

// ---------- Fenster ----------
$('btnMin').addEventListener('click', () => window.admin.minimize());
$('btnClose').addEventListener('click', () => window.admin.close());

// ---------- Nutzer ----------
function roleBadge(u) {
  if (u.admin && (u.role === 'owner')) return '<span class="badge owner">Inhaber</span>';
  if (u.role && u.role !== 'none') return `<span class="badge ${u.role}">${roleName(u.role)}</span>`;
  return '';
}
function roleName(r) { return { owner: 'Inhaber', admin: 'Admin', mod: 'Moderator', supporter: 'Supporter' }[r] || r; }

function renderUsers() {
  const q = $('userSearch').value.trim().toLowerCase();
  const list = users.filter((u) => !q || (u.name || '').toLowerCase().includes(q));
  const box = $('userList');
  if (!list.length) { box.innerHTML = '<div class="empty">Keine Nutzer gefunden.</div>'; return; }
  box.innerHTML = '';
  for (const u of list) {
    const row = document.createElement('div');
    row.className = 'u';
    const badges = [roleBadge(u), u.banned ? '<span class="badge banned">gebannt</span>' : '', u.muted ? '<span class="badge muted">gemutet</span>' : ''].join('');
    row.innerHTML =
      `<span class="on ${u.online ? 'live' : ''}"></span>` +
      `<div class="ucol"><div class="uname">${esc(u.name)} ${badges}</div>` +
      `<div class="usub">${u.discord ? 'Discord: ' + esc(u.discord) : 'kein Discord'}</div></div>` +
      `<div class="ucoins"><b>${(u.coins ?? 0).toLocaleString('de-DE')}</b> Coins</div>`;
    row.addEventListener('click', () => openDrawer(u));
    box.appendChild(row);
  }
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

async function loadUsers() {
  const r = await api('GET', '/api/admin/users');
  if (r.status === 200 && r.data && r.data.users) {
    users = r.data.users;
    $('onlineCount').textContent = `${r.data.online ?? 0} online`;
    if (r.data.myRole) { $('meRole').innerHTML = 'Angemeldet als <b>' + roleName(r.data.myRole) + '</b>'; }
    setConn('ok', 'verbunden');
    renderUsers();
  } else {
    handleErr(r, 'Nutzer konnten nicht geladen werden');
    $('userList').innerHTML = '<div class="empty">Nicht verbunden – prüfe die Einstellungen.</div>';
  }
}

function handleErr(r, fallback) {
  if (r.status === 403) { setConn('err', 'kein Zugriff'); toast('Kein Zugriff – stimmt der Admin-Schlüssel?', 'err'); }
  else if (r.status === 0) { setConn('err', 'offline'); toast('Backend nicht erreichbar: ' + (r.error || ''), 'err'); }
  else { setConn('err', 'Fehler'); toast((r.data && r.data.error) || fallback, 'err'); }
}

$('userSearch').addEventListener('input', renderUsers);
$('reloadUsers').addEventListener('click', loadUsers);

// ---------- Drawer ----------
function openDrawer(u) {
  current = u;
  $('dName').textContent = u.name || '?';
  $('dUuid').textContent = u.uuid || '';
  const badges = [roleBadge(u), u.vip ? '<span class="badge supporter">VIP</span>' : '', u.banned ? '<span class="badge banned">gebannt</span>' : '', u.muted ? '<span class="badge muted">gemutet</span>' : '', u.online ? '<span class="badge admin">online</span>' : ''].filter(Boolean).join('');
  $('dBadges').innerHTML = badges || '<span class="muted">keine Abzeichen</span>';
  $('dRole').value = (u.role && u.role !== 'owner') ? u.role : 'none';
  $('dRole').disabled = u.role === 'owner';
  $('dCoinAmt').value = '';
  $('dBanReason').value = '';
  $('dTimeoutMin').value = '';
  $('drawer').classList.remove('hidden');
}
function closeDrawer() { $('drawer').classList.add('hidden'); current = null; }
$('drawerClose').addEventListener('click', closeDrawer);
$('drawerBg').addEventListener('click', closeDrawer);

async function act(method, path, body, okMsg) {
  const r = await api(method, path, body);
  if ((r.status === 200) && r.data && (r.data.ok || r.data.users || r.data.role !== undefined)) {
    toast(okMsg, 'ok');
    await loadUsers();
    const again = users.find((x) => x.uuid === (current && current.uuid));
    if (again) openDrawer(again); else closeDrawer();
    return true;
  }
  handleErr(r, 'Aktion fehlgeschlagen');
  return false;
}

$('dRoleSave').addEventListener('click', () => {
  if (!current) return;
  act('POST', '/api/admin/role', { target: current.uuid, role: $('dRole').value }, 'Rolle gesetzt.');
});
$('dCoinAdd').addEventListener('click', () => {
  if (!current) return;
  const n = Number($('dCoinAmt').value); if (!n) return toast('Anzahl eingeben', 'err');
  act('POST', '/api/admin/coins', { target: current.uuid, amount: n, mode: 'add' }, 'Coins hinzugefügt.');
});
$('dCoinSet').addEventListener('click', () => {
  if (!current) return;
  const n = Number($('dCoinAmt').value); if (isNaN(n)) return toast('Anzahl eingeben', 'err');
  act('POST', '/api/admin/coins', { target: current.uuid, amount: n, mode: 'set' }, 'Coins gesetzt.');
});
$('dBan').addEventListener('click', () => {
  if (!current) return;
  act('POST', '/api/admin/ban', { target: current.uuid, duration: $('dBanDur').value, reason: $('dBanReason').value }, current.name + ' gebannt.');
});
$('dUnban').addEventListener('click', () => { if (current) act('POST', '/api/admin/unban', { target: current.uuid }, 'Bann aufgehoben.'); });
$('dMute').addEventListener('click', () => {
  if (!current) return;
  act('POST', '/api/admin/mute', { target: current.uuid, duration: $('dBanDur').value, reason: $('dBanReason').value }, current.name + ' gemutet.');
});
$('dUnmute').addEventListener('click', () => { if (current) act('POST', '/api/admin/unmute', { target: current.uuid }, 'Mute aufgehoben.'); });
$('dTimeout').addEventListener('click', () => {
  if (!current) return;
  const m = Number($('dTimeoutMin').value); if (!m) return toast('Minuten eingeben', 'err');
  act('POST', '/api/admin/timeout', { target: current.uuid, minutes: m, reason: $('dBanReason').value }, 'Timeout gesetzt.');
});

// ---------- Wartung ----------
async function loadMaint() {
  const r = await api('GET', '/api/admin/maintenance');
  if (r.status === 200 && r.data) {
    const on = !!r.data.on;
    $('maintToggle').checked = on;
    $('maintMsg').value = r.data.message || '';
    const s = $('maintState'); s.textContent = on ? 'Wartungsmodus AKTIV' : 'Normalbetrieb'; s.className = 'maint-state ' + (on ? 'on' : 'off');
    $('maintAt').textContent = r.data.at ? 'Zuletzt geändert: ' + new Date(r.data.at).toLocaleString('de-DE') : '';
    setConn('ok', 'verbunden');
  } else handleErr(r, 'Wartungsstatus nicht ladbar');
}
$('maintSave').addEventListener('click', async () => {
  const r = await api('POST', '/api/admin/maintenance', { on: $('maintToggle').checked, message: $('maintMsg').value });
  if (r.status === 200 && r.data && r.data.ok) { toast('Wartungsmodus gespeichert.', 'ok'); loadMaint(); }
  else handleErr(r, 'Speichern fehlgeschlagen');
});

// ---------- Durchsage ----------
$('castSend').addEventListener('click', async () => {
  const text = $('castMsg').value.trim();
  if (!text) return toast('Text eingeben', 'err');
  const r = await api('POST', '/api/admin/broadcast', { text });
  if (r.status === 200 && r.data && r.data.ok) { toast('Durchsage gesendet.', 'ok'); $('castMsg').value = ''; }
  else handleErr(r, 'Durchsage fehlgeschlagen');
});

// ---------- Einstellungen ----------
async function initSettings() {
  const s = await window.admin.getSettings();
  $('setBackend').value = s.backend || '';
  if (s.hasKey) $('setKey').placeholder = '•••••••• (gespeichert)';
  return s;
}
$('setSave').addEventListener('click', async () => {
  const backend = $('setBackend').value.trim();
  const key = $('setKey').value;
  const next = { backend };
  if (key) next.key = key;
  await window.admin.saveSettings(next);
  $('setKey').value = '';
  toast('Gespeichert.', 'ok');
  loadUsers();
});
$('setTest').addEventListener('click', async () => {
  const backend = $('setBackend').value.trim();
  const key = $('setKey').value;
  const next = { backend };
  if (key) next.key = key;
  await window.admin.saveSettings(next);
  $('setKey').value = '';
  const r = await api('GET', '/api/admin/users');
  if (r.status === 200) { toast('Verbindung erfolgreich ✓', 'ok'); setConn('ok', 'verbunden'); }
  else handleErr(r, 'Test fehlgeschlagen');
});

// ---------- Start ----------
(async () => {
  const s = await initSettings();
  if (s.hasKey) loadUsers();
  else { setConn('err', 'kein Schlüssel'); document.querySelector('.nav[data-view="settings"]').click(); toast('Bitte Admin-Schlüssel eingeben.', 'err'); }
})();
