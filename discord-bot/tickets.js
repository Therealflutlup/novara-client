// Support-Tickets: Discord <-> Granit-Backend <-> Launcher, mit KI-Rueckfragen ueber Groq.
'use strict';
const {
  ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, SlashCommandBuilder, AttachmentBuilder,
} = require('discord.js');

const TOPICS = {
  tech: { name: 'Technische Probleme', emoji: '🛠️', ask: 'Launcher-Version, Minecraft-Version (1.21.4/1.21.11/26.3), genaue Fehlermeldung, was passiert ist, seit wann, schon versucht' },
  account: { name: 'Konto & Käufe', emoji: '🪙', ask: 'Minecraft-Name, was gekauft/erwartet wurde, wann, Coins/VIP/Cosmetic, Creator-Code' },
  report: { name: 'Melden / Bann', emoji: '🚩', ask: 'Wer gemeldet wird (Name), was passiert ist, wann, wo (Server/Chat), Beweise (Screenshots/Clips) – oder bei Entbannung: eigener Name, Grund des Banns, warum entbannen' },
  other: { name: 'Bewerbung & Sonstiges', emoji: '💬', ask: 'Worum es geht; bei Bewerbung: Alter, Erfahrung, Zeit pro Woche, Motivation' },
};
const PRIOS = { low: 'Niedrig', normal: 'Normal', high: 'Hoch', urgent: 'Dringend' };
const PRIO_COLOR = { low: 0x6B7280, normal: 0x3B82F6, high: 0xF59E0B, urgent: 0xE5484D };
const ORANGE = 0xE8833A;
const MAX_QUESTIONS = 4;

const COMMANDS = [
  new SlashCommandBuilder().setName('ticket').setDescription('Ein Support-Ticket öffnen'),
  new SlashCommandBuilder().setName('ticket-panel').setDescription('Ticket-Knopf in diesen Kanal posten (Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('ticket-setup').setDescription('Welche Rolle bei welchem Ticket-Thema gepingt wird (Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('thema').setDescription('Ticket-Thema').setRequired(true)
      .addChoices(...Object.entries(TOPICS).map(([k, t]) => ({ name: t.name, value: k }))))
    .addRoleOption((o) => o.setName('rolle').setDescription('Diese Rolle wird gepingt').setRequired(true)),
].map((c) => c.toJSON());

function setup({ client, GUILD_ID, botApi, state, saveState, groqKey, groqModel }) {
  state.tickets = state.tickets || {};       // ticketId -> { last, phase, asked }
  state.ticketRoles = state.ticketRoles || {}; // topic -> roleId
  state.ticketRev = state.ticketRev || 0;
  const pending = new Map(); // userId -> { topic, priority }
  const creating = new Set(); // Tickets, deren Kanal gerade angelegt wird
  const ts = (id) => (state.tickets[id] = state.tickets[id] || { last: 0, phase: 'interview', asked: 0 });

  const guild = () => client.guilds.cache.get(GUILD_ID);

  // ---------- Groq ----------
  async function askAi(t) {
    if (!groqKey()) return { done: true, subject: t.subject, summary: '(KI-Zusammenfassung aus: GROQ_API_KEY fehlt in .env)' };
    const topic = TOPICS[t.topic];
    const st = ts(t.id);
    const sys = `Du bist der freundliche Support-Assistent von "Granit Client" (ein Minecraft-Client mit eigenem Launcher, Cosmetics, Coins, VIP, Freunde-System).
Ein Spieler hat ein Ticket zum Thema "${topic.name}" (Priorität: ${PRIOS[t.priority]}) geöffnet.
Deine Aufgabe: mit kurzen Rückfragen alles herausfinden, was das Team braucht, um zu helfen. Wichtig für dieses Thema: ${topic.ask}.
Regeln: Deutsch, du-Form, locker und kurz. Immer nur EINE Frage pro Nachricht (darf 2 eng zusammenhängende Punkte bündeln). Frag nichts, was schon beantwortet ist.
Frag NIE nach Passwörtern, E-Mail-Codes oder Zahlungsdaten. Versprich keine Lösung, Erstattung oder Entbannung – das entscheidet das Team.
Du hast schon ${st.asked} von höchstens ${MAX_QUESTIONS} Rückfragen gestellt. Wenn du genug weißt oder das Limit erreicht ist, beende das Gespräch.
Antworte AUSSCHLIESSLICH mit JSON, entweder
{"done":false,"question":"deine nächste Frage"}
oder
{"done":true,"subject":"kurzer Titel (max 60 Zeichen)","summary":"Zusammenfassung für das Team als 3–8 Stichpunkte mit '- ' am Anfang","priority":"low|normal|high|urgent"}`;
    const msgs = [{ role: 'system', content: sys }];
    for (const m of t.messages) {
      if (m.kind === 'user') msgs.push({ role: 'user', content: m.text });
      else if (m.kind === 'bot') msgs.push({ role: 'assistant', content: JSON.stringify({ done: false, question: m.text }) });
    }
    if (msgs.length === 1) msgs.push({ role: 'user', content: '(Der Spieler hat das Ticket gerade geöffnet und noch nichts geschrieben.)' });
    const body = { model: groqModel(), messages: msgs, temperature: 0.4, max_completion_tokens: 700, response_format: { type: 'json_object' } };
    if (/gpt-oss/.test(groqModel())) body.reasoning_effort = 'low';
    const call = async (b) => {
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST', headers: { Authorization: `Bearer ${groqKey()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(b), signal: AbortSignal.timeout(30000),
      });
      const j = await r.json().catch(() => ({}));
      return { r, j };
    };
    let { r, j } = await call(body);
    // JSON-Modus kann bei Groq fehlschlagen -> nochmal ohne, Antwort selbst auslesen
    if (!r.ok && r.status === 400) { const b2 = { ...body }; delete b2.response_format; b2.temperature = 0.2; ({ r, j } = await call(b2)); }
    if (!r.ok) throw new Error(`Groq ${r.status}: ${(j.error && j.error.message) || ''}`);
    const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '{}';
    let out;
    try { out = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); }
    catch { out = text.trim() && st.asked < MAX_QUESTIONS ? { done: false, question: text.trim().slice(0, 500) } : { done: true, subject: t.subject, summary: '(Zusammenfassung nicht möglich – bitte Verlauf lesen)' }; }
    if (!out.done && (!out.question || st.asked >= MAX_QUESTIONS)) out.done = true;
    return out;
  }

  // ---------- Kanal ----------
  async function ensureCategory(g) {
    await g.channels.fetch();
    let cat = g.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase() === 'tickets');
    if (!cat) {
      const team = g.roles.cache.find((r) => r.name === 'Team');
      cat = await g.channels.create({ name: '🎫 Tickets', type: ChannelType.GuildCategory, permissionOverwrites: [
        { id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        ...(team ? [{ id: team.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }] : []),
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory] },
      ] });
    }
    if (cat.name === 'Tickets') await cat.setName('🎫 Tickets').catch(() => {});
    return cat;
  }
  function topicRole(g, topic) {
    const id = state.ticketRoles[topic];
    return (id && g.roles.cache.get(id)) || g.roles.cache.find((r) => r.name === 'Supporter') || g.roles.cache.find((r) => r.name === 'Team') || null;
  }
  const slug = (s) => String(s || 'spieler').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'spieler';
  async function createChannel(t) {
    const g = guild();
    const cat = await ensureCategory(g);
    const role = topicRole(g, t.topic);
    const perms = [
      { id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks] },
    ];
    const team = g.roles.cache.find((r) => r.name === 'Team');
    // Das Team sieht den Kanal erst, wenn die KI-Zusammenfassung fertig ist (siehe revealToTeam)
    const ready = !!t.summary || ts(t.id).phase !== 'interview';
    const teamPerm = (rid) => ready
      ? { id: rid, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
      : { id: rid, deny: [PermissionFlagsBits.ViewChannel] };
    if (team) perms.push(teamPerm(team.id));
    if (role && (!team || role.id !== team.id)) perms.push(teamPerm(role.id));
    let member = null;
    if (t.discordId) member = await g.members.fetch(t.discordId).catch(() => null);
    if (member) perms.push({ id: member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles] });
    const ch = await g.channels.create({ name: `ticket-${String(t.number).padStart(4, '0')}-${slug(t.ownerName)}`, type: ChannelType.GuildText, parent: cat.id,
      topic: `${TOPICS[t.topic].emoji} ${TOPICS[t.topic].name} · ${PRIOS[t.priority]} · Ticket #${t.number}`, permissionOverwrites: perms });
    await botApi('POST', `/api/bot/tickets/${t.id}/channel`, { channelId: ch.id });
    t.channelId = ch.id;
    await ch.send({
      content: member ? `${member}` : undefined,
      embeds: [new EmbedBuilder().setColor(PRIO_COLOR[t.priority] || ORANGE).setTitle(`${TOPICS[t.topic].emoji} Ticket #${t.number} – ${TOPICS[t.topic].name}`)
        .setDescription(`${member ? 'Danke für dein Ticket!' : `Ticket von **${t.ownerName}** aus dem Granit Launcher.`} Ich stelle dir kurz ein paar Fragen, damit das Team direkt Bescheid weiß.\nDu kannst hier ${t.source === 'launcher' ? 'oder im Launcher unter **Support** ' : ''}antworten.`)
        .addFields({ name: '⚡ Priorität', value: PRIOS[t.priority], inline: true }, { name: '👤 Von', value: t.ownerName, inline: true }, { name: '📍 Über', value: t.source === 'launcher' ? 'Launcher' : 'Discord', inline: true })],
      components: [ticketButtons(t.id, false)],
    });
    return ch;
  }
  /** Ticket-Kanal fuer das Team (und die Themen-Rolle) freigeben. */
  async function revealToTeam(ch, t) {
    const g = guild();
    const ids = new Set();
    const team = g.roles.cache.find((r) => r.name === 'Team');
    if (team) ids.add(team.id);
    const role = topicRole(g, t.topic);
    if (role) ids.add(role.id);
    for (const rid of ids) await ch.permissionOverwrites.edit(rid, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true }).catch(() => {});
  }

  function ticketButtons(id, closed) {
    return new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`tk:claim:${id}`).setLabel('Übernehmen').setEmoji('✋').setStyle(ButtonStyle.Primary).setDisabled(closed),
      closed ? new ButtonBuilder().setCustomId(`tk:reopen:${id}`).setLabel('Wieder öffnen').setEmoji('🔓').setStyle(ButtonStyle.Secondary)
        : new ButtonBuilder().setCustomId(`tk:close:${id}`).setLabel('Schließen').setEmoji('🔒').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(`tk:delete:${id}`).setLabel('Löschen').setEmoji('🗑️').setStyle(ButtonStyle.Secondary));
  }
  async function channelOf(t) {
    if (!t.channelId) return null;
    return guild().channels.fetch(t.channelId).catch(() => null);
  }

  // ---------- Sync-Schleife (alle 3 s) ----------
  let busy = false, busyCreate = false, firstRun = true;
  async function sync() {
    if (busy || busyCreate || !guild()) return;
    busy = true;
    try {
      const r = await botApi('GET', `/api/bot/tickets?since=${firstRun ? 0 : state.ticketRev}`);
      firstRun = false;
      for (const t of r.tickets) {
        if ((t.status === 'closed' && ts(t.id).phase === 'closed' && !t.channelId) || (t.status === 'deleted' && ts(t.id).phase === 'deleted')) { state.ticketRev = Math.max(state.ticketRev, t.rev); continue; }
        try { await handleTicket(t); } catch (e) { console.error(`[ticket] #${t.number}:`, e.message); }
        state.ticketRev = Math.max(state.ticketRev, t.rev);
      }
      saveState();
    } catch (e) { if (!/Bot-Schlüssel/.test(e.message)) console.error('[ticket] sync:', e.message); }
    finally { busy = false; }
  }

  async function handleTicket(t) {
    const st = ts(t.id);
    if (creating.has(t.id)) return;
    if (t.status === 'deleted') {
      const old = await channelOf(t);
      if (old) await old.delete('Ticket gelöscht').catch(() => {});
      st.phase = 'deleted';
      return;
    }
    let ch = await channelOf(t);
    if (!ch && t.status !== 'closed') { creating.add(t.id); try { ch = await createChannel(t); } finally { creating.delete(t.id); } }
    if (!ch) return;
    // Ersteller muss seinen Kanal sehen (alte Tickets hatten das manchmal nicht)
    if (t.discordId && !st.permOk && t.status !== 'closed') {
      const ow = ch.permissionOverwrites.cache.get(t.discordId);
      if (!ow || !ow.allow.has(PermissionFlagsBits.ViewChannel)) {
        const m = await guild().members.fetch(t.discordId).catch(() => null);
        if (m) await ch.permissionOverwrites.edit(m.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }).catch(() => {});
      }
      st.permOk = true;
    }
    // Nachrichten aus dem Launcher (ohne Discord-Nachricht) in den Kanal spiegeln
    const fresh = t.messages.filter((m) => m.id > st.last);
    for (const m of fresh) {
      st.last = Math.max(st.last, m.id);
      if (m.discordMsg) continue;
      if (m.kind === 'system') await ch.send({ embeds: [new EmbedBuilder().setColor(0x6B7280).setDescription(m.text)] }).catch(() => {});
      else if (m.kind !== 'bot') await ch.send({ content: `**${m.name}** (Launcher${m.kind === 'team' ? ', Team' : ''}): ${m.text}`.slice(0, 1990), allowedMentions: { parse: [] } }).catch(() => {});
    }
    // Status
    if (t.status === 'closed' && st.phase !== 'closed') {
      st.phase = 'closed'; st.closingAt = Date.now();
      await lockChannel(ch, t, true);
      await transcript(t).catch((e) => console.error('[ticket] Protokoll:', e.message));
      await ch.send({ embeds: [new EmbedBuilder().setColor(0x6B7280).setDescription('🗑️ Dieser Kanal wird in 15 Sekunden gelöscht. Das Ticket bleibt im Launcher sichtbar und kann wieder geöffnet werden.')] }).catch(() => {});
      const chId = ch.id;
      setTimeout(async () => {
        if (ts(t.id).phase !== 'closed') return; // wurde wieder geoeffnet
        const c = await guild().channels.fetch(chId).catch(() => null);
        if (c) await c.delete('Ticket geschlossen').catch(() => {});
        await botApi('POST', `/api/bot/tickets/${t.id}/channel`, { channelId: null }).catch(() => {});
      }, 15000);
      return;
    }
    if (t.status === 'closed' && st.phase === 'closed') {
      // alter, schon geschlossener Kanal (z. B. von vor 1.5) -> aufraeumen
      if (!st.closingAt || Date.now() - st.closingAt > 20000) { await ch.delete('Ticket geschlossen').catch(() => {}); await botApi('POST', `/api/bot/tickets/${t.id}/channel`, { channelId: null }).catch(() => {}); }
      return;
    }
    if (t.status !== 'closed' && st.phase === 'closed') { st.phase = 'done'; await lockChannel(ch, t, false); }
    // KI-Rueckfragen, solange das Gespraech laeuft und der Spieler zuletzt geschrieben hat (oder noch gar nichts kam)
    if (st.phase !== 'interview') return;
    const last = t.messages.filter((m) => m.kind === 'user' || m.kind === 'bot').slice(-1)[0];
    if (last && last.kind === 'bot') return; // warten auf Antwort
    if (st.thinking) return;
    st.thinking = true;
    try {
      await ch.sendTyping().catch(() => {});
      let out;
      try { out = await askAi(t); } catch (e) { console.error('[ticket] Groq:', e.message); out = { done: true, subject: t.subject, summary: '(KI nicht erreichbar – bitte den Verlauf lesen)' }; }
      if (!out.done) {
        st.asked++;
        const msg = await ch.send({ embeds: [new EmbedBuilder().setColor(ORANGE).setAuthor({ name: '🤖 Granit Support-Assistent' }).setDescription(String(out.question).slice(0, 1000))] });
        await botApi('POST', `/api/bot/tickets/${t.id}/message`, { kind: 'bot', name: 'Granit-Assistent', text: String(out.question).slice(0, 1000), discordMsg: msg.id });
        const latest = await botApi('GET', `/api/bot/tickets?since=${t.rev}`).catch(() => null);
        if (latest) for (const x of latest.tickets) if (x.id === t.id) st.last = Math.max(st.last, ...x.messages.map((m) => m.id));
      } else {
        st.phase = 'done';
        const summary = String(out.summary || '').slice(0, 1500) || '-';
        const subject = String(out.subject || t.subject).slice(0, 80);
        await botApi('POST', `/api/bot/tickets/${t.id}/summary`, { summary, subject });
        await revealToTeam(ch, t);
        const g = guild();
        const role = topicRole(g, t.topic);
        const prio = PRIOS[out.priority] ? out.priority : t.priority;
        await ch.send({
          content: role ? `${role} – neues Ticket${prio !== t.priority ? ` (KI schätzt die Priorität: **${PRIOS[prio]}**)` : ''}` : undefined,
          allowedMentions: { roles: role ? [role.id] : [] },
          embeds: [new EmbedBuilder().setColor(PRIO_COLOR[t.priority] || ORANGE).setTitle(`📋 Zusammenfassung – ${subject}`)
            .setDescription(summary)
            .addFields({ name: '🏷️ Thema', value: TOPICS[t.topic].name, inline: true }, { name: '⚡ Priorität', value: PRIOS[t.priority], inline: true }, { name: '👤 Spieler', value: t.ownerName, inline: true })
            .setFooter({ text: 'Erstellt vom Granit Support-Assistenten · Das Team meldet sich hier.' })],
          components: [ticketButtons(t.id, false)],
        });
        const done = '✅ Danke! Ich habe alles zusammengefasst – das Team meldet sich hier bei dir. 🙌';
        const m2 = await ch.send(done);
        await botApi('POST', `/api/bot/tickets/${t.id}/message`, { kind: 'bot', name: 'Granit-Assistent', text: done, discordMsg: m2.id });
      }
    } finally { st.thinking = false; saveState(); }
  }

  // Verlauf eines geschlossenen Tickets als Textdatei ins Ticket-Log
  async function logChannel(g) {
    await g.channels.fetch();
    let log = (state.ticketLog && g.channels.cache.get(state.ticketLog)) || g.channels.cache.find((c) => c.type === ChannelType.GuildText && ['ticket-log', 'ticket-logs', '📁-ticket-log'].includes(c.name));
    if (!log) {
      const cat = await ensureCategory(g);
      const team = g.roles.cache.find((r) => r.name === 'Team');
      log = await g.channels.create({ name: '📁-ticket-log', type: ChannelType.GuildText, parent: cat.id, permissionOverwrites: [
        { id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        ...(team ? [{ id: team.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] }] : []),
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles] },
      ] });
    }
    state.ticketLog = log.id;
    return log;
  }
  async function transcript(t) {
    const g = guild(); if (!g) return;
    const log = await logChannel(g);
    const lines = [`Ticket #${t.number} – ${t.subject}`, `Thema: ${TOPICS[t.topic].name} · Priorität: ${PRIOS[t.priority]} · Von: ${t.ownerName} · Über: ${t.source}`, ''];
    if (t.summary) lines.push('Zusammenfassung:', t.summary, '');
    for (const m of t.messages) lines.push(`[${new Date(m.at).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}] ${m.kind === 'system' ? '•' : m.name}${m.kind === 'team' ? ' (Team)' : m.kind === 'bot' ? ' (Assistent)' : ''}: ${m.text}`);
    await log.send({ embeds: [new EmbedBuilder().setColor(0x6B7280).setTitle(`📁 Ticket #${t.number} geschlossen`).setDescription(`**${t.subject}**\n${TOPICS[t.topic].emoji} ${TOPICS[t.topic].name} · ${PRIOS[t.priority]} · ${t.ownerName}${t.claimedBy ? ` · betreut von ${t.claimedBy}` : ''}`)],
      files: [new AttachmentBuilder(Buffer.from(lines.join('\n'), 'utf8'), { name: `ticket-${String(t.number).padStart(4, '0')}.txt` })] });
  }

  async function lockChannel(ch, t, closed) {
    try {
      if (t.discordId) await ch.permissionOverwrites.edit(t.discordId, { SendMessages: !closed }).catch(() => {});
      const base = ch.name.replace(/^geschlossen-/, '');
      await ch.setName(closed ? `geschlossen-${base}`.slice(0, 95) : base).catch(() => {});
      await ch.send({ embeds: [new EmbedBuilder().setColor(closed ? 0x6B7280 : 0x22C55E).setDescription(closed ? '🔒 Ticket geschlossen.' : '🔓 Ticket wieder geöffnet.')], components: [ticketButtons(t.id, closed)] });
    } catch (e) { console.error('[ticket] Sperren:', e.message); }
  }

  // ---------- Discord-Ereignisse ----------
  function openMenu() {
    return {
      ephemeral: true,
      content: '**Neues Ticket** – wähl Thema und Priorität, dann „Ticket öffnen“.',
      components: [
        new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tk:topic').setPlaceholder('Thema wählen')
          .addOptions(Object.entries(TOPICS).map(([k, t]) => ({ label: t.name, value: k, emoji: t.emoji })))),
        new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('tk:prio').setPlaceholder('Priorität wählen (Standard: Normal)')
          .addOptions(Object.entries(PRIOS).map(([k, n]) => ({ label: n, value: k })))),
        new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:create').setLabel('Ticket öffnen').setEmoji('🎫').setStyle(ButtonStyle.Success)),
      ],
    };
  }

  async function onInteraction(it) {
    if (it.isChatInputCommand()) {
      if (it.commandName === 'ticket') { await it.reply(openMenu()); return true; }
      if (it.commandName === 'ticket-panel') {
        await it.channel.send({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('🎫 Support')
          .setDescription('Brauchst du Hilfe? Klick auf **Ticket öffnen**, wähl Thema und Priorität – unser Assistent fragt kurz nach und das Team meldet sich.\n\nDu kannst Tickets auch im **Granit Launcher → Support** öffnen.')],
        components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('tk:open').setLabel('Ticket öffnen').setEmoji('🎫').setStyle(ButtonStyle.Primary))] });
        await it.reply({ content: 'Ticket-Knopf gepostet.', ephemeral: true });
        return true;
      }
      if (it.commandName === 'ticket-setup') {
        const topic = it.options.getString('thema'), role = it.options.getRole('rolle');
        state.ticketRoles[topic] = role.id; saveState();
        await it.reply({ content: `Bei **${TOPICS[topic].name}** wird jetzt ${role} gepingt.`, ephemeral: true, allowedMentions: { parse: [] } });
        return true;
      }
      return false;
    }
    if (it.isStringSelectMenu() && it.customId.startsWith('tk:')) {
      const p = pending.get(it.user.id) || { topic: null, priority: 'normal' };
      if (it.customId === 'tk:topic') p.topic = it.values[0]; else p.priority = it.values[0];
      pending.set(it.user.id, p);
      await it.deferUpdate();
      return true;
    }
    if (it.isButton() && it.customId.startsWith('tk:')) {
      const [, action, id] = it.customId.split(':');
      if (action === 'open') { await it.reply(openMenu()); return true; }
      if (action === 'create') {
        const p = pending.get(it.user.id);
        if (!p || !p.topic) { await it.reply({ content: 'Bitte zuerst ein Thema wählen.', ephemeral: true }); return true; }
        await it.deferUpdate();
        try {
          busyCreate = true;
          const r = await botApi('POST', '/api/bot/tickets', { discordId: it.user.id, discordName: it.member.displayName || it.user.username, topic: p.topic, priority: p.priority, subject: TOPICS[p.topic].name });
          pending.delete(it.user.id);
          creating.add(r.ticket.id);
          let ch;
          try { ch = await createChannel({ ...r.ticket, discordId: it.user.id }); } finally { creating.delete(r.ticket.id); busyCreate = false; }
          await it.editReply({ content: `Dein Ticket ist offen: ${ch}`, components: [] });
          setTimeout(sync, 500);
        } catch (e) { busyCreate = false; await it.editReply({ content: `Ging nicht: ${e.message}`, components: [] }); }
        return true;
      }
      const member = it.member;
      const isTeam = member && (member.permissions.has(PermissionFlagsBits.ManageMessages) || member.roles.cache.some((r) => ['Team', 'Supporter', 'Moderator', 'Admin', 'Inhaber'].includes(r.name)));
      if (action === 'claim') {
        if (!isTeam) { await it.reply({ content: 'Nur das Team kann Tickets übernehmen.', ephemeral: true }); return true; }
        await botApi('POST', `/api/bot/tickets/${id}/claim`, { name: member.displayName });
        await it.reply(`🙋 ${member} kümmert sich um dieses Ticket.`);
        return true;
      }
      if (action === 'delete') {
        if (!isTeam) { await it.reply({ content: 'Nur das Team kann Tickets löschen.', ephemeral: true }); return true; }
        await it.reply({ content: '🗑️ Ticket wird gelöscht …' });
        const tk = (await botApi('GET', `/api/bot/tickets?since=0`)).tickets.find((x) => x.id === id);
        if (tk && tk.status !== 'closed') await transcript({ ...tk }).catch(() => {});
        await botApi('POST', `/api/bot/tickets/${id}/delete`, { name: member.displayName });
        ts(id).phase = 'deleted';
        await it.channel.delete('Ticket gelöscht').catch(() => {});
        return true;
      }
      if (action === 'close' || action === 'reopen') {
        const tk = (await botApi('GET', `/api/bot/tickets?since=0`)).tickets.find((x) => x.id === id);
        const owner = tk && tk.discordId === it.user.id;
        if (!isTeam && !owner) { await it.reply({ content: 'Nur das Team oder der Ersteller.', ephemeral: true }); return true; }
        await botApi('POST', `/api/bot/tickets/${id}/status`, { status: action === 'close' ? 'closed' : 'open', name: member.displayName });
        await it.deferUpdate();
        setTimeout(sync, 300);
        return true;
      }
    }
    return false;
  }

  // Nachrichten in Ticket-Kanaelen ans Backend weitergeben (der Sync macht den Rest)
  async function onMessage(msg) {
    if (msg.author.bot || !msg.guild || msg.guild.id !== GUILD_ID) return;
    if (!msg.channel.name || !/^(geschlossen-)?ticket-\d{4}/.test(msg.channel.name)) return;
    const text = [msg.content, ...msg.attachments.map((a) => a.url)].filter(Boolean).join('\n');
    if (!text) return;
    try {
      const all = await botApi('GET', '/api/bot/tickets?since=0');
      const t = all.tickets.find((x) => x.channelId === msg.channel.id);
      if (!t) return;
      const r = await botApi('POST', `/api/bot/tickets/${t.id}/message`, { discordId: msg.author.id, name: msg.member ? msg.member.displayName : msg.author.username, text, discordMsg: msg.id });
      if (r.id) { const st = ts(t.id); if (st.phase !== 'interview' || t.discordId !== msg.author.id) st.last = Math.max(st.last, r.id); }
      setTimeout(sync, 200);
    } catch (e) { console.error('[ticket] Nachricht:', e.message); }
  }

  setInterval(sync, 3000);
  return { onInteraction, onMessage, COMMANDS };
}

module.exports = { setup, COMMANDS };
