// 24/7-Radio: der Bot sitzt dauerhaft in einem Sprachkanal und spielt einen Internet-Radiosender.
// Nach Neustarts, Verbindungsabbruechen oder Stream-Aussetzern verbindet er sich von selbst neu.
'use strict';
const https = require('https');
const http = require('http');
const {
  ChannelType, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  StringSelectMenuBuilder, SlashCommandBuilder,
} = require('discord.js');

let V = null;
try { V = require('@discordjs/voice'); } catch { /* Pakete fehlen -> Radio aus */ }

const STATIONS = {
  iloveradio: { name: 'I LOVE RADIO', emoji: '📻', url: 'https://streams.ilovemusic.de/iloveradio1.mp3' },
  hits: { name: 'I♥HITS 2026', emoji: '🔥', url: 'https://streams.ilovemusic.de/iloveradio109.mp3' },
  dance: { name: 'I♥DANCE', emoji: '💃', url: 'https://streams.ilovemusic.de/iloveradio2.mp3' },
  party: { name: 'I♥PARTY HARD', emoji: '🎉', url: 'https://streams.ilovemusic.de/iloveradio14.mp3' },
  hiphop: { name: 'I♥HIP HOP', emoji: '🎤', url: 'https://streams.ilovemusic.de/iloveradio3.mp3' },
  deutschrap: { name: 'I♥DEUTSCHRAP', emoji: '🇩🇪', url: 'https://streams.ilovemusic.de/iloveradio6.mp3' },
  chillhop: { name: 'I♥CHILLHOP', emoji: '🌙', url: 'https://streams.ilovemusic.de/iloveradio17.mp3' },
  lofi: { name: 'Lofi', emoji: '☕', url: 'https://stream.laut.fm/lofi' },
  gaming: { name: 'Gaming', emoji: '🎮', url: 'https://stream.laut.fm/gaming' },
  einslive: { name: '1LIVE', emoji: '📡', url: 'https://wdr-1live-live.icecastssl.wdr.de/wdr/1live/live/mp3/128/stream.mp3' },
};
const choices = Object.entries(STATIONS).map(([k, s]) => ({ name: `${s.emoji} ${s.name}`, value: k }));

const COMMANDS = [
  new SlashCommandBuilder().setName('radio').setDescription('24/7-Radio im Sprachkanal')
    .addSubcommand((s) => s.setName('start').setDescription('Radio in einem Sprachkanal starten (Team)')
      .addChannelOption((o) => o.setName('kanal').setDescription('Sprachkanal').addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice).setRequired(true))
      .addStringOption((o) => o.setName('sender').setDescription('Sender').setRequired(false).addChoices(...choices)))
    .addSubcommand((s) => s.setName('sender').setDescription('Sender wechseln (Team)')
      .addStringOption((o) => o.setName('sender').setDescription('Sender').setRequired(true).addChoices(...choices)))
    .addSubcommand((s) => s.setName('lautstaerke').setDescription('Lautstärke ändern (Team)')
      .addIntegerOption((o) => o.setName('prozent').setDescription('1–100').setRequired(true).setMinValue(1).setMaxValue(100)))
    .addSubcommand((s) => s.setName('info').setDescription('Was läuft gerade?'))
    .addSubcommand((s) => s.setName('stop').setDescription('Radio beenden (Team)')),
].map((c) => c.toJSON());

function setup({ client, GUILD_ID, state, saveState }) {
  state.radio = state.radio || { channelId: null, station: 'iloveradio', volume: 40 };
  const R = state.radio;
  let player = null, conn = null, resource = null, retry = null, nowTitle = '', fails = 0;
  const isTeam = (m) => m && (m.permissions.has(PermissionFlagsBits.ManageMessages) || m.roles.cache.some((r) => r.name === 'Team'));

  function guild() { return client.guilds.cache.get(GUILD_ID); }

  // Stream selbst holen (ffmpeg-static stuerzt bei https-Adressen ab) und als Datenstrom an ffmpeg geben
  let src = null;
  function openStream(url, hops = 0) {
    return new Promise((resolve, reject) => {
      const lib = url.startsWith('https') ? https : http;
      const req = lib.get(url, { headers: { 'User-Agent': 'GranitBot/1.0' }, timeout: 15000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) { res.destroy(); return resolve(openStream(new URL(res.headers.location, url).toString(), hops + 1)); }
        if (res.statusCode !== 200) { res.destroy(); return reject(new Error('HTTP ' + res.statusCode)); }
        resolve(res);
      });
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    });
  }
  let playSeq = 0;
  async function play() {
    if (!V || !player) return;
    const seq = ++playSeq;
    const st = STATIONS[R.station] || STATIONS.iloveradio;
    try {
      const stream = await openStream(st.url);
      if (seq !== playSeq) { stream.destroy(); return; }
      if (src) src.destroy();
      src = stream;
      stream.on('error', () => {});
      resource = V.createAudioResource(stream, { inputType: V.StreamType.Arbitrary, inlineVolume: true });
      resource.volume.setVolume((R.volume || 40) / 100);
      player.play(resource);
    } catch (e) { console.error('[radio] Stream:', e.message); if (R.channelId) setTimeout(play, 15000); }
  }
  function later(ms) { clearTimeout(retry); retry = setTimeout(() => { if (R.channelId) connect().catch(() => later(30000)); }, ms); }

  async function connect() {
    if (!V) throw new Error('Radio-Pakete fehlen (npm i @discordjs/voice opusscript ffmpeg-static)');
    const g = guild();
    const ch = g && await g.channels.fetch(R.channelId).catch(() => null);
    if (!ch) { R.channelId = null; saveState(); throw new Error('Sprachkanal nicht gefunden'); }
    if (conn) { try { conn.destroy(); } catch { /* egal */ } }
    conn = V.joinVoiceChannel({ channelId: ch.id, guildId: g.id, adapterCreator: g.voiceAdapterCreator, selfDeaf: true });
    if (!player) {
      player = V.createAudioPlayer({ behaviors: { noSubscriber: V.NoSubscriberBehavior.Play } });
      player.on(V.AudioPlayerStatus.Idle, () => { if (R.channelId) { fails++; setTimeout(play, Math.min(30000, 2000 * fails)); } });
      player.on(V.AudioPlayerStatus.Playing, () => { fails = 0; });
      player.on('error', (e) => console.error('[radio] Player:', e.message));
    }
    conn.subscribe(player);
    conn.on(V.VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([V.entersState(conn, V.VoiceConnectionStatus.Signalling, 5000), V.entersState(conn, V.VoiceConnectionStatus.Connecting, 5000)]);
      } catch { try { conn.destroy(); } catch { /* egal */ } conn = null; later(10000); }
    });
    await V.entersState(conn, V.VoiceConnectionStatus.Ready, 20000);
    if (ch.type === ChannelType.GuildStageVoice) g.members.me.voice.setSuppressed(false).catch(() => {});
    play();
    updateTitle();
  }

  function stop() {
    R.channelId = null; saveState();
    clearTimeout(retry);
    playSeq++; if (src) { src.destroy(); src = null; }
    if (player) player.stop(true);
    if (conn) { try { conn.destroy(); } catch { /* egal */ } conn = null; }
    nowTitle = '';
  }

  // Titel aus dem Stream lesen (ICY-Metadaten) und als Bot-Status zeigen
  function icyTitle(url, hops = 0) {
    return new Promise((resolve) => {
      const lib = url.startsWith('https') ? https : http;
      const req = lib.get(url, { headers: { 'Icy-MetaData': '1', 'User-Agent': 'GranitBot/1.0' }, timeout: 8000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 4) { res.destroy(); return resolve(icyTitle(new URL(res.headers.location, url).toString(), hops + 1)); }
        const metaint = Number(res.headers['icy-metaint']);
        if (!metaint) { res.destroy(); return resolve(''); }
        let buf = Buffer.alloc(0);
        res.on('data', (d) => {
          buf = Buffer.concat([buf, d]);
          if (buf.length > metaint) {
            const len = buf[metaint] * 16;
            if (buf.length >= metaint + 1 + len) {
              const meta = buf.slice(metaint + 1, metaint + 1 + len).toString('utf8');
              const m = /StreamTitle='([^']*)'/.exec(meta);
              res.destroy(); resolve(m ? m[1].trim() : '');
            }
          }
          if (buf.length > metaint + 5000) { res.destroy(); resolve(''); }
        });
        res.on('error', () => resolve(''));
      });
      req.on('error', () => resolve(''));
      req.on('timeout', () => { req.destroy(); resolve(''); });
    });
  }
  async function updateTitle() {
    if (!R.channelId) return;
    const st = STATIONS[R.station] || STATIONS.iloveradio;
    nowTitle = await icyTitle(st.url).catch(() => '');
  }
  setInterval(() => updateTitle().catch(() => {}), 30000).unref();

  function panel() {
    const st = STATIONS[R.station] || STATIONS.iloveradio;
    return {
      embeds: [new EmbedBuilder().setColor(0x1DB954).setTitle(`${st.emoji} ${st.name}`)
        .setDescription(`${nowTitle ? `🎵 **${nowTitle}**\n` : ''}Läuft 24/7 in <#${R.channelId}> · Lautstärke ${R.volume}%`)],
      components: [
        new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('rd:station').setPlaceholder('Sender wechseln …')
          .addOptions(Object.entries(STATIONS).map(([k, s]) => ({ label: s.name, value: k, emoji: s.emoji, default: k === R.station })))),
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('rd:vol:-10').setLabel('Leiser').setEmoji('🔉').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('rd:vol:10').setLabel('Lauter').setEmoji('🔊').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('rd:stop').setLabel('Stopp').setEmoji('⏹').setStyle(ButtonStyle.Danger)),
      ],
    };
  }

  async function onReady() {
    if (!V) { console.warn('[radio] @discordjs/voice fehlt – Radio aus'); return; }
    if (R.channelId) connect().then(() => console.log('[radio] läuft wieder')).catch((e) => { console.error('[radio]', e.message); later(30000); });
  }

  function setVolume(v) {
    R.volume = Math.max(1, Math.min(100, v)); saveState();
    if (resource && resource.volume) resource.volume.setVolume(R.volume / 100);
  }

  async function onInteraction(it) {
    if (it.isChatInputCommand() && it.commandName === 'radio') {
      const sub = it.options.getSubcommand();
      if (sub === 'info') {
        if (!R.channelId) return it.reply({ content: 'Das Radio ist gerade aus.', ephemeral: true }), true;
        await updateTitle().catch(() => {});
        await it.reply({ ...panel(), ephemeral: true });
        return true;
      }
      if (!isTeam(it.member)) return it.reply({ content: 'Nur das Team kann das Radio steuern.', ephemeral: true }), true;
      if (sub === 'start') {
        const ch = it.options.getChannel('kanal');
        R.channelId = ch.id; R.station = it.options.getString('sender') || R.station || 'iloveradio'; saveState();
        await it.deferReply();
        try { await connect(); await it.editReply(panel()); }
        catch (e) { await it.editReply(`Konnte nicht starten: ${e.message}`); }
        return true;
      }
      if (sub === 'sender') {
        R.station = it.options.getString('sender'); saveState();
        if (R.channelId) { play(); updateTitle().catch(() => {}); }
        await it.reply(R.channelId ? panel() : { content: 'Gespeichert – starte das Radio mit /radio start.', ephemeral: true });
        return true;
      }
      if (sub === 'lautstaerke') { setVolume(it.options.getInteger('prozent')); await it.reply({ content: `🔊 Lautstärke ${R.volume}%`, ephemeral: true }); return true; }
      if (sub === 'stop') { stop(); await it.reply('⏹ Radio gestoppt.'); return true; }
    }
    if ((it.isStringSelectMenu() && it.customId === 'rd:station') || (it.isButton() && it.customId.startsWith('rd:'))) {
      if (!isTeam(it.member)) return it.reply({ content: 'Nur das Team kann das Radio steuern.', ephemeral: true }), true;
      if (it.customId === 'rd:stop') { stop(); await it.update({ content: '⏹ Radio gestoppt.', embeds: [], components: [] }); return true; }
      if (it.customId.startsWith('rd:vol:')) setVolume(R.volume + Number(it.customId.split(':')[2]));
      if (it.customId === 'rd:station') { R.station = it.values[0]; saveState(); play(); await updateTitle().catch(() => {}); }
      await it.update(panel());
      return true;
    }
    return false;
  }

  const nowText = () => { if (!R.channelId) return null; const st = STATIONS[R.station] || STATIONS.iloveradio; return `${st.emoji} ${nowTitle || st.name}`; };
  return { onReady, onInteraction, nowText };
}

module.exports = { setup, COMMANDS };
