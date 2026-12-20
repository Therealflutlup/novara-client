// Granit-App fuers Handy – Chat, Freunde, Shop, Tagesbelohnung, Support
'use strict';

// ------------------------------------------------------------ Grundlagen
const $ = (s) => document.querySelector(s);
const store = {
  get token() { try { return localStorage.getItem('granit-app-token'); } catch { return null; } },
  set token(v) { try { if (v) localStorage.setItem('granit-app-token', v); else localStorage.removeItem('granit-app-token'); } catch { /* privat */ } },
};

/** Element bauen: h('div', {class: 'x', onclick: fn}, 'Text', kind, ...) – Text wird nie als HTML gelesen. */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'src' && tag === 'img') { el.src = v; el.addEventListener('error', () => { el.style.visibility = 'hidden'; }); }
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v; // CSSOM statt Attribut (CSP)
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}

let toastTimer;
function toast(text, bad) {
  const t = $('#toast');
  t.textContent = text;
  t.className = bad ? 'bad' : '';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}

async function api(method, path, body, raw) {
  const headers = {};
  if (store.token) headers.Authorization = 'Bearer ' + store.token;
  let payload;
  if (raw) { headers['Content-Type'] = 'application/octet-stream'; payload = raw; }
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const r = await fetch(path, { method, headers, body: payload });
  if (r.status === 401 && store.token && !path.startsWith('/api/app/login')) { logout(true); throw new Error('Abgemeldet'); }
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('json')) { if (!r.ok) throw new Error('Fehler ' + r.status); return r.arrayBuffer(); }
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'Fehler ' + r.status);
  return j;
}

const avatar = (uuid, name) => {
  const img = h('img', { class: 'av', alt: '', loading: 'lazy', src: 'https://mc-heads.net/avatar/' + encodeURIComponent(uuid || name || 'steve') + '/80' });
  img.onerror = () => img.replaceWith(h('div', { class: 'av' }, (name || '?').slice(0, 1).toUpperCase()));
  return img;
};
const hm = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const day = (t) => new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
const ROLES = { owner: 'Inhaber', admin: 'Admin', mod: 'Mod', supporter: 'Support' };

// ------------------------------------------------------------ Anmelden
function showLogin() {
  $('#main').classList.add('hidden');
  $('#login').classList.remove('hidden');
  const m = /code=([A-Za-z0-9-]{8,9})/.exec(location.hash);
  if (m) $('#code').value = m[1].toUpperCase();
}

$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#login-err').textContent = '';
  const code = $('#code').value.trim();
  if (code.replace(/[^A-Za-z0-9]/g, '').length !== 8) { $('#login-err').textContent = 'Der Code hat 8 Zeichen'; return; }
  try {
    const ua = navigator.userAgent;
    const device = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android-Handy' : 'Browser';
    const r = await api('POST', '/api/app/login', { code, device });
    store.token = r.token;
    history.replaceState(null, '', '/app/');
    start();
  } catch (err) { $('#login-err').textContent = err.message; }
});

function logout(expired) {
  const t = store.token;
  store.token = null;
  if (t && !expired) fetch('/api/app/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + t } }).catch(() => {});
  stopPolling();
  showLogin();
  if (expired) $('#login-err').textContent = 'Bitte neu verbinden';
}

// ------------------------------------------------------------ Navigation
const state = { me: null, tab: 'chat', stack: [], conv: null, seq: 0, msgs: {}, friends: null, pending: null };

function setTitle(t, back) {
  $('#title').textContent = t;
  $('#back').classList.toggle('hidden', !back);
}
function view(...kids) { const v = $('#view'); v.replaceChildren(...kids); v.scrollTop = 0; return v; }

document.querySelectorAll('#tabs button').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
$('#back').addEventListener('click', () => { const f = state.stack.pop(); if (f) f(); });

function openTab(tab) {
  state.tab = tab;
  state.stack = [];
  state.conv = null;
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  ({ chat: chatList, friends: friendsTab, shop: shopTab, me: meTab })[tab]();
}

async function refreshMe() {
  try {
    state.me = await api('GET', '/api/me');
    $('#coins').textContent = '🪙 ' + state.me.coins;
    const fr = state.me.friendRequests || 0;
    $('#fr-badge').textContent = fr;
    $('#fr-badge').classList.toggle('hidden', !fr);
  } catch { /* still */ }
}

// ------------------------------------------------------------ Chat
async function chatList() {
  setTitle('Chat');
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const r = await api('GET', '/api/chat/conversations');
    if (state.tab !== 'chat' || state.conv) return;
    const rows = r.conversations.map((c) => {
      const last = c.last ? `${c.last.mine ? 'Du: ' : c.with === 'global' ? c.last.name + ': ' : ''}${c.last.media ? (c.last.media.type === 'clip' ? '[Clip] ' : '[Foto] ') : ''}${c.last.text || ''}` : (c.with === 'global' ? 'Alle Granit-Spieler' : 'Noch keine Nachrichten');
      return h('div', { class: 'row tap', onclick: () => openConv(c.with, c.name) },
        c.with === 'global' ? h('div', { class: 'av' }, 'G') : avatar(c.with, c.name),
        h('div', { class: 'mid' }, h('div', { class: 'name' }, c.name), h('div', { class: 'sub' }, last)),
        c.with === 'global' ? null : h('span', { class: 'dot' + (c.online ? ' on' : '') }));
    });
    v.replaceChildren(r.muted ? h('div', { class: 'card err' }, 'Du bist im Chat stummgeschaltet (' + r.muted + ')') : '', h('div', { class: 'list' }, rows));
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

async function openConv(id, name) {
  state.conv = id;
  state.stack.push(() => { state.conv = null; state.pending = null; chatList(); });
  setTitle(name, true);
  const msgs = h('div', { class: 'msgs' }, h('div', { class: 'empty' }, 'Lädt …'));
  const ta = h('textarea', { placeholder: id === 'global' ? 'Nachricht an alle …' : 'Nachricht …', maxlength: '240', rows: '1' });
  const file = h('input', { type: 'file', accept: 'image/*', class: 'hidden' });
  const pendBox = h('div', { class: 'pending hidden' });
  const sendBtn = h('button', { class: 'send', 'aria-label': 'Senden' }, '➤');
  const box = h('div', { class: 'chat' }, msgs, pendBox,
    h('div', { class: 'composer' }, h('button', { class: 'att', 'aria-label': 'Foto anhängen', onclick: () => file.click() }, '📷'), file, ta, sendBtn));
  view(box);
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); } });
  ta.addEventListener('input', () => { ta.style.height = '42px'; ta.style.height = Math.min(120, ta.scrollHeight) + 'px'; });
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try { state.pending = await loadPhoto(f); drawPending(pendBox); } catch { toast('Bild konnte nicht geladen werden', true); }
  });
  sendBtn.addEventListener('click', doSend);

  let busy = false;
  async function doSend() {
    const text = ta.value.trim();
    const p = state.pending;
    if ((!text && !p) || busy) return;
    busy = true; sendBtn.disabled = true;
    try {
      let media;
      if (p) {
        const up = await api('POST', '/api/chat/media', undefined, await packPhoto(p));
        media = up.id;
      }
      const r = await api('POST', '/api/chat/send', { to: id, text, media });
      ta.value = ''; ta.style.height = '42px';
      state.pending = null; drawPending(pendBox);
      addMsgs([r.message]);
    } catch (e) { toast(e.message, true); }
    busy = false; sendBtn.disabled = false;
  }

  try {
    const r = await api('GET', '/api/chat/history?with=' + encodeURIComponent(id));
    state.seq = Math.max(state.seq, r.seq || 0);
    state.msgs[id] = r.messages;
    renderMsgs();
  } catch (e) { msgs.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

function convOf(m) { return m.to === 'global' ? 'global' : m.mine ? m.to : m.from; }

function addMsgs(list) {
  let changed = false;
  for (const m of list) {
    const c = convOf(m);
    const arr = state.msgs[c] || (state.msgs[c] = []);
    if (arr.some((x) => x.id === m.id)) continue;
    arr.push(m);
    if (c === state.conv) changed = true;
  }
  if (changed) renderMsgs();
}

function renderMsgs() {
  const box = document.querySelector('.msgs');
  if (!box) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  const list = state.msgs[state.conv] || [];
  if (!list.length) { box.replaceChildren(h('div', { class: 'empty' }, 'Noch keine Nachrichten – schreib die erste!')); return; }
  box.replaceChildren(...list.map((m) => h('div', { class: 'msg' + (m.mine ? ' mine' : '') },
    h('div', { class: 'who' }, m.mine ? '' : m.name + ' ', m.role ? h('span', { class: 'role' }, ROLES[m.role] || m.role) : '', ' ' + hm(m.at)),
    m.media ? mediaEl(m.media) : null,
    m.text ? h('div', { class: 'bub' }, m.text) : null)));
  if (near || box.dataset.first !== '1') { box.scrollTop = box.scrollHeight; box.dataset.first = '1'; }
}

// ---- Fotos & Clips (Format GRM1 wie im Spiel) ----
const mediaCache = new Map();
async function loadMedia(id) {
  if (mediaCache.has(id)) return mediaCache.get(id);
  const p = api('GET', '/api/chat/media/' + id).then((buf) => {
    const b = new DataView(buf);
    const u8 = new Uint8Array(buf);
    if (buf.byteLength < 8 || String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'GRM1') throw new Error('Ungültig');
    const n = b.getUint16(4), fps = b.getUint16(6);
    const frames = [];
    let o = 8;
    for (let k = 0; k < n && k < 80; k++) {
      if (o + 4 > buf.byteLength) break;
      const len = b.getUint32(o); o += 4;
      if (len <= 0 || o + len > buf.byteLength) break;
      if (u8[o] === 0xff && u8[o + 1] === 0xd8) frames.push(URL.createObjectURL(new Blob([u8.subarray(o, o + len)], { type: 'image/jpeg' })));
      o += len;
    }
    return { fps: n > 1 ? fps : 0, frames };
  });
  mediaCache.set(id, p);
  p.catch(() => mediaCache.delete(id));
  return p;
}

function mediaEl(md) {
  const el = h('div', { class: 'media', style: `aspect-ratio:${Number(md.w) || 16}/${Number(md.h) || 9}` }, md.type === 'clip' ? h('span', { class: 'tag' }, '▶ Clip') : null);
  loadMedia(md.id).then((d) => {
    if (!d.frames.length) return;
    const img = h('img', { alt: '', src: d.frames[0] });
    el.prepend(img);
    if (d.frames.length > 1 && d.fps > 0) {
      let i = 0;
      const t = setInterval(() => { if (!img.isConnected) return clearInterval(t); i = (i + 1) % d.frames.length; img.src = d.frames[i]; }, 1000 / d.fps);
    }
    el.addEventListener('click', () => openViewer(d));
  }).catch(() => el.append(h('span', { class: 'tag' }, 'Nicht verfügbar')));
  return el;
}

function openViewer(d) {
  const img = h('img', { alt: '', src: d.frames[0] });
  let t = null;
  if (d.frames.length > 1 && d.fps > 0) { let i = 0; t = setInterval(() => { i = (i + 1) % d.frames.length; img.src = d.frames[i]; }, 1000 / d.fps); }
  const ov = h('div', { class: 'viewer', onclick: () => { if (t) clearInterval(t); ov.remove(); } }, img);
  document.body.append(ov);
}

// Foto vom Handy: verkleinern, Filter, als JPEG verpacken
const FILTERS = ['Normal', 'Schwarzweiß', 'Vintage'];
function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 1280 / img.naturalWidth, 1280 / img.naturalHeight);
      const c = document.createElement('canvas');
      c.width = Math.max(16, Math.round(img.naturalWidth * scale));
      c.height = Math.max(16, Math.round(img.naturalHeight * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve({ src: c, filter: 0 });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild')); };
    img.src = url;
  });
}

function filtered(p) {
  const c = document.createElement('canvas');
  c.width = p.src.width; c.height = p.src.height;
  const g = c.getContext('2d');
  g.drawImage(p.src, 0, 0);
  if (p.filter === 0) return c;
  const d = g.getImageData(0, 0, c.width, c.height);
  const a = d.data, cx = c.width / 2, cy = c.height / 2, maxD = Math.hypot(cx, cy);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4, r = a[i], gg = a[i + 1], b = a[i + 2];
    if (p.filter === 1) {
      const l = Math.max(0, Math.min(255, ((0.299 * r + 0.587 * gg + 0.114 * b) - 128) * 1.12 + 128));
      a[i] = a[i + 1] = a[i + 2] = l;
    } else {
      let sr = 0.393 * r + 0.769 * gg + 0.189 * b, sg = 0.349 * r + 0.686 * gg + 0.168 * b, sb = 0.272 * r + 0.534 * gg + 0.131 * b;
      sr = (sr * 0.85 + r * 0.15) * 0.88 + 18; sg = (sg * 0.85 + gg * 0.15) * 0.88 + 12; sb = (sb * 0.85 + b * 0.15) * 0.88 + 6;
      const v = 1 - 0.45 * Math.pow(Math.hypot(x - cx, y - cy) / maxD, 2.2);
      a[i] = Math.min(255, sr * v); a[i + 1] = Math.min(255, sg * v); a[i + 2] = Math.min(255, sb * v);
    }
  }
  g.putImageData(d, 0, 0);
  return c;
}

function drawPending(box) {
  const p = state.pending;
  box.classList.toggle('hidden', !p);
  if (!p) { box.replaceChildren(); return; }
  const prev = filtered(p);
  prev.addEventListener('click', () => openViewer({ frames: [prev.toDataURL('image/jpeg', 0.8)], fps: 0 }));
  box.replaceChildren(prev,
    h('div', { class: 'chips' }, FILTERS.map((f, i) => h('button', { class: 'chip' + (p.filter === i ? ' on' : ''), onclick: () => { p.filter = i; drawPending(box); } }, f))),
    h('button', { class: 'btn small danger', onclick: () => { state.pending = null; drawPending(box); } }, '✕'));
}

async function packPhoto(p) {
  const c = filtered(p);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
  const jpg = new Uint8Array(await blob.arrayBuffer());
  const out = new Uint8Array(12 + jpg.length);
  const dv = new DataView(out.buffer);
  out.set([71, 82, 77, 49]); // GRM1
  dv.setUint16(4, 1); dv.setUint16(6, 0); dv.setUint32(8, jpg.length);
  out.set(jpg, 12);
  return out;
}

// ---- Neue Nachrichten abholen ----
let pollTimer = null;
function startPolling() {
  stopPolling();
  const tick = async () => {
    if (document.hidden || !store.token) return;
    try {
      const r = await api('GET', '/api/chat/poll?since=' + state.seq);
      state.seq = Math.max(state.seq, r.seq || 0);
      if (r.removed && r.removed.length) for (const k of Object.keys(state.msgs)) state.msgs[k] = state.msgs[k].filter((m) => !r.removed.includes(m.id));
      if (r.messages.length) {
        addMsgs(r.messages);
        const other = r.messages.filter((m) => !m.mine && convOf(m) !== state.conv && m.to !== 'global');
        if (other.length) toast('💬 ' + other[other.length - 1].name + ': ' + (other[other.length - 1].text || '[Foto]'));
      }
    } catch { /* naechstes Mal */ }
  };
  pollTimer = setInterval(tick, 3000);
}
function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

// ------------------------------------------------------------ Freunde
async function friendsTab() {
  setTitle('Freunde');
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const r = await api('GET', '/api/friends');
    if (state.tab !== 'friends') return;
    const name = h('input', { placeholder: 'Minecraft-Name', autocapitalize: 'off', autocorrect: 'off' });
    const act = async (action, who) => { try { const x = await api('POST', '/api/friends/' + action, { name: who }); toast(x.status === 'sent' ? 'Anfrage an ' + x.name + ' geschickt' : x.status === 'friends' ? 'Du bist jetzt mit ' + x.name + ' befreundet' : 'Erledigt'); refreshMe(); friendsTab(); } catch (e) { toast(e.message, true); } };
    v.replaceChildren(
      h('div', { class: 'card' }, h('h3', {}, 'Freund hinzufügen'),
        h('form', { class: 'inline', onsubmit: (e) => { e.preventDefault(); if (name.value.trim()) act('add', name.value.trim()); } }, name, h('button', { class: 'btn primary' }, 'Senden'))),
      r.incoming.length ? h('div', { class: 'section' }, 'Anfragen') : '',
      ...r.incoming.map((f) => h('div', { class: 'row' }, avatar(f.uuid, f.name), h('div', { class: 'mid' }, h('div', { class: 'name' }, f.name)),
        h('button', { class: 'btn small primary', onclick: () => act('accept', f.name) }, 'Annehmen'), h('button', { class: 'btn small', onclick: () => act('decline', f.name) }, '✕'))),
      h('div', { class: 'section' }, `Freunde (${r.friends.length})`),
      r.friends.length ? '' : h('div', { class: 'empty' }, 'Noch keine Freunde – füg oben jemanden hinzu.'),
      ...r.friends.map((f) => h('div', { class: 'row tap', onclick: () => friendMenu(f) }, avatar(f.uuid, f.name),
        h('div', { class: 'mid' }, h('div', { class: 'name' }, f.name), h('div', { class: 'sub' }, f.status || '')), h('span', { class: 'dot' + (f.online ? ' on' : '') }))),
      r.outgoing.length ? h('div', { class: 'section' }, 'Gesendet') : '',
      ...r.outgoing.map((f) => h('div', { class: 'row' }, avatar(f.uuid, f.name), h('div', { class: 'mid' }, h('div', { class: 'name' }, f.name), h('div', { class: 'sub' }, 'Wartet auf Antwort')),
        h('button', { class: 'btn small', onclick: () => act('cancel', f.name) }, 'Zurückziehen'))));
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

function friendMenu(f) {
  state.stack.push(friendsTab);
  setTitle(f.name, true);
  view(h('div', { class: 'card' },
    h('div', { class: 'me-head' }, h('img', { alt: '', src: 'https://mc-heads.net/avatar/' + encodeURIComponent(f.uuid) + '/128' }),
      h('div', {}, h('h3', {}, f.name), h('div', { class: 'muted' }, f.status || ''))),
    h('p', {}, h('button', { class: 'btn primary', onclick: () => { openTab('chat'); openConv(f.uuid, f.name); } }, 'Nachricht schreiben')),
    h('button', { class: 'btn danger', onclick: async () => { if (!confirm(f.name + ' wirklich entfernen?')) return; try { await api('POST', '/api/friends/remove', { name: f.name }); toast('Entfernt'); state.stack = []; friendsTab(); } catch (e) { toast(e.message, true); } } }, 'Freund entfernen')));
}

// ------------------------------------------------------------ Shop
const SLOT = { capes: 'cape', hats: 'hat', wings: 'wings', pets: 'pet', auras: 'aura', trails: 'trail' };
let shopCat = 'capes';
async function shopTab() {
  setTitle('Shop');
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const r = await api('GET', '/api/shop');
    if (state.tab !== 'shop') return;
    $('#coins').textContent = '🪙 ' + r.coins;
    const cats = [...r.categories.filter((c) => c.items.length), { id: 'vip', name: 'VIP', items: [] }];
    if (!cats.some((c) => c.id === shopCat)) shopCat = cats[0].id;
    const cat = cats.find((c) => c.id === shopCat);
    const buy = async (category, item, label, price) => {
      if (!confirm(`${label} für ${price} Coins kaufen?`)) return;
      try { await api('POST', '/api/shop/buy', { category, id: item }); toast('Gekauft: ' + label); refreshMe(); shopTab(); } catch (e) { toast(e.message, true); }
    };
    const wear = async (category, item) => {
      try { await api('POST', '/api/cosmetics', { [SLOT[category]]: item }); toast(item ? 'Angelegt – im Spiel sofort sichtbar' : 'Abgelegt'); shopTab(); } catch (e) { toast(e.message, true); }
    };
    let body;
    if (shopCat === 'vip') {
      const vip = r.vip || {};
      body = h('div', {}, h('div', { class: 'card' }, h('h3', {}, 'Granit VIP'),
        h('p', { class: 'muted' }, vip.active ? (vip.lifetime ? 'Du hast VIP auf Lebenszeit 🎉' : 'Aktiv bis ' + new Date(vip.until).toLocaleDateString('de-DE')) : 'Doppelte Tagesbelohnung, mehr Coins fürs Spielen und VIP-Cosmetics.'),
        ...Object.entries(vip.prices || {}).map(([k, price]) => h('p', {}, h('button', { class: 'btn primary', disabled: vip.lifetime, onclick: () => buy('vip', k, k === 'lifetime' ? 'VIP für immer' : 'VIP für 30 Tage', price) }, `${k === 'lifetime' ? 'Für immer' : '30 Tage'} – 🪙 ${price}`)))));
    } else {
      body = h('div', { class: 'grid' }, cat.items.map((it) => {
        const lock = it.teamOnly ? 'Nur Team' : it.vipOnly && !it.owned ? 'Nur VIP' : null;
        const canWear = SLOT[cat.id] && it.owned;
        return h('div', { class: 'item' + (it.equipped ? ' eq' : '') },
          h('div', { class: 'nm' }, it.glyph ? it.glyph + ' ' : '', it.name),
          it.owned ? h('div', { class: 'lock' }, it.equipped ? '✓ Angelegt' : '✓ Gekauft') : h('div', { class: 'pr' }, '🪙 ' + it.price, it.basePrice > it.price ? h('s', {}, it.basePrice) : ''),
          lock && !it.owned ? h('div', { class: 'lock' }, lock) : null,
          canWear ? h('button', { class: 'btn small' + (it.equipped ? '' : ' primary'), onclick: () => wear(cat.id, it.equipped ? '' : it.id) }, it.equipped ? 'Ablegen' : 'Anlegen')
            : !it.owned && !lock ? h('button', { class: 'btn small primary', onclick: () => buy(cat.id, it.id, it.name, it.price) }, 'Kaufen') : null);
      }));
    }
    v.replaceChildren(h('div', { class: 'cats' }, cats.map((c) => h('button', { class: 'chip' + (c.id === shopCat ? ' on' : ''), onclick: () => { shopCat = c.id; shopTab(); } }, c.name))), body);
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

// ------------------------------------------------------------ Ich
async function meTab() {
  setTitle('Ich');
  await refreshMe();
  const m = state.me;
  if (!m || state.tab !== 'me') return;
  const d = m.daily || {};
  const days = h('div', { class: 'days' }, (d.plan || []).map((p) => h('div', { class: (p.day <= (d.claimedToday ? d.streak : d.nextDay - 1) ? 'done' : '') + (!d.claimedToday && p.day === d.nextDay ? ' next' : '') }, 'Tag ' + p.day, h('br'), '🪙' + p.coins)));
  const claim = h('button', { class: 'btn primary', disabled: d.claimedToday, onclick: async () => {
    try {
      const r = await api('POST', '/api/daily/claim');
      const txt = (r.items || []).map((x) => x.name || x.text || x).filter((x) => typeof x === 'string').join(', ');
      toast('🎁 ' + (txt || 'Belohnung abgeholt!'));
      meTab();
    } catch (e) { toast(e.message, true); }
  } }, d.claimedToday ? 'Heute schon abgeholt' : 'Tagesbelohnung abholen');
  view(
    h('div', { class: 'card' }, h('div', { class: 'me-head' }, h('img', { alt: '', src: 'https://mc-heads.net/avatar/' + encodeURIComponent(m.uuid) + '/128' }),
      h('div', {}, h('h3', {}, m.name), h('div', { class: 'muted' }, [m.roleName, m.vip && m.vip.active ? 'VIP' : null].filter(Boolean).join(' · ') || 'Granit-Spieler'), h('div', { class: 'coins' }, '🪙 ' + m.coins + ' Coins')))),
    h('div', { class: 'card' }, h('h3', {}, 'Tagesbelohnung'), h('div', { class: 'muted' }, 'Serie: ' + (d.streak || 0) + ' Tage'), days, claim),
    h('div', { class: 'list' },
      h('div', { class: 'row tap', onclick: leaderboard }, h('div', { class: 'av' }, '🏆'), h('div', { class: 'mid' }, h('div', { class: 'name' }, 'Bestenliste'), h('div', { class: 'sub' }, 'Coins, Spielzeit, Serien'))),
      packRow(),
      h('div', { class: 'row tap', onclick: tickets }, h('div', { class: 'av' }, '🎫'), h('div', { class: 'mid' }, h('div', { class: 'name' }, 'Support'), h('div', { class: 'sub' }, 'Tickets ansehen und schreiben'))),
      h('div', { class: 'row tap', onclick: () => { if (confirm('Dieses Handy abmelden?')) logout(); } }, h('div', { class: 'av' }, '↩'), h('div', { class: 'mid' }, h('div', { class: 'name' }, 'Abmelden')))),
    h('p', { class: 'muted', style: 'text-align:center;font-size:12px' }, 'Tipp: Über „Zum Startbildschirm hinzufügen“ wird Granit eine App.'));
}

// ---- Granit-Pack in Minecraft importieren (in der Granit-App direkt, im Browser als Download) ----
const native = {
  android: () => typeof window.GranitNative !== 'undefined',
  ios: () => !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.granit),
};
function importPack() {
  if (native.android()) window.GranitNative.importPack();
  else if (native.ios()) window.webkit.messageHandlers.granit.postMessage({ action: 'importPack' });
}
function packRow() {
  const inApp = native.android() || native.ios();
  const kids = [h('div', { class: 'av' }, '⛏'), h('div', { class: 'mid' }, h('div', { class: 'name' }, inApp ? 'Granit-Pack in Minecraft importieren' : 'Granit-Pack für Minecraft (Handy)'),
    h('div', { class: 'sub' }, inApp ? 'Antippen – Minecraft öffnet sich und importiert ihn' : 'Antippen → mit Minecraft öffnen → in der Welt aktivieren'))];
  if (inApp) return h('div', { class: 'row tap', onclick: importPack }, ...kids);
  return h('a', { class: 'row tap', href: '/app/Granit-Pack.mcaddon', download: 'Granit-Pack.mcaddon', style: 'color:inherit;text-decoration:none' }, ...kids);
}

async function leaderboard() {
  state.stack.push(meTab);
  setTitle('Bestenliste', true);
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const r = await api('GET', '/api/leaderboard');
    const show = (key, fmt) => {
      const b = r[key];
      v.replaceChildren(
        h('div', { class: 'cats' }, [['coins', 'Coins'], ['playtime', 'Spielzeit'], ['streak', 'Serie']].map(([k, n]) => h('button', { class: 'chip' + (k === key ? ' on' : ''), onclick: () => show(k, k === 'playtime' ? (x) => Math.round(x.playMs / 3600000) + ' h' : k === 'streak' ? (x) => x.streak + ' Tage' : (x) => '🪙 ' + x.coins) }, n))),
        h('div', { class: 'list' }, b.top.map((x) => h('div', { class: 'row' + (x.uuid === state.me.uuid ? ' eq' : '') }, h('div', { class: 'av' }, '#' + x.rank), avatar(x.uuid, x.name), h('div', { class: 'mid' }, h('div', { class: 'name' }, x.name)), h('div', { class: 'coins' }, fmt(x))))),
        b.me && b.me.rank > 25 ? h('div', { class: 'card' }, `Du bist auf Platz ${b.me.rank} von ${b.total}`) : '');
    };
    show('coins', (x) => '🪙 ' + x.coins);
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

async function tickets() {
  state.stack = [meTab];
  setTitle('Support', true);
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const r = await api('GET', '/api/tickets');
    const topic = h('select', {}, Object.entries(r.topics).map(([k, t]) => h('option', { value: k }, t.emoji + ' ' + t.name)));
    const subject = h('input', { placeholder: 'Betreff', maxlength: '80' });
    const text = h('textarea', { placeholder: 'Beschreib dein Anliegen …', rows: '4', maxlength: '2000' });
    v.replaceChildren(
      h('div', { class: 'card' }, h('h3', {}, 'Neues Ticket'),
        h('form', { onsubmit: async (e) => { e.preventDefault(); try { const x = await api('POST', '/api/tickets', { topic: topic.value, subject: subject.value, text: text.value, priority: 'normal' }); toast('Ticket #' + x.ticket.number + ' erstellt'); openTicket(x.ticket.id); } catch (err) { toast(err.message, true); } } },
          topic, h('div', { style: 'height:8px' }), subject, h('div', { style: 'height:8px' }), text, h('div', { style: 'height:8px' }), h('button', { class: 'btn primary' }, 'Absenden'))),
      h('div', { class: 'section' }, 'Deine Tickets'),
      r.tickets.length ? '' : h('div', { class: 'empty' }, 'Noch keine Tickets'),
      ...r.tickets.map((t) => h('div', { class: 'row tap', onclick: () => openTicket(t.id) }, h('div', { class: 'av' }, '#' + t.number),
        h('div', { class: 'mid' }, h('div', { class: 'name' }, t.subject || t.topicName), h('div', { class: 'sub' }, (t.messages[0] ? t.messages[0].text : '') )),
        h('span', { class: 'status ' + t.status }, t.status === 'open' ? 'Offen' : 'Zu'))));
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

async function openTicket(tid) {
  state.stack = [meTab, tickets];
  const v = view(h('div', { class: 'empty' }, 'Lädt …'));
  try {
    const { ticket: t } = await api('GET', '/api/tickets/' + tid);
    setTitle('Ticket #' + t.number, true);
    const reply = h('textarea', { placeholder: 'Antwort …', rows: '3', maxlength: '2000' });
    v.replaceChildren(h('div', { class: 'card' }, h('h3', {}, t.subject || t.topicName), h('div', { class: 'muted' }, t.topicName + ' · ' + day(t.createdAt)),
      ...t.messages.map((m) => h('div', { class: 'ticket-msg ' + m.kind }, m.kind === 'system' ? '' : h('div', { class: 'who' }, m.name + (m.kind === 'team' ? ' · Team' : '') + ' · ' + day(m.at) + ' ' + hm(m.at)), m.text)),
      t.status === 'open'
        ? h('form', { onsubmit: async (e) => { e.preventDefault(); try { await api('POST', '/api/tickets/' + tid + '/message', { text: reply.value }); openTicket(tid); } catch (err) { toast(err.message, true); } } }, reply, h('div', { style: 'height:8px' }), h('div', { class: 'inline' }, h('button', { class: 'btn primary' }, 'Antworten'), h('button', { type: 'button', class: 'btn', onclick: async () => { await api('POST', '/api/tickets/' + tid + '/close').catch(() => {}); openTicket(tid); } }, 'Schließen')))
        : h('button', { class: 'btn', onclick: async () => { await api('POST', '/api/tickets/' + tid + '/reopen').catch(() => {}); openTicket(tid); } }, 'Wieder öffnen')));
  } catch (e) { v.replaceChildren(h('div', { class: 'empty' }, e.message)); }
}

// ------------------------------------------------------------ Start
async function start() {
  if (!store.token) return showLogin();
  $('#login').classList.add('hidden');
  $('#main').classList.remove('hidden');
  await refreshMe();
  if (!state.me) return;
  try { const r = await api('GET', '/api/chat/poll?since=0'); state.seq = r.seq || 0; } catch { /* egal */ }
  startPolling();
  openTab('chat');
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && store.token) refreshMe(); });
start();
