// Granit-Support-Tickets: im Launcher und auf Discord gleichzeitig (der Bot spiegelt jedes Ticket in einen Kanal).
'use strict';

const TOPICS = {
  tech: { name: 'Technische Probleme', emoji: '🛠️' },
  account: { name: 'Konto & Käufe', emoji: '🪙' },
  report: { name: 'Melden / Bann', emoji: '🚩' },
  other: { name: 'Bewerbung & Sonstiges', emoji: '💬' },
};
const PRIOS = { low: 'Niedrig', normal: 'Normal', high: 'Hoch', urgent: 'Dringend' };
const MAX_OPEN = 3;

function create(ctx) {
  const { data, save, send, readBody, auth, G, isBot } = ctx;
  if (!data.tickets || typeof data.tickets !== 'object') data.tickets = {};
  if (typeof data.ticketSeq !== 'number') data.ticketSeq = 0;
  if (typeof data.ticketEventSeq !== 'number') data.ticketEventSeq = 0;
  const T = data.tickets;
  const user = (id) => (id && data.users[id]) || null;
  const clean = (s, n) => String(s || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, n);
  const bump = (t) => { t.rev = ++data.ticketEventSeq; t.updatedAt = Date.now(); };

  function viewFor(t, viewer) {
    return {
      id: t.id, number: t.number, topic: t.topic, topicName: TOPICS[t.topic].name, priority: t.priority, priorityName: PRIOS[t.priority],
      subject: t.subject, status: t.status, createdAt: t.createdAt, updatedAt: t.updatedAt, source: t.source,
      owner: t.owner, ownerName: t.ownerName, summary: t.summary || null, claimedBy: t.claimedBy || null, rev: t.rev,
      messages: t.messages.map((m) => ({ id: m.id, kind: m.kind, name: m.name, text: m.text, at: m.at, mine: viewer ? m.uuid === viewer : undefined })),
    };
  }
  function addMsg(t, kind, name, text, extra) {
    const m = { id: t.messages.length + 1, kind, name: clean(name, 40) || '?', text: clean(text, 2000), at: Date.now(), ...extra };
    if (!m.text) return null;
    t.messages.push(m);
    if (t.messages.length > 400) t.messages.splice(0, t.messages.length - 400);
    bump(t);
    return m;
  }
  function newTicket({ owner, ownerName, discordId, topic, priority, subject, text, source }) {
    if (!TOPICS[topic]) throw new Error('Bitte ein Thema wählen');
    if (!PRIOS[priority]) priority = 'normal';
    const id = 't' + (++data.ticketSeq).toString().padStart(4, '0');
    const t = { id, number: data.ticketSeq, owner: owner || null, ownerName: ownerName || '?', discordId: discordId || null,
      topic, priority, subject: clean(subject, 80) || TOPICS[topic].name, status: 'open', source, createdAt: Date.now(), messages: [], channelId: null };
    T[id] = t;
    if (text) addMsg(t, 'user', t.ownerName, text, { uuid: owner, discordId });
    else bump(t);
    console.log(`[ticket] #${t.number} von ${t.ownerName} (${TOPICS[topic].name}, ${PRIOS[priority]}) über ${source}`);
    save();
    return t;
  }
  function deleteTicket(t, by) {
    t.status = 'deleted'; t.messages = []; t.summary = null; t.deletedBy = clean(by, 40) || null;
    bump(t); save();
    console.log(`[ticket] #${t.number} gelöscht von ${t.deletedBy || '?'}`);
  }
  const alive = (t) => t.status !== 'deleted';
  const discordOf = (id) => { const u = user(id); return u && u.discord ? u.discord.id : null; };
  const uuidOfDiscord = (did) => Object.keys(data.users).find((k) => data.users[k].discord && data.users[k].discord.id === did) || null;

  async function route(req, res, p) {
    const M = req.method;
    const url = new URL(req.url, 'http://x');

    // ---------- Launcher (Spieler) ----------
    if (p === '/api/tickets' || p.startsWith('/api/tickets/')) {
      const id = auth(req);
      if (!id || !user(id)) return send(res, 401, { error: 'Nicht angemeldet' }), true;
      const team = !!G.roleOf(id);
      const did = discordOf(id);
      const mineOf = (t) => t.owner === id || (did && t.discordId === did);
      // Team sieht ein Ticket erst, wenn die KI-Zusammenfassung da ist (spaetestens nach 10 Minuten, falls der Bot aus ist)
      const teamReady = (t) => !!t.summary || t.status !== 'open' || Date.now() - (t.createdAt || 0) > 10 * 60 * 1000;
      if (M === 'GET' && p === '/api/tickets') {
        const all = url.searchParams.get('all') === '1' && team;
        const list = Object.values(T).filter((t) => alive(t) && (mineOf(t) || (all && teamReady(t)))).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100)
          .map((t) => { const v = viewFor(t, id); v.messages = v.messages.slice(-1); return v; });
        return send(res, 200, { tickets: list, topics: TOPICS, priorities: PRIOS, team }), true;
      }
      if (M === 'POST' && p === '/api/tickets') {
        const b = await readBody(req).catch(() => ({}));
        const open = Object.values(T).filter((t) => mineOf(t) && t.status === 'open').length;
        if (open >= MAX_OPEN) return send(res, 400, { error: `Du hast schon ${MAX_OPEN} offene Tickets` }), true;
        if (!clean(b.text, 2000)) return send(res, 400, { error: 'Beschreib kurz dein Anliegen' }), true;
        try {
          const t = newTicket({ owner: id, ownerName: user(id).name, discordId: did, topic: b.topic, priority: b.priority, subject: b.subject, text: b.text, source: 'launcher' });
          return send(res, 200, { ticket: viewFor(t, id) }), true;
        } catch (e) { return send(res, 400, { error: e.message }), true; }
      }
      const m = /^\/api\/tickets\/(t\d{4,})(\/(message|close|reopen|delete))?$/.exec(p);
      if (!m || !T[m[1]] || !alive(T[m[1]])) return send(res, 404, { error: 'Ticket nicht gefunden' }), true;
      const t = T[m[1]];
      if (!mineOf(t) && !team) return send(res, 403, { error: 'Nicht dein Ticket' }), true;
      if (!mineOf(t) && !teamReady(t)) return send(res, 404, { error: 'Ticket nicht gefunden' }), true;
      if (M === 'GET' && !m[2]) return send(res, 200, { ticket: viewFor(t, id) }), true;
      if (M === 'POST' && m[3] === 'message') {
        const b = await readBody(req).catch(() => ({}));
        if (t.status === 'closed') return send(res, 400, { error: 'Das Ticket ist geschlossen' }), true;
        const msg = addMsg(t, mineOf(t) ? 'user' : 'team', user(id).name, b.text, { uuid: id });
        if (!msg) return send(res, 400, { error: 'Leere Nachricht' }), true;
        save();
        return send(res, 200, { ticket: viewFor(t, id) }), true;
      }
      if (M === 'POST' && m[3] === 'delete') {
        if (!team) return send(res, 403, { error: 'Nur das Team kann Tickets löschen' }), true;
        deleteTicket(t, user(id).name);
        return send(res, 200, { ok: true }), true;
      }
      if (M === 'POST' && (m[3] === 'close' || m[3] === 'reopen')) {
        t.status = m[3] === 'close' ? 'closed' : 'open';
        addMsg(t, 'system', 'Granit', `${user(id).name} hat das Ticket ${t.status === 'closed' ? 'geschlossen' : 'wieder geöffnet'}.`);
        save();
        return send(res, 200, { ticket: viewFor(t, id) }), true;
      }
      return send(res, 404, { error: 'Unbekannt' }), true;
    }

    // ---------- Discord-Bot: Granit-Konto zu einem Discord-Nutzer (/coins) ----------
    if (M === 'GET' && p === '/api/bot/user') {
      if (!isBot(req)) return send(res, 403, { error: 'Nur für den Bot' }), true;
      const uid = uuidOfDiscord(String(url.searchParams.get('discordId') || ''));
      const u = uid && user(uid);
      if (!u) return send(res, 200, { linked: false }), true;
      const info = G.publicInfo(uid) || {};
      return send(res, 200, { linked: true, uuid: uid, name: u.name, coins: u.coins || 0, vip: !!info.vip, role: info.roleName || null,
        supporter: !!u.supporter, playHours: Math.round(((u.playMs || 0) / 3600000) * 10) / 10, online: G.isOnline(uid) }), true;
    }

    // ---------- Discord-Bot ----------
    if (p.startsWith('/api/bot/tickets')) {
      if (!isBot(req)) return send(res, 403, { error: 'Nur für den Bot' }), true;
      if (M === 'GET' && p === '/api/bot/tickets') {
        const since = Number(url.searchParams.get('since') || 0);
        const list = Object.values(T).filter((t) => t.rev > since).sort((a, b) => a.rev - b.rev).slice(0, 50).map((t) => ({ ...viewFor(t), channelId: t.channelId, discordId: t.discordId, messages: t.messages }));
        return send(res, 200, { tickets: list, rev: data.ticketEventSeq, topics: TOPICS, priorities: PRIOS }), true;
      }
      const b = M === 'POST' ? await readBody(req).catch(() => ({})) : {};
      if (M === 'POST' && p === '/api/bot/tickets') {
        const owner = uuidOfDiscord(b.discordId);
        const open = Object.values(T).filter((t) => t.discordId === b.discordId && t.status === 'open').length;
        if (open >= MAX_OPEN) return send(res, 400, { error: `Du hast schon ${MAX_OPEN} offene Tickets` }), true;
        try {
          const t = newTicket({ owner, ownerName: owner ? user(owner).name : clean(b.discordName, 40), discordId: b.discordId, topic: b.topic, priority: b.priority, subject: b.subject, text: b.text, source: 'discord' });
          t.channelId = b.channelId || null;
          save();
          return send(res, 200, { ticket: { ...viewFor(t), channelId: t.channelId, discordId: t.discordId, messages: t.messages } }), true;
        } catch (e) { return send(res, 400, { error: e.message }), true; }
      }
      const m = /^\/api\/bot\/tickets\/(t\d{4,})\/(message|channel|summary|status|claim|delete)$/.exec(p);
      if (!m || !T[m[1]]) return send(res, 404, { error: 'Ticket nicht gefunden' }), true;
      const t = T[m[1]];
      if (m[2] === 'delete') { deleteTicket(t, b.name); return send(res, 200, { ok: true }), true; }
      if (t.status === 'deleted') return send(res, 404, { error: 'Ticket gelöscht' }), true;
      if (m[2] === 'channel') { t.channelId = String(b.channelId || '') || null; save(); return send(res, 200, { ok: true }), true; }
      if (m[2] === 'message') {
        const isOwner = b.discordId && t.discordId === b.discordId;
        const kind = b.kind === 'bot' ? 'bot' : isOwner ? 'user' : 'team';
        const msg = addMsg(t, kind, b.name, b.text, { discordId: b.discordId || null, discordMsg: b.discordMsg || null });
        save();
        return send(res, 200, { ok: !!msg, id: msg && msg.id, rev: t.rev }), true;
      }
      if (m[2] === 'summary') { t.summary = clean(b.summary, 1500); if (b.subject) t.subject = clean(b.subject, 80); bump(t); save(); return send(res, 200, { ok: true }), true; }
      if (m[2] === 'claim') { t.claimedBy = clean(b.name, 40) || null; addMsg(t, 'system', 'Granit', `${t.claimedBy} kümmert sich um das Ticket.`); save(); return send(res, 200, { ok: true }), true; }
      if (m[2] === 'status') {
        t.status = b.status === 'closed' ? 'closed' : 'open';
        addMsg(t, 'system', 'Granit', `${clean(b.name, 40) || 'Das Team'} hat das Ticket ${t.status === 'closed' ? 'geschlossen' : 'wieder geöffnet'}.`);
        save();
        return send(res, 200, { ok: true }), true;
      }
    }
    return false;
  }
  return { route, TOPICS, PRIOS };
}

module.exports = { create };
