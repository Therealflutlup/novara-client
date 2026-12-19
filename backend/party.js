// Party-Lobby (wie Fortnite): bis zu 16 Leute, Einladungen, Emotes, Chat, gemeinsam auf Server/Welten.
// Alles im Speicher – nach einem Neustart des Backends sind Partys weg (absichtlich, sind kurzlebig).
'use strict';
const crypto = require('crypto');

const MAX = 16;
const INVITE_MS = 5 * 60 * 1000;
const OFFLINE_KICK_MS = 3 * 60 * 1000;

function create(ctx) {
  const { data, send, readBody, auth, G, relay, EMOTES } = ctx;
  const parties = new Map();   // pid -> party
  const memberOf = new Map();  // uuid -> pid
  const invites = new Map();   // uuid -> [{ pid, from, at }]
  const user = (id) => (id && data.users[id]) || null;
  const nameOf = (id) => (user(id) && user(id).name) || '?';
  const now = () => Date.now();

  // Party-Mitglieder duerfen der Welt des Leiters beitreten, auch ohne Freundschaft
  if (relay && relay.setAllow) relay.setAllow((viewer, host) => { const pid = memberOf.get(viewer); return !!pid && pid === memberOf.get(host); });

  const partyOf = (id) => { const pid = memberOf.get(id); return pid ? parties.get(pid) : null; };
  function sys(pt, text) { pt.chat.push({ id: ++pt.msgSeq, sys: true, text, at: now() }); trim(pt); pt.rev++; }
  function trim(pt) { if (pt.chat.length > 80) pt.chat.splice(0, pt.chat.length - 80); }

  function newParty(leader) {
    const pt = { id: crypto.randomBytes(6).toString('hex'), leader, members: [leader], chat: [], msgSeq: 0, emotes: new Map(), dest: null, destSeq: 0, rev: 1, seen: { server: null, world: false }, created: now() };
    parties.set(pt.id, pt);
    memberOf.set(leader, pt.id);
    sys(pt, `${nameOf(leader)} hat die Party erstellt`);
    return pt;
  }
  function removeMember(pt, id, text) {
    pt.members = pt.members.filter((m) => m !== id);
    memberOf.delete(id);
    pt.emotes.delete(id);
    if (!pt.members.length) { parties.delete(pt.id); return; }
    if (pt.leader === id) { pt.leader = pt.members[0]; pt.seen = { server: null, world: false }; sys(pt, `${nameOf(pt.leader)} leitet jetzt die Party`); }
    if (text) sys(pt, text);
    pt.rev++;
  }
  function invitesFor(id) {
    const l = (invites.get(id) || []).filter((x) => now() - x.at < INVITE_MS && parties.has(x.pid));
    invites.set(id, l);
    return l;
  }

  function setDest(pt, dest) {
    pt.dest = { ...dest, seq: ++pt.destSeq, at: now(), leader: pt.leader, leaderName: nameOf(pt.leader) };
    sys(pt, dest.kind === 'world' ? `${nameOf(pt.leader)} hat eine Welt geöffnet: ${dest.name}` : `${nameOf(pt.leader)} geht auf ${dest.name || dest.address}`);
  }

  // Leiter beobachten: geht er auf einen Server oder gibt eine Welt frei, bekommt die Party eine Einladung
  setInterval(() => {
    for (const pt of parties.values()) {
      for (const m of [...pt.members]) {
        if (!G.isOnline(m) && now() - (pt.joinedAt && pt.joinedAt[m] || pt.created) > OFFLINE_KICK_MS) removeMember(pt, m, `${nameOf(m)} ist offline und hat die Party verlassen`);
      }
      if (!parties.has(pt.id)) continue;
      const srv = G.serverOf(pt.leader);
      const room = relay && relay.rooms ? relay.rooms.get(pt.leader) : null;
      const world = !!(room && !room.ws.closed);
      if (world && !pt.seen.world) setDest(pt, { kind: 'world', host: pt.leader, name: room.world || 'Welt' });
      else if (!world && srv && srv !== pt.seen.server && !/^(127\.|localhost|192\.168\.|10\.)/.test(srv)) setDest(pt, { kind: 'server', address: srv, name: srv });
      pt.seen = { server: srv, world };
    }
  }, 3000).unref();

  function view(pt, me) {
    const cutoff = now() - 30000;
    return {
      id: pt.id, leader: pt.leader, isLeader: pt.leader === me, max: MAX, rev: pt.rev,
      members: pt.members.map((m) => {
        const u = user(m) || {};
        const e = pt.emotes.get(m);
        return {
          uuid: m, name: u.name || '?', leader: m === pt.leader, me: m === me, online: G.isOnline(m), presence: G.presence ? G.presence(m) : null,
          emote: e && e.at > cutoff ? e : null,
          cosmetics: G.wearFilter(m, { cape: u.cape || null, hat: u.hat || null, wings: u.wings || null, pet: u.pet || null, aura: u.aura || null, trail: u.trail || null }),
          ...G.publicInfo(m),
        };
      }),
      chat: pt.chat.slice(-60),
      dest: pt.dest,
    };
  }
  function state(id) {
    const pt = partyOf(id);
    const u = user(id);
    return {
      party: pt ? view(pt, id) : null,
      invites: invitesFor(id).map((x) => ({ pid: x.pid, from: x.from, fromName: nameOf(x.from), size: (parties.get(x.pid) || { members: [] }).members.length, at: x.at })),
      emotes: (u && Array.isArray(u.emotes) ? u.emotes : ['wave']).map((e) => ({ id: e, name: (EMOTES.find((x) => x.id === e) || { name: e }).name })),
      max: MAX,
    };
  }

  async function route(req, res, p) {
    if (!p.startsWith('/api/party')) return false;
    const id = auth(req);
    if (!id) return send(res, 401, { error: 'Nicht angemeldet' }), true;
    const M = req.method;
    const ok = () => send(res, 200, state(id));
    const fail = (msg, code = 400) => send(res, code, { error: msg });
    if (M === 'GET' && p === '/api/party') return ok(), true;
    if (M !== 'POST') return false;
    const b = await readBody(req).catch(() => ({}));
    let pt = partyOf(id);

    if (p === '/api/party/create') {
      if (pt) return ok(), true;
      newParty(id);
      return ok(), true;
    }
    if (p === '/api/party/invite') {
      const tid = G.findUser(b.target);
      if (!tid) return fail('Spieler nicht gefunden – er muss den Granit Client schon einmal benutzt haben'), true;
      if (tid === id) return fail('Das bist du selbst'), true;
      if (!pt) pt = newParty(id);
      if (pt.members.includes(tid)) return fail('Ist schon in deiner Party'), true;
      if (pt.members.length >= MAX) return fail(`Die Party ist voll (${MAX})`), true;
      const me = user(id) || {};
      if (!(Array.isArray(me.friends) && me.friends.includes(tid)) && pt.leader !== id) return fail('Nur Freunde einladen (oder der Leiter lädt ein)'), true;
      const l = invitesFor(tid).filter((x) => x.pid !== pt.id);
      l.push({ pid: pt.id, from: id, at: now() });
      invites.set(tid, l);
      sys(pt, `${nameOf(id)} hat ${nameOf(tid)} eingeladen`);
      return ok(), true;
    }
    if (p === '/api/party/accept') {
      const inv = invitesFor(id).find((x) => x.pid === String(b.pid || ''));
      const target = inv && parties.get(inv.pid);
      if (!target) return fail('Die Einladung ist abgelaufen'), true;
      if (target.members.length >= MAX) return fail('Die Party ist voll'), true;
      if (pt && pt.id !== target.id) removeMember(pt, id, `${nameOf(id)} hat die Party verlassen`);
      if (!target.members.includes(id)) target.members.push(id);
      target.joinedAt = target.joinedAt || {}; target.joinedAt[id] = now();
      memberOf.set(id, target.id);
      invites.set(id, invitesFor(id).filter((x) => x.pid !== target.id));
      sys(target, `${nameOf(id)} ist der Party beigetreten`);
      return ok(), true;
    }
    if (p === '/api/party/decline') {
      invites.set(id, invitesFor(id).filter((x) => x.pid !== String(b.pid || '')));
      return ok(), true;
    }
    if (!pt) return fail('Du bist in keiner Party'), true;
    const leader = pt.leader === id;

    if (p === '/api/party/leave') { removeMember(pt, id, `${nameOf(id)} hat die Party verlassen`); return ok(), true; }
    if (p === '/api/party/kick') {
      if (!leader) return fail('Nur der Leiter kann rauswerfen', 403), true;
      const t = String(b.uuid || '');
      if (!pt.members.includes(t) || t === id) return fail('Nicht in der Party'), true;
      removeMember(pt, t, `${nameOf(t)} wurde aus der Party geworfen`);
      return ok(), true;
    }
    if (p === '/api/party/promote') {
      if (!leader) return fail('Nur der Leiter kann das', 403), true;
      const t = String(b.uuid || '');
      if (!pt.members.includes(t)) return fail('Nicht in der Party'), true;
      pt.leader = t; pt.seen = { server: G.serverOf(t), world: !!(relay && relay.rooms && relay.rooms.get(t)) };
      sys(pt, `${nameOf(t)} leitet jetzt die Party`);
      return ok(), true;
    }
    if (p === '/api/party/emote') {
      const e = String(b.id || '');
      const u = user(id) || {};
      if (!(u.emotes || ['wave']).includes(e)) return fail('Dieses Emote hast du nicht'), true;
      pt.emotes.set(id, { id: e, at: now() });
      pt.rev++;
      return ok(), true;
    }
    if (p === '/api/party/chat') {
      const text = String(b.text || '').replace(/\s+/g, ' ').trim().slice(0, 200);
      if (!text) return fail('Leere Nachricht'), true;
      const u = user(id) || {};
      if (u.mute && (!u.mute.until || u.mute.until > now())) return fail('Du bist stummgeschaltet'), true;
      pt.chat.push({ id: ++pt.msgSeq, from: id, name: nameOf(id), text, at: now() });
      trim(pt); pt.rev++;
      return ok(), true;
    }
    if (p === '/api/party/go') {
      if (!leader) return fail('Nur der Leiter bestimmt, wohin es geht', 403), true;
      const address = String(b.address || '').trim().slice(0, 80);
      if (!/^[A-Za-z0-9.\-]+(:\d{1,5})?$/.test(address)) return fail('Ungültige Server-Adresse'), true;
      setDest(pt, { kind: 'server', address, name: String(b.name || address).slice(0, 40) });
      pt.seen.server = address;
      return ok(), true;
    }
    return false;
  }

  return { route };
}

module.exports = { create };
