// Temporaere Sprachkanaele ("➕ Kanal erstellen") mit Einstellungen + Sprach-Support-Warteraum.
'use strict';
const {
  ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder,
  TextInputBuilder, TextInputStyle, UserSelectMenuBuilder, SlashCommandBuilder,
} = require('discord.js');

const ORANGE = 0xE8833A;
const CREATE_NAME = '➕ Kanal erstellen';
const WAIT_NAME = '🎧 Support-Warteraum';
const CAT_NAME = '🔊 Sprachkanäle';

const COMMANDS = [
  new SlashCommandBuilder().setName('voice-setup').setDescription('Eigene Sprachkanäle + Sprach-Support einrichten (Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addRoleOption((o) => o.setName('support-rolle').setDescription('Diese Rolle wird beim Sprach-Support gepingt').setRequired(false))
    .addChannelOption((o) => o.setName('log-kanal').setDescription('Hier kommen die Support-Anfragen rein (sonst legt der Bot einen an)').addChannelTypes(ChannelType.GuildText).setRequired(false)),
].map((c) => c.toJSON());

function setup({ client, GUILD_ID, state, saveState }) {
  state.voice = state.voice || { temp: {}, support: {} }; // temp: channelId -> ownerId, support: channelId -> userId
  const V = state.voice;
  const guild = () => client.guilds.cache.get(GUILD_ID);

  async function ensure(g, supportRoleId, logId) {
    await g.channels.fetch();
    let cat = g.channels.cache.find((c) => c.type === ChannelType.GuildCategory && c.name === CAT_NAME);
    if (!cat) cat = await g.channels.create({ name: CAT_NAME, type: ChannelType.GuildCategory });
    let create = g.channels.cache.find((c) => c.type === ChannelType.GuildVoice && c.name === CREATE_NAME);
    if (!create) create = await g.channels.create({ name: CREATE_NAME, type: ChannelType.GuildVoice, parent: cat.id, userLimit: 1 });
    let wait = g.channels.cache.find((c) => c.type === ChannelType.GuildVoice && c.name === WAIT_NAME);
    if (!wait) wait = await g.channels.create({ name: WAIT_NAME, type: ChannelType.GuildVoice, parent: cat.id,
      permissionOverwrites: [{ id: g.roles.everyone.id, deny: [PermissionFlagsBits.Speak] }] });
    V.createId = create.id; V.waitId = wait.id; V.catId = cat.id;
    if (supportRoleId) V.supportRole = supportRoleId;
    if (logId) V.logId = logId;
    let log = V.logId && g.channels.cache.get(V.logId);
    if (!log) {
      const role = V.supportRole && g.roles.cache.get(V.supportRole);
      const team = g.roles.cache.find((r) => r.name === 'Team');
      const ow = [{ id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks] }];
      for (const r of [role, team]) if (r) ow.push({ id: r.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory] });
      log = await g.channels.create({ name: '🎧-sprach-support', type: ChannelType.GuildText, parent: cat.id, permissionOverwrites: ow });
      V.logId = log.id;
    }
    saveState();
    return { cat, create, wait, log };
  }

  const isTeam = (m) => m.permissions.has(PermissionFlagsBits.ManageMessages) || m.roles.cache.some((r) => ['Team', 'Supporter', 'Moderator', 'Admin', 'Inhaber'].includes(r.name));

  function panel(ownerId) {
    return {
      embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('🔊 Dein Sprachkanal')
        .setDescription(`Besitzer: <@${ownerId}>\nMit den Knöpfen stellst du deinen Kanal ein. Er verschwindet automatisch, wenn niemand mehr drin ist.`)],
      components: [
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('vc:name').setLabel('Umbenennen').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('vc:limit').setLabel('Limit').setEmoji('👥').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('vc:lock').setLabel('Sperren/Öffnen').setEmoji('🔒').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('vc:hide').setLabel('Verstecken/Zeigen').setEmoji('👁️').setStyle(ButtonStyle.Secondary)),
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('vc:kick').setLabel('Rauswerfen').setEmoji('🚪').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('vc:allow').setLabel('Freund erlauben').setEmoji('✅').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('vc:claim').setLabel('Übernehmen').setEmoji('👑').setStyle(ButtonStyle.Primary)),
      ],
    };
  }

  async function onVoice(oldS, newS) {
    if (newS.guild.id !== GUILD_ID) return;
    const member = newS.member;
    // Kanal erstellen
    if (newS.channelId && newS.channelId === V.createId && !member.user.bot) {
      try {
        const g = newS.guild;
        const ch = await g.channels.create({
          name: `🔊 ${member.displayName}`.slice(0, 90), type: ChannelType.GuildVoice, parent: V.catId || newS.channel.parentId,
          permissionOverwrites: [
            { id: member.id, allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.ViewChannel] },
            { id: client.user.id, allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.Connect, PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageRoles] },
          ],
        });
        V.temp[ch.id] = member.id; saveState();
        await member.voice.setChannel(ch).catch(() => {});
        await ch.send({ content: `${member}`, ...panel(member.id) }).catch(() => {});
      } catch (e) { console.error('[voice] Erstellen:', e.message); }
    }
    // Sprach-Support: jemand wartet
    V.waiting = V.waiting || {};
    if (newS.channelId && newS.channelId === V.waitId && oldS.channelId !== V.waitId && !member.user.bot) {
      const g = newS.guild;
      const log = (V.logId && g.channels.cache.get(V.logId))
        || g.channels.cache.find((c) => c.type === ChannelType.GuildText && ['support-log', 'team', 'team-chat', 'support', 'team-intern'].includes(c.name.replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase()));
      const role = V.supportRole && g.roles.cache.get(V.supportRole) || g.roles.cache.find((r) => r.name === 'Supporter');
      if (!log) console.warn('[voice] Kein Kanal für Sprach-Support-Anfragen – /voice-setup nochmal ausführen');
      else {
        try {
          const msg = await log.send({ content: role ? `${role}` : undefined, allowedMentions: { roles: role ? [role.id] : [] },
            embeds: [new EmbedBuilder().setColor(0x3B82F6).setTitle('🎧 Sprach-Support').setDescription(`${member} wartet im **${WAIT_NAME}** und braucht Hilfe.`).setTimestamp()],
            components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`vs:take:${member.id}`).setLabel('Übernehmen').setEmoji('🎧').setStyle(ButtonStyle.Primary))] });
          V.waiting[member.id] = { ch: log.id, msg: msg.id, at: Date.now() }; saveState();
        } catch (e) { console.error('[voice] Support-Ping:', e.message); }
      }
      newS.channel.send({ content: `${member} Das Team ist benachrichtigt – bleib kurz hier, gleich holt dich jemand ab. 🎧` }).catch(() => {});
    }
    // hat den Warteraum verlassen, ohne abgeholt zu werden
    if (oldS.channelId === V.waitId && newS.channelId !== V.waitId && V.waiting[member.id]) {
      const w = V.waiting[member.id]; delete V.waiting[member.id]; saveState();
      const ch = newS.guild.channels.cache.get(w.ch);
      const m = ch && await ch.messages.fetch(w.msg).catch(() => null);
      if (m && m.components.length) m.edit({ components: [], embeds: [new EmbedBuilder().setColor(0x6B7280).setDescription(`🎧 ${member} hat den Warteraum wieder verlassen.`)] }).catch(() => {});
    }
    // Leere Kanaele aufraeumen
    if (oldS.channelId && oldS.channelId !== newS.channelId) {
      const ch = oldS.channel;
      if (ch && (V.temp[ch.id] || V.support[ch.id]) && ch.members.size === 0) {
        delete V.temp[ch.id]; delete V.support[ch.id]; saveState();
        ch.delete('Leer').catch(() => {});
      }
    }
  }

  async function onInteraction(it) {
    if (it.isChatInputCommand() && it.commandName === 'voice-setup') {
      await it.deferReply({ ephemeral: true });
      const r = it.options.getRole('support-rolle');
      const lc = it.options.getChannel('log-kanal');
      const { create, wait, log } = await ensure(it.guild, r && r.id, lc && lc.id);
      await it.editReply(`Fertig: ${create} erstellt eigene Kanäle, ${wait} ist der Sprach-Support${r ? ` (pingt ${r})` : ''}. Anfragen landen in ${log}.`);
      return true;
    }
    if ((it.isButton() || it.isModalSubmit() || it.isUserSelectMenu()) && /^(vc|vs):/.test(it.customId)) {
      const [kind, action, arg] = it.customId.split(':');
      if (kind === 'vs' && action === 'take') {
        if (!isTeam(it.member)) return it.reply({ content: 'Nur für das Team.', ephemeral: true }), true;
        const g = it.guild;
        const user = await g.members.fetch(arg).catch(() => null);
        if (!user || user.voice.channelId !== V.waitId) return it.reply({ content: 'Die Person wartet nicht mehr.', ephemeral: true }), true;
        const ch = await g.channels.create({ name: `🎧 Support – ${user.displayName}`.slice(0, 90), type: ChannelType.GuildVoice, parent: V.catId,
          permissionOverwrites: [
            { id: g.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] },
            { id: it.member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak, PermissionFlagsBits.MoveMembers] },
            { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.Connect] },
          ] });
        V.support[ch.id] = user.id; delete (V.waiting || {})[user.id]; saveState();
        const moved = await user.voice.setChannel(ch).then(() => true).catch((e) => { console.error('[voice] Verschieben:', e.message); return false; });
        const meIn = it.member.voice.channelId ? await it.member.voice.setChannel(ch).then(() => true).catch(() => false) : false;
        await it.update({ components: [], embeds: [new EmbedBuilder().setColor(0x22C55E).setDescription(`🎧 ${it.member} hat ${user} übernommen → ${ch}`)] });
        if (!meIn) await it.followUp({ content: `Komm in ${ch} – ${moved ? `${user} ist schon drin.` : 'ich konnte die Person nicht verschieben (fehlt dem Bot „Mitglieder verschieben“?).'}`, ephemeral: true }).catch(() => {});
        ch.send(`${user} ${it.member} hilft dir jetzt. Der Kanal verschwindet, wenn ihr fertig seid.`).catch(() => {});
        return true;
      }
      // Eigene Kanaele: nur im eigenen Kanal (Text-Chat des Sprachkanals)
      const ch = it.channel;
      const owner = ch && V.temp[ch.id];
      if (!owner) return it.reply({ content: 'Das geht nur in einem eigenen Sprachkanal.', ephemeral: true }), true;
      if (action === 'claim') {
        if (ch.members.has(owner)) return it.reply({ content: 'Der Besitzer ist noch im Kanal.', ephemeral: true }), true;
        if (!ch.members.has(it.user.id)) return it.reply({ content: 'Du musst im Kanal sein.', ephemeral: true }), true;
        V.temp[ch.id] = it.user.id; saveState();
        await ch.permissionOverwrites.edit(it.user.id, { Connect: true, Speak: true, MoveMembers: true, ViewChannel: true }).catch(() => {});
        return it.reply(`👑 ${it.member} ist jetzt Besitzer des Kanals.`), true;
      }
      if (it.user.id !== owner && !isTeam(it.member)) return it.reply({ content: 'Nur der Besitzer kann das einstellen.', ephemeral: true }), true;
      const everyone = it.guild.roles.everyone.id;
      if (it.isButton()) {
        if (action === 'name') return it.showModal(new ModalBuilder().setCustomId('vc:setname').setTitle('Kanal umbenennen').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('v').setLabel('Neuer Name').setStyle(TextInputStyle.Short).setMaxLength(40).setValue(ch.name.replace(/^🔊 /, ''))))), true;
        if (action === 'limit') return it.showModal(new ModalBuilder().setCustomId('vc:setlimit').setTitle('Personen-Limit').addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('v').setLabel('Anzahl (0 = kein Limit, max. 99)').setStyle(TextInputStyle.Short).setMaxLength(2).setValue(String(ch.userLimit || 0))))), true;
        if (action === 'lock') {
          const locked = ch.permissionOverwrites.cache.get(everyone)?.deny.has(PermissionFlagsBits.Connect);
          await ch.permissionOverwrites.edit(everyone, { Connect: locked ? null : false });
          return it.reply({ content: locked ? '🔓 Kanal ist offen.' : '🔒 Kanal ist gesperrt – nur Leute, die du erlaubst, kommen rein.', ephemeral: true }), true;
        }
        if (action === 'hide') {
          const hidden = ch.permissionOverwrites.cache.get(everyone)?.deny.has(PermissionFlagsBits.ViewChannel);
          await ch.permissionOverwrites.edit(everyone, { ViewChannel: hidden ? null : false });
          return it.reply({ content: hidden ? '👁️ Kanal ist wieder sichtbar.' : '🙈 Kanal ist versteckt.', ephemeral: true }), true;
        }
        if (action === 'kick' || action === 'allow') return it.reply({ ephemeral: true, content: action === 'kick' ? 'Wen rauswerfen?' : 'Wen erlauben (auch wenn gesperrt)?',
          components: [new ActionRowBuilder().addComponents(new UserSelectMenuBuilder().setCustomId(`vc:${action}user`).setMaxValues(1))] }), true;
      }
      if (it.isModalSubmit()) {
        const v = it.fields.getTextInputValue('v').trim();
        if (action === 'setname') { await ch.setName(`🔊 ${v || it.member.displayName}`.slice(0, 90)).catch(() => {}); return it.reply({ content: 'Umbenannt. (Discord erlaubt nur 2 Namensänderungen alle 10 Minuten.)', ephemeral: true }), true; }
        if (action === 'setlimit') { const n = Math.max(0, Math.min(99, parseInt(v, 10) || 0)); await ch.setUserLimit(n); return it.reply({ content: n ? `Limit: ${n}` : 'Kein Limit', ephemeral: true }), true; }
      }
      if (it.isUserSelectMenu()) {
        const target = it.values[0];
        if (action === 'kickuser') {
          if (target === owner) return it.update({ content: 'Den Besitzer kannst du nicht rauswerfen.', components: [] }), true;
          const m = await it.guild.members.fetch(target).catch(() => null);
          if (m && m.voice.channelId === ch.id) await m.voice.disconnect('Aus eigenem Kanal geworfen').catch(() => {});
          await ch.permissionOverwrites.edit(target, { Connect: false }).catch(() => {});
          return it.update({ content: `🚪 <@${target}> ist raus und kommt nicht mehr rein.`, components: [] }), true;
        }
        if (action === 'allowuser') {
          await ch.permissionOverwrites.edit(target, { Connect: true, ViewChannel: true }).catch(() => {});
          return it.update({ content: `✅ <@${target}> darf rein.`, components: [] }), true;
        }
      }
    }
    return false;
  }

  // Beim Start: verwaiste leere Kanaele loeschen
  async function cleanup() {
    const g = guild(); if (!g) return;
    for (const id of [...Object.keys(V.temp), ...Object.keys(V.support)]) {
      const ch = await g.channels.fetch(id).catch(() => null);
      if (!ch || ch.members.size === 0) { delete V.temp[id]; delete V.support[id]; if (ch) ch.delete('Leer').catch(() => {}); }
    }
    saveState();
    // Seit 1.5: eigener Kanal fuer Sprach-Support-Anfragen – bei alten Einrichtungen automatisch nachholen
    if (V.waitId && !(V.logId && g.channels.cache.get(V.logId))) {
      try { await ensure(g, V.supportRole, null); console.log('[voice] Kanal für Sprach-Support-Anfragen angelegt'); } catch (e) { console.error('[voice] Einrichten:', e.message); }
    }
  }
  return { onVoice, onInteraction, cleanup };
}

module.exports = { setup, COMMANDS };
