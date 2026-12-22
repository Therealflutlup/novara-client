// Crash-Helfer: liest nach einem Absturz das Log und den Crash-Report und sagt in einfachen Worten, was los war.
'use strict';
const fs = require('fs');
const path = require('path');

function tail(file, bytes = 160_000) {
  try {
    const st = fs.statSync(file);
    const fd = fs.openSync(file, 'r');
    const len = Math.min(bytes, st.size);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, st.size - len);
    fs.closeSync(fd);
    return buf.toString('utf8');
  } catch { return ''; }
}

function newestCrash(dir, since) {
  try {
    const d = path.join(dir, 'crash-reports');
    const files = fs.readdirSync(d).filter((f) => f.endsWith('.txt')).map((f) => ({ f: path.join(d, f), t: fs.statSync(path.join(d, f)).mtimeMs }));
    files.sort((a, b) => b.t - a.t);
    return files[0] && files[0].t >= since - 5000 ? files[0].f : null;
  } catch { return null; }
}

const RULES = [
  { re: /OutOfMemoryError|Java heap space|GC overhead limit/i, title: 'Zu wenig Arbeitsspeicher',
    hint: 'Minecraft hatte nicht genug RAM. Erhöhe im Profil den Arbeitsspeicher (z. B. auf 6–8 GB) oder nimm ein paar große Mods heraus.' },
  { re: /Could not reserve enough space|Invalid maximum heap size|Error occurred during initialization of VM/i, title: 'Zu viel Arbeitsspeicher eingestellt',
    hint: 'Dein PC kann so viel RAM nicht hergeben. Stell im Profil weniger Arbeitsspeicher ein (meist 4–6 GB).' },
  { re: /has been compiled by a more recent version of the Java Runtime|UnsupportedClassVersionError/i, title: 'Falsche Java-Version',
    hint: 'Eine Mod braucht eine neuere Java-Version. Starte das Profil einfach neu – der Launcher lädt die passende Java-Version selbst.' },
  { re: /Incompatible mods? found|Mod resolution encountered|requires (?:version|any version)|depends on/i, title: 'Mods passen nicht zusammen', mods: true,
    hint: 'Eine oder mehrere Mods passen nicht zu dieser Minecraft-Version oder brauchen eine andere Mod. Unten steht, welche.' },
  { re: /Mixin apply (?:for mod|failed)|MixinApplyError|InvalidInjectionException/i, title: 'Eine Mod ist kaputt oder veraltet', mods: true,
    hint: 'Eine Mod verträgt sich nicht mit den anderen. Nimm die genannte Mod heraus oder aktualisiere sie.' },
  { re: /Pixel format not accelerated|GLFW error 65542|WGL: The driver does not appear to support OpenGL|OpenGL 3\.2/i, title: 'Grafiktreiber-Problem',
    hint: 'Dein Grafiktreiber ist zu alt oder fehlt. Installiere den neuesten Treiber von NVIDIA, AMD oder Intel und starte den PC neu.' },
  { re: /EXCEPTION_ACCESS_VIOLATION|SIGSEGV|A fatal error has been detected by the Java Runtime/i, title: 'Absturz im Grafik- oder Systemteil',
    hint: 'Das passiert meist durch Grafiktreiber oder Overlays (z. B. Discord-Overlay, MSI Afterburner). Treiber aktualisieren und Overlays testweise ausschalten.' },
  { re: /Failed to (?:download|verify)|ZipException|zip END header not found|Invalid or corrupt jarfile/i, title: 'Beschädigte Dateien',
    hint: 'Eine Spieldatei ist kaputt heruntergeladen. Starte das Profil nochmal – kaputte Dateien werden neu geladen.' },
];

function modNames(text) {
  const out = new Set();
  for (const m of text.matchAll(/Mod '([^']{2,60})' \(([a-z0-9_.-]{2,64})\)/g)) out.add(`${m[1]} (${m[2]})`);
  for (const m of text.matchAll(/(?:from mod|for mod) ([a-z0-9_.-]{2,64})/gi)) out.add(m[1]);
  return [...out].slice(0, 6);
}

/** @returns {null | {title, hint, mods, details, log, crash}} */
function analyze(instanceDir, startedAt) {
  const log = path.join(instanceDir, 'logs', 'novara-launcher.log');
  const crash = newestCrash(instanceDir, startedAt);
  const text = (crash ? tail(crash, 60_000) + '\n' : '') + tail(log);
  if (!text.trim()) return null;
  const rule = RULES.find((r) => r.re.test(text));
  const lines = text.split(/\r?\n/).filter((l) => /(ERROR|Exception|Caused by|FATAL|Description:)/.test(l)).slice(-6).map((l) => l.trim().slice(0, 220));
  return {
    title: rule ? rule.title : 'Minecraft ist abgestürzt',
    hint: rule ? rule.hint : 'Den genauen Grund kenne ich nicht. Unten stehen die letzten Fehler aus dem Log – den Log kannst du auch im Ticket mitschicken.',
    mods: rule && rule.mods ? modNames(text) : [],
    details: lines.join('\n'),
    log, crash,
  };
}

module.exports = { analyze };
