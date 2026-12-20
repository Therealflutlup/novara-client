// Mehr Discord-Features: Level-System, Gewinnspiele, Umfragen, Rollen-Auswahl, /clear und /coins.
'use strict';
const {
  ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, SlashCommandBuilder,
} = require('discord.js');

const ORANGE = 0xE8833A;
const XP_COOLDOWN = 60 * 1000;
const need = (lvl) => 5 * lvl * lvl + 50 * lvl + 100; // XP fuer das naechste Level (wie MEE6)

const COMMANDS = [
  new SlashCommandBuilder().setName('rang').setDescription('Dein Level und deine XP (oder von jemand anderem)')
    .addUserOption((o) => o.setName('nutzer').setDescription('Wessen Rang?').setRequired(false)),
  new SlashCommandBuilder().setName('top').setDescription('Die aktivsten Leute auf dem Server'),
  new SlashCommandBuilder().setName('coins').setDescription('Deine Granit-Coins und dein Konto (oder von jemand anderem)')
    .addUserOption((o) => o.setName('nutzer').setDescription('Wessen Konto?').setRequired(false)),
  new SlashCommandBuilder().setName('gewinnspiel').setDescription('Ein Gewinnspiel starten (Team)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((o) => o.setName('preis').setDescription('Was gibt es zu gewinnen?').setRequired(true).setMaxLength(120))
    .addIntegerOption((o) => o.setName('minuten').setDescription('Wie lange (Minuten, max. 10080 = 7 Tage)').setRequired(true).setMinValue(1).setMaxValue(10080))
    .addIntegerOption((o) => o.setName('gewinner').setDescription('Wie viele Gewinner (Standard 1)').setRequired(false).setMinValue(1).setMaxValue(20)),
  new SlashCommandBuilder().setName('umfrage').setDescription('Eine Umfrage mit Knöpfen starten')
    .addStringOption((o) => o.setName('frage').setDescription('Die Frage').setRequired(true).setMaxLength(200))
    .addStringOption((o) => o.setName('antworten').setDescription('Antworten mit ; getrennt, z. B. Ja;Nein;Vielleicht (max. 5)').setRequired(true).setMaxLength(300)),
  new SlashCommandBuilder().setName('rollen-panel').setDescription('Menü zum Selbst-Auswählen von Rollen posten (Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addRoleOption((o) => o.setName('rolle1').setDescription('Rolle').setRequired(true))
    .addRoleOption((o) => o.setName('rolle2').setDescription('Rolle').setRequired(false))
    .addRoleOption((o) => o.setName('rolle3').setDescription('Rolle').setRequired(false))
    .addRoleOption((o) => o.setName('rolle4').setDescription('Rolle').setRequired(false))
    .addRoleOption((o) => o.setName('rolle5').setDescription('Rolle').setRequired(false))
    .addStringOption((o) => o.setName('titel').setDescription('Überschrift').setRequired(false).setMaxLength(80)),
  new SlashCommandBuilder().setName('clear').setDescription('Nachrichten in diesem Kanal löschen (Team)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('anzahl').setDescription('Wie viele (1–100)').setRequired(true).setMinValue(1).setMaxValue(100))
    .addUserOption((o) => o.setName('nutzer').setDescription('Nur von dieser Person').setRequired(false)),
  new SlashCommandBuilder().setName('level-rolle').setDescription('Rolle, die man ab einem Level bekommt (Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((o) => o.setName('level').setDescription('Ab Level').setRequired(true).setMinValue(1).setMaxValue(200))
    .addRoleOption((o) => o.setName('rolle').setDescription('Diese Rolle').setRequired(true)),
].map((c) => c.toJSON());

function setup({ client, GUILD_ID, state, saveState, botApi }) {
  state.xp = state.xp || {};             // userId -> { xp, level, last }
  state.levelRoles = state.levelRoles || {}; // level -> roleId
  state.giveaways = state.giveaways || {};   // messageId -> { channel, prize, end, winners, entries: [], host, done }
  state.polls = state.polls || {};           // messageId -> { q, opts, votes: { userId: idx } }
  let dirty = false;
  setInterval(() => { if (dirty) { dirty = false; saveState(); } }, 15000).unref();

  // ---------- Level ----------
  async function onMessage(msg) {
    if (msg.author.bot || !msg.guild || msg.guild.id !== GUILD_ID) return;
    if (/^(geschlossen-)?ticket-\d{4}/.test(msg.channel.name || '')) return;
    const x = state.xp[msg.author.id] = state.xp[msg.author.id] || { xp: 0, level: 0, last: 0 };
    if (Date.now() - x.last < XP_COOLDOWN) return;
    x.last = Date.now();
    x.xp += 15 + Math.floor(Math.random() * 11);
    dirty = true;
    let up = false;
    while (x.xp >= need(x.level)) { x.xp -= need(x.level); x.level++; up = true; }
    if (!up) return;
    saveState();
    const roleId = state.levelRoles[x.level];
    const role = roleId && msg.guild.roles.cache.get(roleId);
    if (role && msg.member) msg.member.roles.add(role).catch(() => {});
    const ch = msg.guild.channels.cache.find((c) => c.type === ChannelType.GuildText && ['level', 'level-ups', 'levels'].includes(c.name.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase())) || msg.channel;
    ch.send({ content: `🎉 ${msg.author} ist jetzt **Level ${x.level}**!${role ? ` Neue Rolle: ${role}` : ''}`, allowedMentions: { users: [msg.author.id] } }).catch(() => {});
  }
  const rankOf = (id) => Object.entries(state.xp).sort((a, b) => b[1].level - a[1].level || b[1].xp - a[1].xp).findIndex(([k]) => k === id) + 1;
  function bar(cur, max, n = 14) { const f = Math.round((cur / max) * n); return '▰'.repeat(f) + '▱'.repeat(n - f); }

  // ---------- Gewinnspiele ----------
  function gwEmbed(g, ended) {
    const e = new EmbedBuilder().setColor(ended ? 0x6B7280 : ORANGE).setTitle(`🎁 ${g.prize}`)
      .setDescription(ended
        ? (g.result && g.result.length ? `Gewinner: ${g.result.map((u) => `<@${u}>`).join(', ')}` : 'Niemand hat teilgenommen.')
        : `Klick auf **Mitmachen**!\nEndet <t:${Math.floor(g.end / 1000)}:R> · ${g.winners} Gewinner`)
      .setFooter({ text: `${g.entries.length} Teilnehmer · von ${g.hostName || 'Team'}` });
    return e;
  }
  const gwRow = (id, ended) => new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`gw:join:${id}`).setLabel(ended ? 'Beendet' : 'Mitmachen').setEmoji('🎉').setStyle(ButtonStyle.Success).setDisabled(!!ended));
  async function endGiveaway(id) {
    const g = state.giveaways[id];
    if (!g || g.done) return;
    g.done = true;
    const pool = [...g.entries];
    g.result = [];
    while (pool.length && g.result.length < g.winners) g.result.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    saveState();
    const guild = client.guilds.cache.get(GUILD_ID);
    const ch = guild && await guild.channels.fetch(g.channel).catch(() => null);
    if (!ch) return;
    const m = await ch.messages.fetch(id).catch(() => null);
    if (m) await m.edit({ embeds: [gwEmbed(g, true)], components: [gwRow(id, true)] }).catch(() => {});
    ch.send(g.result.length ? `🎉 Glückwunsch ${g.result.map((u) => `<@${u}>`).join(', ')} – ihr habt **${g.prize}** gewonnen! Meldet euch beim Team.` : `Beim Gewinnspiel **${g.prize}** hat leider niemand mitgemacht.`).catch(() => {});
  }
  setInterval(() => {
    for (const [id, g] of Object.entries(state.giveaways)) {
      if (!g.done && Date.now() >= g.end) endGiveaway(id).catch(() => {});
      if (g.done && Date.now() - g.end > 30 * 24 * 3600 * 1000) delete state.giveaways[id];
    }
  }, 15000).unref();

  // ---------- Umfragen ----------
  function pollView(id) {
    const p = state.polls[id];
    const counts = p.opts.map((_, i) => Object.values(p.votes).filter((v) => v === i).length);
    const total = counts.reduce((a, b) => a + b, 0);
    const e = new EmbedBuilder().setColor(0x3B82F6).setTitle(`📊 ${p.q}`)
      .setDescription(p.opts.map((o, i) => { const pct = total ? Math.round((counts[i] / total) * 100) : 0; return `**${o}**\n${bar(counts[i], Math.max(1, total), 12)} ${pct} % (${counts[i]})`; }).join('\n\n'))
      .setFooter({ text: `${total} Stimme${total === 1 ? '' : 'n'} · von ${p.by}` });
    const row = new ActionRowBuilder().addComponents(p.opts.map((o, i) => new ButtonBuilder().setCustomId(`pl:vote:${i}`).setLabel(o.slice(0, 80)).setStyle(ButtonStyle.Secondary)));
    return { embeds: [e], components: [row] };
  }

  async function onInteraction(it) {
    if (it.isChatInputCommand()) {
      const c = it.commandName;
      if (c === 'rang') {
        const u = it.options.getUser('nutzer') || it.user;
        const x = state.xp[u.id] || { xp: 0, level: 0 };
        const n = need(x.level);
        await it.reply({ embeds: [new EmbedBuilder().setColor(ORANGE).setAuthor({ name: u.username, iconURL: u.displayAvatarURL() })
          .setTitle(`⭐ Level ${x.level}`).setDescription(`${bar(x.xp, n)}  ${x.xp} / ${n} XP\n🏅 Platz **#${rankOf(u.id) || '–'}** auf dem Server`)] });
        return true;
      }
      if (c === 'top') {
        const list = Object.entries(state.xp).sort((a, b) => b[1].level - a[1].level || b[1].xp - a[1].xp).slice(0, 10);
        const medal = ['🥇', '🥈', '🥉'];
        await it.reply({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('🏆 Die Aktivsten')
          .setDescription(list.map(([id, x], i) => `${medal[i] || `**${i + 1}.**`} <@${id}> – Level ${x.level}`).join('\n') || 'Noch niemand – schreibt was!')], allowedMentions: { parse: [] } });
        return true;
      }
      if (c === 'coins') {
        const u = it.options.getUser('nutzer') || it.user;
        const r = await botApi('GET', `/api/bot/user?discordId=${u.id}`).catch(() => null);
        if (!r) return it.reply({ content: '⚠️ Der Granit-Dienst ist gerade nicht erreichbar.', ephemeral: true }), true;
        if (!r.linked) return it.reply({ content: u.id === it.user.id ? 'Dein Discord ist noch nicht mit Granit verknüpft – nutze **/verify**.' : `${u.username} hat sein Konto noch nicht verknüpft.`, ephemeral: true }), true;
        await it.reply({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(`${r.supporter ? '♥ ' : ''}${r.name}`).setThumbnail(`https://mc-heads.net/avatar/${r.uuid}/64`)
          .addFields({ name: 'Coins', value: `● ${r.coins.toLocaleString('de-DE')}`, inline: true },
            { name: 'Status', value: [r.role, r.vip ? 'VIP' : null, r.online ? '🟢 online' : '⚫ offline'].filter(Boolean).join(' · ') || 'Spieler', inline: true },
            { name: 'Spielzeit', value: `${r.playHours} h`, inline: true })] });
        return true;
      }
      if (c === 'gewinnspiel') {
        const g = { channel: it.channel.id, prize: it.options.getString('preis'), end: Date.now() + it.options.getInteger('minuten') * 60000,
          winners: it.options.getInteger('gewinner') || 1, entries: [], host: it.user.id, hostName: it.member.displayName, done: false };
        await it.reply({ content: '🎁 Gewinnspiel gestartet!', ephemeral: true });
        const m = await it.channel.send({ embeds: [gwEmbed(g, false)], components: [gwRow('x', false)] });
        state.giveaways[m.id] = g; saveState();
        await m.edit({ components: [gwRow(m.id, false)] });
        return true;
      }
      if (c === 'umfrage') {
        const opts = it.options.getString('antworten').split(';').map((s) => s.trim()).filter(Boolean).slice(0, 5);
        if (opts.length < 2) return it.reply({ content: '✏️ Mindestens 2 Antworten, mit ; getrennt.', ephemeral: true }), true;
        await it.reply({ content: '📊 Umfrage gestartet!', ephemeral: true });
        const tmp = 'tmp' + Date.now();
        state.polls[tmp] = { q: it.options.getString('frage'), opts, votes: {}, by: it.member.displayName };
        const m = await it.channel.send(pollView(tmp));
        state.polls[m.id] = state.polls[tmp]; delete state.polls[tmp]; saveState();
        return true;
      }
      if (c === 'rollen-panel') {
        const roles = [1, 2, 3, 4, 5].map((i) => it.options.getRole('rolle' + i)).filter(Boolean);
        const me = it.guild.members.me;
        const bad = roles.filter((r) => r.managed || r.position >= me.roles.highest.position);
        if (bad.length) return it.reply({ content: `Diese Rollen kann der Bot nicht vergeben (Bot-Rolle muss höher stehen): ${bad.join(', ')}`, ephemeral: true }), true;
        const menu = new StringSelectMenuBuilder().setCustomId('rp:pick').setPlaceholder('Rollen wählen …').setMinValues(0).setMaxValues(roles.length)
          .addOptions(roles.map((r) => ({ label: r.name.slice(0, 100), value: r.id })));
        await it.channel.send({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(it.options.getString('titel') || '🎭 Rollen auswählen')
          .setDescription('Wähl im Menü, welche Rollen du haben möchtest. Abwählen entfernt sie wieder.\n\n' + roles.map((r) => `• ${r}`).join('\n'))],
        components: [new ActionRowBuilder().addComponents(menu)], allowedMentions: { parse: [] } });
        await it.reply({ content: '🎭 Rollen-Menü gepostet.', ephemeral: true });
        return true;
      }
      if (c === 'clear') {
        const n = it.options.getInteger('anzahl'), u = it.options.getUser('nutzer');
        await it.deferReply({ ephemeral: true });
        let msgs = await it.channel.messages.fetch({ limit: 100 });
        if (u) msgs = msgs.filter((m) => m.author.id === u.id);
        const del = await it.channel.bulkDelete([...msgs.values()].slice(0, n), true).catch(() => null);
        await it.editReply(del ? `🧹 ${del.size} Nachricht${del.size === 1 ? '' : 'en'} gelöscht. (Älter als 14 Tage geht bei Discord nicht.)` : 'Löschen ging nicht – fehlt dem Bot „Nachrichten verwalten“?');
        return true;
      }
      if (c === 'level-rolle') {
        const lvl = it.options.getInteger('level'), r = it.options.getRole('rolle');
        state.levelRoles[lvl] = r.id; saveState();
        await it.reply({ content: `⭐ Ab Level **${lvl}** gibt es jetzt ${r}.`, ephemeral: true, allowedMentions: { parse: [] } });
        return true;
      }
      return false;
    }
    if (it.isButton() && it.customId.startsWith('gw:join:')) {
      const id = it.message.id;
      const g = state.giveaways[id];
      if (!g || g.done) return it.reply({ content: '⏰ Das Gewinnspiel ist vorbei.', ephemeral: true }), true;
      const i = g.entries.indexOf(it.user.id);
      if (i >= 0) g.entries.splice(i, 1); else g.entries.push(it.user.id);
      saveState();
      await it.update({ embeds: [gwEmbed(g, false)] });
      await it.followUp({ content: i >= 0 ? '👋 Du machst nicht mehr mit.' : '🎉 Du bist dabei! Viel Glück.', ephemeral: true });
      return true;
    }
    if (it.isButton() && it.customId.startsWith('pl:vote:')) {
      const p = state.polls[it.message.id];
      if (!p) return it.reply({ content: '🗑️ Diese Umfrage gibt es nicht mehr.', ephemeral: true }), true;
      const idx = Number(it.customId.split(':')[2]);
      if (p.votes[it.user.id] === idx) delete p.votes[it.user.id]; else p.votes[it.user.id] = idx;
      dirty = true;
      await it.update(pollView(it.message.id));
      return true;
    }
    if (it.isStringSelectMenu() && it.customId === 'rp:pick') {
      const offered = it.component.options.map((o) => o.value);
      const want = new Set(it.values);
      const add = offered.filter((r) => want.has(r) && !it.member.roles.cache.has(r));
      const rem = offered.filter((r) => !want.has(r) && it.member.roles.cache.has(r));
      try {
        if (add.length) await it.member.roles.add(add);
        if (rem.length) await it.member.roles.remove(rem);
        await it.reply({ content: add.length || rem.length ? `✅ Erledigt: ${add.map((r) => `+<@&${r}>`).concat(rem.map((r) => `−<@&${r}>`)).join(' ')}` : 'Nichts geändert.', ephemeral: true, allowedMentions: { parse: [] } });
      } catch { await it.reply({ content: '❌ Das ging nicht – fehlt dem Bot „Rollen verwalten“?', ephemeral: true }); }
      return true;
    }
    return false;
  }

  return { onMessage, onInteraction };
}

module.exports = { setup, COMMANDS };
