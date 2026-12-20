// Granit Discord-Bot: richtet den Server ein, zeigt wer online ist und postet News aus dem Launcher.
//
// Einstellungen in .env (neben dieser Datei):
//   DISCORD_TOKEN=...      Bot-Token aus dem Discord Developer Portal
//   GUILD_ID=...           ID deines Discord-Servers (Rechtsklick auf den Server -> ID kopieren)
//   BACKEND_URL=http://127.0.0.1:8787
//   WEBSITE_URL=https://granit-client.de
//   BOT_KEY_FILE=~/novara-backend/.bot_key   (optional, wird sonst automatisch gefunden)
//   GROQ_API_KEY=...       fuer den Ticket-Assistenten (console.groq.com)
//   GROQ_MODEL=openai/gpt-oss-120b   (optional)
const fs = require('fs');
const path = require('path');
const {
  Client, GatewayIntentBits, Partials, ActivityType, ChannelType, PermissionFlagsBits,
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, REST, Routes,
} = require('discord.js');

// ---------- Einstellungen ----------
function loadEnv() {
  const file = path.join(__dirname, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '');
  }
}
loadEnv();
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const BACKEND = (process.env.BACKEND_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const WEBSITE = process.env.WEBSITE_URL || 'https://granit-client.de';
const TIKTOK = process.env.TIKTOK_URL || 'https://www.tiktok.com/@granitclient';
const STATE_FILE = path.join(__dirname, 'state.json');
const ORANGE = 0xE8833A;

if (!TOKEN || !GUILD_ID) {
  console.error('DISCORD_TOKEN und GUILD_ID fehlen in .env – siehe ANLEITUNG.md');
  process.exit(1);
}

let state = { postedNews: [], postedRelease: null };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch { /* erster Start */ }
const saveState = () => fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));

async function backend(p) {
  const r = await fetch(BACKEND + p, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Backend ${r.status}`);
  return r.json();
}

// Schluessel fuer /verify und Rollen – legt das Backend in ~/novara-backend/.bot_key ab
function botKey() {
  if (process.env.BOT_KEY) return process.env.BOT_KEY;
  const files = [process.env.BOT_KEY_FILE, path.join(require('os').homedir(), 'novara-backend', '.bot_key')].filter(Boolean);
  for (const f of files) { try { const k = fs.readFileSync(f, 'utf8').trim(); if (k) return k; } catch { /* weiter */ } }
  return '';
}
async function botApi(method, p, body) {
  const key = botKey();
  if (!key) throw new Error('Kein Bot-Schlüssel gefunden (~/novara-backend/.bot_key) – Backend neu einrichten');
  const r = await fetch(BACKEND + p, { method, headers: { 'X-Granit-Bot': key, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Backend ${r.status}`);
  return j;
}

// ---------- Server-Aufbau ----------
// Reihenfolge = Rangfolge (oben = hoechste Rolle)
const ROLES = [
  { name: 'Inhaber', color: 0xFF4D4D, hoist: true },
  { name: 'Admin', color: 0xE5484D, hoist: true },
  { name: 'Moderator', color: 0x3B82F6, hoist: true },
  { name: 'Supporter', color: 0x22C55E, hoist: true },
  { name: 'Team', color: 0xE8833A, hoist: false },
  { name: 'Creator', color: 0xC084FC, hoist: true },
  { name: 'VIP', color: 0xFFC94A, hoist: true },
  { name: 'Verifiziert', color: 0x5EEAD4, hoist: false },
  { name: 'Spieler', color: 0x3DDC84, hoist: false },
];
// Backend-Rolle -> Discord-Rollen
const ROLE_MAP = { owner: ['Inhaber', 'Team'], admin: ['Admin', 'Team'], mod: ['Moderator', 'Team'], supporter: ['Supporter', 'Team'], vip: ['VIP'], creator: ['Creator'] };
const MANAGED = ['Inhaber', 'Admin', 'Moderator', 'Supporter', 'Team', 'Creator', 'VIP', 'Verifiziert'];
const LAYOUT = [
  { category: 'Info', channels: [
    { name: 'willkommen', readOnly: true, topic: 'Schön, dass du da bist.' },
    { name: 'regeln', readOnly: true, topic: 'Bitte einmal lesen.' },
    { name: 'ankündigungen', readOnly: true, topic: 'Neue Versionen und News aus dem Launcher.' },
    { name: 'download', readOnly: true, topic: `Granit gibt es auf ${WEBSITE}` },
    { name: 'verifizieren', topic: 'Schreib /verify und gib den Code im Launcher ein.' },
  ] },
  { category: 'Community', channels: [
    { name: 'chat' },
    { name: 'mitspieler-suche', topic: 'Such Leute für Server oder deine Welt (Granit → Freunde → Welt teilen).' },
    { name: 'screenshots', topic: 'Zeig deine Bauten. Im Spiel F2 drücken.' },
    { name: 'clips' },
    { name: 'rüstungsständer', topic: 'Zeig deine eingerichteten Rüstungsständer (Schleichen + Rechtsklick).' },
  ] },
  { category: 'Hilfe', channels: [
    { name: 'support', topic: 'Ticket öffnen: Knopf unten oder /ticket.' },
    { name: 'hilfe', topic: 'Fragen zum Client oder Launcher.' },
    { name: 'fehler-melden', topic: 'Version, Minecraft-Version und was passiert ist.' },
    { name: 'vorschläge' },
  ] },
  { category: 'Creator', channels: [
    { name: 'creator-codes', readOnly: true, topic: 'Codes eingeben: Launcher → Shop → Creator-Code.' },
    { name: 'creator-chat', roles: ['Creator', 'Team'] },
  ] },
  { category: 'Team', channels: [{ name: 'team-intern', roles: ['Team'] }] },
  { category: 'Sprache', channels: [{ name: 'Talk 1', voice: true }, { name: 'Talk 2', voice: true }, { name: 'Spielen', voice: true }] },
];

// Emojis vor Kanal- und Kategorienamen (z. B. "👋・willkommen"); gesucht wird immer ohne Emoji
const CH_EMOJI = {
  willkommen: '👋', regeln: '📜', 'ankündigungen': '📢', download: '⬇️', verifizieren: '✅',
  chat: '💬', 'mitspieler-suche': '🤝', screenshots: '📸', clips: '🎬', 'rüstungsständer': '🛡️',
  support: '🎫', hilfe: '❓', 'fehler-melden': '🐛', 'vorschläge': '💡',
  'creator-codes': '🏷️', 'creator-chat': '🎥', 'team-intern': '🔒',
  'Talk 1': '🔊', 'Talk 2': '🔊', Spielen: '🎮',
};
const CAT_EMOJI = { Info: '📌', Community: '🌍', Hilfe: '🆘', Creator: '⭐', Team: '🛠️', Sprache: '🎙️' };
const bare = (n) => String(n || '').replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
const fancy = (n, voice) => (CH_EMOJI[n] ? `${CH_EMOJI[n]}${voice ? ' ' : '・'}${n}` : n);
const fancyCat = (n) => (CAT_EMOJI[n] ? `${CAT_EMOJI[n]} ${n}` : n);
const findText = (guild, name) => guild.channels.cache.find((c) => c.type === ChannelType.GuildText && bare(c.name) === bare(name));

/** Vorhandene Kanaele/Kategorien einmalig mit Emoji versehen. */
async function decorate(guild) {
  await guild.channels.fetch();
  for (const group of LAYOUT) {
    const cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && bare(c.name) === bare(group.category));
    if (cat && cat.name === group.category) await cat.setName(fancyCat(group.category)).catch(() => {});
    for (const ch of group.channels) {
      const type = ch.voice ? ChannelType.GuildVoice : ChannelType.GuildText;
      const c = guild.channels.cache.find((x) => x.type === type && bare(x.name) === bare(ch.name));
      if (c && c.name === ch.name && CH_EMOJI[ch.name]) await c.setName(fancy(ch.name, ch.voice)).catch(() => {});
    }
  }
}

const RULES = [
  '🤝 Sei freundlich. Keine Beleidigungen, kein Mobbing, kein Spam.',
  '🚫 Keine Cheats, Hacks oder geknackte Accounts – weder hier noch auf Servern.',
  '📣 Werbung für andere Clients oder Server nur nach Absprache mit dem Team.',
  '🐛 Fehler bitte in #fehler-melden mit Version und Beschreibung.',
  '👑 Das Team hat das letzte Wort.',
];

async function setupGuild(guild) {
  const log = [];
  await guild.roles.fetch();
  const roles = {};
  for (const r of ROLES) {
    let role = guild.roles.cache.find((x) => x.name === r.name);
    if (!role) { role = await guild.roles.create({ name: r.name, color: r.color, hoist: r.hoist, reason: 'Granit-Einrichtung' }); log.push(`Rolle ${r.name}`); }
    roles[r.name] = role;
  }
  // Rollen sortieren (unter der Bot-Rolle, in der Reihenfolge von ROLES)
  try {
    const top = guild.members.me.roles.highest.position;
    await guild.roles.setPositions(ROLES.map((r, i) => ({ role: roles[r.name].id, position: Math.max(1, top - 1 - i) })));
  } catch (e) { log.push('(Rollen-Reihenfolge bitte von Hand: Bot-Rolle ganz nach oben ziehen)'); }
  await guild.channels.fetch();
  const everyone = guild.roles.everyone;
  for (const group of LAYOUT) {
    let cat = guild.channels.cache.find((c) => c.type === ChannelType.GuildCategory && bare(c.name) === bare(group.category));
    const catPerms = group.category === 'Team' ? [{ id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] }, { id: roles.Team.id, allow: [PermissionFlagsBits.ViewChannel] }] : [];
    if (!cat) { cat = await guild.channels.create({ name: fancyCat(group.category), type: ChannelType.GuildCategory, permissionOverwrites: catPerms }); log.push(`Kategorie ${group.category}`); }
    for (const ch of group.channels) {
      const type = ch.voice ? ChannelType.GuildVoice : ChannelType.GuildText;
      if (guild.channels.cache.find((c) => bare(c.name) === bare(ch.name) && c.type === type)) continue;
      const perms = [];
      if (ch.readOnly) perms.push({ id: everyone.id, deny: [PermissionFlagsBits.SendMessages] }, { id: roles.Team.id, allow: [PermissionFlagsBits.SendMessages] });
      if (ch.roles) {
        perms.push({ id: everyone.id, deny: [PermissionFlagsBits.ViewChannel] });
        for (const rn of ch.roles) perms.push({ id: roles[rn].id, allow: [PermissionFlagsBits.ViewChannel] });
      }
      await guild.channels.create({ name: fancy(ch.name, ch.voice), type, parent: cat.id, topic: ch.topic, permissionOverwrites: perms.length ? perms : undefined });
      log.push(`#${ch.name}`);
    }
  }
  // Begrüßung, Regeln, Download – nur einmal posten
  const post = async (name, payload) => {
    const ch = findText(guild, name);
    if (!ch) return;
    const msgs = await ch.messages.fetch({ limit: 10 }).catch(() => null);
    if (msgs && msgs.some((m) => m.author.id === guild.client.user.id)) return;
    await ch.send(payload);
  };
  await post('regeln', { embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('📜 Regeln').setDescription(RULES.map((r, i) => `**${i + 1}.** ${r}`).join('\n'))] });
  await post('download', { embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('⬇️ Granit Client')
    .setDescription('🪨 Launcher für Windows mit Granit für 1.21.4, 1.21.11 und 26.3 – Module, Cosmetics, Emotes, Freunde und Welten teilen.')],
  components: [linkRow()] });
  await post('verifizieren', { embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('🔗 Discord mit Granit verknüpfen')
    .setDescription('1️⃣ Schreib hier **/verify** – du bekommst einen Code, den nur du siehst.\n2️⃣ Öffne den Granit Launcher → **Einstellungen → Discord** und gib den Code ein.\n3️⃣ Fertig 🎉 Du bekommst automatisch deine Rollen (VIP, Creator, Team …).')] });
  await post('willkommen', { embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('👋 Willkommen bei Granit')
    .setDescription(`⬇️ Hol dir den Launcher auf ${WEBSITE}\n📜 Lies kurz die Regeln\n💬 Und dann sag Hallo im Chat!`)], components: [linkRow()] });
  return log;
}

function linkRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Zur Website').setEmoji('🌐').setURL(WEBSITE),
    new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('TikTok').setEmoji('🎵').setURL(TIKTOK));
}

// ---------- Befehle ----------
const COMMANDS = [
  new SlashCommandBuilder().setName('online').setDescription('Wie viele Granit-Spieler gerade online sind'),
  new SlashCommandBuilder().setName('download').setDescription('Link zum Granit Launcher'),
  new SlashCommandBuilder().setName('news').setDescription('Die letzten Granit-News'),
  new SlashCommandBuilder().setName('creator').setDescription('Infos zu einem Creator-Code')
    .addStringOption((o) => o.setName('code').setDescription('Der Code').setRequired(true)),
  new SlashCommandBuilder().setName('tiktok').setDescription('Granit auf TikTok'),
  new SlashCommandBuilder().setName('verify').setDescription('Discord mit deinem Granit-Konto verknüpfen'),
  new SlashCommandBuilder().setName('einrichten').setDescription('Legt Kanäle, Rollen und Regeln an (nur Admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
].map((c) => c.toJSON()).concat(require('./tickets').COMMANDS, require('./voice').COMMANDS, require('./features').COMMANDS, require('./radio').COMMANDS);

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildVoiceStates], partials: [Partials.GuildMember] });
const TICKETS = require('./tickets').setup({ client, GUILD_ID, botApi, state, saveState,
  groqKey: () => process.env.GROQ_API_KEY || '', groqModel: () => process.env.GROQ_MODEL || 'openai/gpt-oss-120b' });
client.on('messageCreate', (m) => TICKETS.onMessage(m));
const VOICE = require('./voice').setup({ client, GUILD_ID, state, saveState });
client.on('voiceStateUpdate', (o, n) => VOICE.onVoice(o, n).catch((e) => console.error('[voice]', e.message)));
const FEATURES = require('./features').setup({ client, GUILD_ID, state, saveState, botApi });
const RADIO = require('./radio').setup({ client, GUILD_ID, state, saveState });
client.on('messageCreate', (m) => FEATURES.onMessage(m).catch(() => {}));

client.once('clientReady', async () => {
  console.log(`[bot] angemeldet als ${client.user.tag}`);
  try {
    await new REST().setToken(TOKEN).put(Routes.applicationGuildCommands(client.user.id, GUILD_ID), { body: COMMANDS });
    console.log('[bot] Befehle registriert');
  } catch (e) { console.error('[bot] Befehle:', e.message); }
  tick();
  setInterval(tick, 60_000);
  seasonAvatar();
  if (!botKey()) console.warn('[bot] Kein Bot-Schlüssel gefunden – /verify geht erst nach dem Backend-Update (setup.sh)');
  setTimeout(syncAll, 5000);
  setTimeout(() => { const g = client.guilds.cache.get(GUILD_ID); if (g) decorate(g).catch((e) => console.error('[bot] Emojis:', e.message)); }, 10000);
  setTimeout(() => VOICE.cleanup().catch(() => {}), 8000);
  setTimeout(() => RADIO.onReady().catch(() => {}), 5000);
  setInterval(discordActions, 5000);
  setInterval(syncAll, 120_000);
  setInterval(seasonAvatar, 6 * 60 * 60 * 1000);
});

client.on('interactionCreate', async (it) => {
  try { if (await TICKETS.onInteraction(it) || await VOICE.onInteraction(it) || await FEATURES.onInteraction(it) || await RADIO.onInteraction(it)) return; } catch (e) {
    console.error('[ticket]', e);
    const msg = 'Da ist etwas schiefgegangen.';
    if (it.deferred || it.replied) it.editReply(msg).catch(() => {}); else if (it.isRepliable()) it.reply({ content: msg, ephemeral: true }).catch(() => {});
    return;
  }
  if (!it.isChatInputCommand()) return;
  try {
    if (it.commandName === 'online') {
      const n = await backend('/api/news').then((d) => d.online).catch(() => null);
      return it.reply(n === null ? 'Der Granit-Dienst ist gerade nicht erreichbar.' : `Gerade ${n === 1 ? 'ist **1** Spieler' : `sind **${n}** Spieler`} mit Granit online (Spiel oder Launcher).`);
    }
    if (it.commandName === 'tiktok') return it.reply({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle('🎵 Granit auf TikTok').setDescription(`Folg uns für neue Features, Cosmetics und Gewinnspiele: **@granitclient**\n${TIKTOK}`)], components: [linkRow()] });
    if (it.commandName === 'download') return it.reply({ content: `⬇️ Den Launcher gibt es auf ${WEBSITE}`, components: [linkRow()] });
    if (it.commandName === 'news') {
      const d = await backend('/api/news');
      const list = (d.news || []).slice(0, 3);
      if (!list.length) return it.reply('Noch keine News.');
      return it.reply({ embeds: list.map((n) => new EmbedBuilder().setColor(ORANGE).setTitle(n.title).setDescription(n.text || '').setFooter({ text: n.date || '' })) });
    }
    if (it.commandName === 'creator') {
      const code = it.options.getString('code').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const r = await fetch(`${BACKEND}/api/creator/${encodeURIComponent(code)}`).then((x) => x.json()).catch(() => null);
      if (!r || r.error) return it.reply({ content: `❌ Den Code **${code}** gibt es nicht.`, ephemeral: true });
      return it.reply(`**${r.code}** gehört zu **${r.name}** – ${r.discount} % Rabatt auf alles im Shop. Eingeben: Launcher → Shop → Creator-Code.`);
    }
    if (it.commandName === 'verify') {
      await it.deferReply({ ephemeral: true });
      const r = await botApi('POST', '/api/discord/bot/code', { discordId: it.user.id, discordName: it.user.globalName || it.user.username });
      await it.editReply({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(`🔑 Dein Code: ${r.code}`)
        .setDescription(`Öffne den **Granit Launcher → Einstellungen → Discord** und gib den Code dort ein.\nDer Code gilt 10 Minuten.${r.linkedTo ? `\n\nDieser Discord ist schon mit **${r.linkedTo}** verknüpft – mit dem neuen Code wechselst du das Konto.` : ''}`)] });
      waitForLink(it, r.code);
      return;
    }
    if (it.commandName === 'einrichten') {
      if (!it.memberPermissions.has(PermissionFlagsBits.Administrator)) return it.reply({ content: '🔒 Nur für Admins.', ephemeral: true });
      await it.deferReply({ ephemeral: true });
      const log = await setupGuild(it.guild);
      return it.editReply(log.length ? `Fertig. Neu angelegt: ${log.join(', ')}` : 'Alles war schon da – nichts geändert.');
    }
  } catch (e) {
    console.error('[bot]', e);
    const msg = 'Da ist etwas schiefgegangen.';
    if (it.deferred || it.replied) it.editReply(msg).catch(() => {}); else it.reply({ content: msg, ephemeral: true }).catch(() => {});
  }
});

// Nach /verify alle 4 s nachsehen, ob der Code im Launcher eingegeben wurde
function waitForLink(it, code) {
  const started = Date.now();
  const t = setInterval(async () => {
    if (Date.now() - started > 10 * 60 * 1000) { clearInterval(t); return; }
    const r = await botApi('GET', '/api/discord/bot/code/' + code).catch(() => null);
    if (!r || r.status === 'waiting') return;
    clearInterval(t);
    if (r.status !== 'linked') return;
    const member = await it.guild.members.fetch(it.user.id).catch(() => null);
    if (member) await applyRoles(member, r.roles || [], true).catch((e) => console.error('[bot] Rollen:', e.message));
    if (member && r.name) await setNick(member, r.name);
    it.followUp({ content: `✅ Verknüpft mit **${r.name || 'deinem Granit-Konto'}**. Deine Rollen sind gesetzt. 🎉`, ephemeral: true }).catch(() => {});
  }, 4000);
}

// Discord-Nickname = Minecraft-Name (geht nicht beim Server-Besitzer oder bei hoeheren Rollen als der Bot)
async function setNick(member, name) {
  if (!name || member.displayName === name || !member.manageable) return;
  await member.setNickname(name, 'Granit: Minecraft-Name').catch(() => {});
}

// Strafen aus dem Launcher/Team-Panel auf Discord umsetzen (z. B. Timeout)
async function discordActions() {
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild || !botKey()) return;
  const r = await botApi('GET', '/api/bot/actions').catch(() => null);
  if (!r || !r.actions || !r.actions.length) return;
  for (const a of r.actions) {
    try {
      const m = await guild.members.fetch(a.discordId).catch(() => null);
      if (!m) continue;
      if (a.type === 'timeout') await m.timeout(a.minutes ? a.minutes * 60 * 1000 : null, a.reason || 'Granit-Timeout');
      console.log(`[bot] ${a.type} für ${m.user.tag}: ${a.minutes || 0} min`);
    } catch (e) { console.error('[bot] Aktion:', e.message); }
  }
  await botApi('POST', '/api/bot/actions/done', { ids: r.actions.map((a) => a.id) }).catch(() => {});
}

// Rollen eines Mitglieds an das Granit-Konto anpassen (nur die Rollen, die der Bot verwaltet)
async function applyRoles(member, backendRoles, linked) {
  const want = new Set(linked ? ['Verifiziert'] : []);
  for (const r of backendRoles) for (const n of ROLE_MAP[r] || []) want.add(n);
  const add = [], remove = [];
  for (const name of MANAGED) {
    const role = member.guild.roles.cache.find((x) => x.name === name);
    if (!role || !role.editable) continue;
    const has = member.roles.cache.has(role.id);
    if (want.has(name) && !has) add.push(role);
    if (!want.has(name) && has) remove.push(role);
  }
  if (add.length) await member.roles.add(add, 'Granit-Konto');
  if (remove.length) await member.roles.remove(remove, 'Granit-Konto');
  return add.length + remove.length;
}

// Alle 2 Minuten: Rollen aller Mitglieder mit dem Backend abgleichen
let syncing = false;
async function syncAll() {
  if (syncing) return;
  syncing = true;
  try {
    const guild = client.guilds.cache.get(GUILD_ID);
    if (!guild) return;
    const { links } = await botApi('GET', '/api/discord/bot/links');
    const byId = new Map(links.map((l) => [l.discordId, l]));
    const members = await guild.members.fetch();
    let changed = 0;
    for (const m of members.values()) {
      if (m.user.bot) continue;
      const l = byId.get(m.id);
      const managedHas = m.roles.cache.some((r) => MANAGED.includes(r.name));
      if (!l && !managedHas) continue;
      // Team-Rollen, die jemand von Hand bekommen hat und der kein Granit-Konto verknuepft hat, nicht anfassen
      if (!l && !m.roles.cache.some((r) => r.name === 'Verifiziert')) continue;
      changed += await applyRoles(m, l ? l.roles : [], !!l).catch(() => 0);
      if (l && l.name) await setNick(m, l.name);
    }
    if (changed) console.log(`[bot] Rollen abgeglichen (${changed} Änderungen)`);
  } catch (e) { console.error('[bot] Rollen-Abgleich:', e.message); }
  finally { syncing = false; }
}

// Weihnachtszeit (1.12.–6.1.): Bot-Profilbild mit Mütze, danach wieder das normale Logo
async function seasonAvatar() {
  const d = new Date();
  const xmas = d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
  const want = xmas ? 'weihnachten' : 'normal';
  if ((state.avatar || 'normal') === want) return;
  const file = path.join(__dirname, `avatar-${want}.png`);
  if (!fs.existsSync(file)) return;
  try {
    await client.user.setAvatar(fs.readFileSync(file));
    state.avatar = want; saveState();
    console.log(`[bot] Profilbild: ${want}`);
  } catch (e) { console.warn('[bot] Profilbild ändern ging nicht:', e.message); }
}

// Neue Mitglieder: Rolle "Spieler" und Begrüßung
client.on('guildMemberAdd', async (m) => {
  if (m.guild.id !== GUILD_ID) return;
  const role = m.guild.roles.cache.find((r) => r.name === 'Spieler');
  if (role) m.roles.add(role).catch(() => {});
  const ch = findText(m.guild, 'willkommen');
  if (ch) ch.send({ content: `${m}`, embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(`Willkommen auf dem Granit-Server, ${m.displayName}! 👋`)
    .setDescription(`Du bist Mitglied **#${m.guild.memberCount}**.\n\n⬇️ Den Launcher gibt es auf ${WEBSITE}\n🔗 Verknüpfe dein Granit-Konto mit **/verify**\n🎫 Hilfe bekommst du mit **/ticket**`)
    .setThumbnail(m.user.displayAvatarURL())], components: [linkRow()] }).catch(() => {});
});

// Jede Minute: Status mit Online-Zahl, neue News und Versionen posten
async function tick() {
  let d;
  try { d = await backend('/api/news'); } catch { client.user.setPresence({ status: 'idle', activities: [{ name: 'Granit-Dienst offline', type: ActivityType.Watching }] }); return; }
  client.user.setPresence({ status: 'online', activities: [{ name: `${d.online} Spieler online`, type: ActivityType.Watching }] });
  const guild = client.guilds.cache.get(GUILD_ID);
  const ch = guild && findText(guild, 'ankündigungen');
  if (!ch) return;
  const fresh = (d.news || []).filter((n) => !state.postedNews.includes(`${n.date}|${n.title}`)).reverse();
  // Beim allerersten Start nichts nachholen, nur merken
  if (!state.initialized) {
    state.postedNews = (d.news || []).map((n) => `${n.date}|${n.title}`);
    state.postedRelease = d.release && d.release.version;
    state.initialized = true;
    return saveState();
  }
  for (const n of fresh) {
    await ch.send({ embeds: [new EmbedBuilder().setColor(ORANGE).setTitle(n.title).setDescription(n.text || '').setFooter({ text: n.date || '' })], components: [linkRow()] }).catch(() => {});
    state.postedNews.push(`${n.date}|${n.title}`);
  }
  state.postedNews = state.postedNews.slice(-100);
  if (d.release && d.release.version && d.release.version !== state.postedRelease) {
    // Die News "Granit X ist da" kommt vom Backend schon mit – hier nur merken
    state.postedRelease = d.release.version;
  }
  saveState();
}

client.login(TOKEN);
