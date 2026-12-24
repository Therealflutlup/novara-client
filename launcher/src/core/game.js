'use strict';
// Eigener Spielstart: Minecraft, Bibliotheken, Assets und Java herunterladen und das Spiel direkt starten.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { spawn } = require('child_process');
const P = require('./paths');
const versions = require('./versions');
const { getJson, download, downloadAll, readJson, writeJson, sha1File } = require('./http');

const JAVA_ALL = process.env.NOVARA_JAVA_ALL || 'https://launchermeta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json';
const RESOURCES = process.env.NOVARA_RESOURCES || 'https://resources.download.minecraft.net';
const LIBRARIES = 'https://libraries.minecraft.net/';

function osName() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'darwin') return 'osx';
  return 'linux';
}

function ruleAllows(rules, features = {}) {
  if (!rules || !rules.length) return true;
  let allow = false;
  for (const rule of rules) {
    let match = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name !== osName()) match = false;
      if (rule.os.arch && rule.os.arch === 'x86' && process.arch !== 'ia32') match = false;
    }
    if (rule.features) {
      for (const [k, v] of Object.entries(rule.features)) if (!!features[k] !== v) match = false;
    }
    if (match) allow = rule.action === 'allow';
  }
  return allow;
}

/** "gruppe:name:version[:klassifikator]" -> Pfad im Bibliotheksordner */
function libPath(name) {
  const [group, artifact, version, classifier] = name.split(':');
  const file = `${artifact}-${version}${classifier ? '-' + classifier : ''}.jar`;
  return path.join(...group.split('.'), artifact, version, file);
}

function libKey(name) {
  const parts = name.split(':');
  return parts[0] + ':' + parts[1] + (parts[3] ? ':' + parts[3] : '');
}

async function versionJson(id) {
  const file = path.join(P.versions(), id, `${id}.json`);
  const entry = await versions.versionEntry(id).catch(() => null);
  if (entry) {
    if ((await sha1File(file)) !== entry.sha1) await download(entry.url, file, entry.sha1);
  } else if (!fs.existsSync(file)) {
    throw new Error(`Version ${id} nicht gefunden`);
  }
  return JSON.parse(await fsp.readFile(file, 'utf8'));
}

/** Vanilla-JSON mit Fabric-Profil zusammenfuehren. */
function merge(vanilla, fabric) {
  const seen = new Set();
  const libs = [];
  for (const l of [...(fabric.libraries || []), ...(vanilla.libraries || [])]) {
    const k = libKey(l.name);
    if (seen.has(k)) continue;
    seen.add(k);
    libs.push(l);
  }
  const args = {
    jvm: [...((vanilla.arguments && vanilla.arguments.jvm) || []), ...((fabric.arguments && fabric.arguments.jvm) || [])],
    game: [...((vanilla.arguments && vanilla.arguments.game) || []), ...((fabric.arguments && fabric.arguments.game) || [])],
  };
  return { ...vanilla, id: fabric.id, mainClass: fabric.mainClass, libraries: libs, arguments: args, jar: vanilla.id };
}

function javaPlatform() {
  if (process.platform === 'win32') return process.arch === 'arm64' ? 'windows-arm64' : process.arch === 'ia32' ? 'windows-x86' : 'windows-x64';
  if (process.platform === 'darwin') return process.arch === 'arm64' ? 'mac-os-arm64' : 'mac-os';
  return process.arch === 'ia32' ? 'linux-i386' : 'linux';
}

/** Passendes Java von Mojang herunterladen (einmalig). */
async function ensureJava(component, progress) {
  const dir = path.join(P.runtime(), component);
  const marker = path.join(dir, '.novara-ok');
  const exe = process.platform === 'win32' ? path.join(dir, 'bin', 'javaw.exe')
    : process.platform === 'darwin' ? path.join(dir, 'jre.bundle', 'Contents', 'Home', 'bin', 'java')
      : path.join(dir, 'bin', 'java');
  if (fs.existsSync(marker) && fs.existsSync(exe)) return exe;

  const all = await getJson(JAVA_ALL);
  const list = (all[javaPlatform()] || {})[component];
  if (!list || !list.length) throw new Error(`Kein Java (${component}) für dieses System verfügbar`);
  const manifest = await getJson(list[0].manifest.url);
  const tasks = [];
  const executables = [];
  for (const [rel, f] of Object.entries(manifest.files)) {
    const target = path.join(dir, rel);
    if (f.type === 'directory') await fsp.mkdir(target, { recursive: true });
    else if (f.type === 'file') {
      tasks.push({ url: f.downloads.raw.url, dest: target, sha1: f.downloads.raw.sha1 });
      if (f.executable) executables.push(target);
    }
  }
  await downloadAll(tasks, (d, t) => progress && progress(`Java wird geladen (${d}/${t}) …`, d / t), 12);
  if (process.platform !== 'win32') for (const e of executables) await fsp.chmod(e, 0o755).catch(() => {});
  await fsp.writeFile(marker, list[0].version.name || 'ok');
  return exe;
}

/**
 * Laedt alles fuer ein Profil herunter.
 * progress(text, anteil0bis1)
 */
async function prepare(profile, progress = () => {}) {
  progress(`Minecraft ${profile.version} wird vorbereitet …`, 0);
  const vanilla = await versionJson(profile.version);
  let merged = vanilla;
  if (profile.loader === 'fabric') {
    const loader = profile.loaderVersion || (await versions.fabricLoader(profile.version));
    const fabric = await versions.fabricProfile(profile.version, loader);
    await writeJson(path.join(P.versions(), fabric.id, `${fabric.id}.json`), fabric);
    merged = merge(vanilla, fabric);
  } else if (profile.loader === 'quilt') {
    const loader = profile.loaderVersion || (await versions.quiltLoader(profile.version));
    const quilt = await versions.quiltProfile(profile.version, loader);
    await writeJson(path.join(P.versions(), quilt.id, `${quilt.id}.json`), quilt);
    merged = merge(vanilla, quilt);
  }

  const libDir = P.libraries();
  const nativesDir = path.join(P.versions(), merged.id, 'natives');
  const classpath = [];
  const tasks = [];
  const nativeJars = [];

  for (const lib of merged.libraries) {
    if (!ruleAllows(lib.rules)) continue;
    const dl = lib.downloads || {};
    if (dl.artifact && dl.artifact.url) {
      const dest = path.join(libDir, dl.artifact.path || libPath(lib.name));
      tasks.push({ url: dl.artifact.url, dest, sha1: dl.artifact.sha1 });
      classpath.push(dest);
    } else if (!dl.artifact && !lib.natives) {
      const rel = libPath(lib.name);
      const base = lib.url || LIBRARIES;
      const dest = path.join(libDir, rel);
      tasks.push({ url: base.replace(/\/?$/, '/') + rel.split(path.sep).join('/'), dest, sha1: lib.sha1 });
      classpath.push(dest);
    }
    // Alte Versionen: native Dateien werden entpackt
    if (lib.natives && lib.natives[osName()] && dl.classifiers) {
      const cls = lib.natives[osName()].replace('${arch}', process.arch === 'ia32' ? '32' : '64');
      const n = dl.classifiers[cls];
      if (n) {
        const dest = path.join(libDir, n.path);
        tasks.push({ url: n.url, dest, sha1: n.sha1 });
        nativeJars.push({ file: dest, exclude: (lib.extract && lib.extract.exclude) || ['META-INF/'] });
      }
    }
  }

  // Spiel-Jar
  const jarId = merged.jar || vanilla.id;
  const clientJar = path.join(P.versions(), jarId, `${jarId}.jar`);
  tasks.push({ url: vanilla.downloads.client.url, dest: clientJar, sha1: vanilla.downloads.client.sha1 });
  classpath.push(clientJar);

  progress('Bibliotheken werden geladen …', 0.05);
  await downloadAll(tasks, (d, t) => progress(`Bibliotheken (${d}/${t}) …`, 0.05 + 0.25 * d / t));

  if (nativeJars.length) {
    const AdmZip = require('adm-zip');
    await fsp.mkdir(nativesDir, { recursive: true });
    for (const n of nativeJars) {
      const zip = new AdmZip(n.file);
      for (const e of zip.getEntries()) {
        if (e.isDirectory || n.exclude.some((x) => e.entryName.startsWith(x))) continue;
        await fsp.writeFile(path.join(nativesDir, path.basename(e.entryName)), e.getData());
      }
    }
  }

  // Assets
  const assetsDir = P.assets();
  const idx = vanilla.assetIndex;
  const idxFile = path.join(assetsDir, 'indexes', `${idx.id}.json`);
  await download(idx.url, idxFile, idx.sha1);
  const index = JSON.parse(await fsp.readFile(idxFile, 'utf8'));
  const assetTasks = [];
  for (const obj of Object.values(index.objects)) {
    const h = obj.hash;
    const dest = path.join(assetsDir, 'objects', h.slice(0, 2), h);
    if (fs.existsSync(dest)) continue;
    assetTasks.push({ url: `${RESOURCES}/${h.slice(0, 2)}/${h}`, dest, sha1: h });
  }
  if (assetTasks.length) {
    await downloadAll(assetTasks, (d, t) => progress(`Spieldateien (${d}/${t}) …`, 0.3 + 0.5 * d / t), 24);
  }
  // Sehr alte Versionen (vor 1.7) erwarten die Dateien unter ihrem echten Namen
  let gameAssets = assetsDir;
  const legacyCopy = index.virtual || index.map_to_resources;
  if (legacyCopy) {
    gameAssets = path.join(assetsDir, 'virtual', idx.id);
    for (const [name, obj] of Object.entries(index.objects)) {
      const dest = path.join(gameAssets, name);
      if (fs.existsSync(dest)) continue;
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      await fsp.copyFile(path.join(assetsDir, 'objects', obj.hash.slice(0, 2), obj.hash), dest).catch(() => {});
    }
  }

  // Logging-Konfiguration
  let loggingArg = null;
  if (vanilla.logging && vanilla.logging.client && vanilla.logging.client.file) {
    const lf = vanilla.logging.client.file;
    const dest = path.join(assetsDir, 'log_configs', lf.id);
    await download(lf.url, dest, lf.sha1);
    loggingArg = vanilla.logging.client.argument.replace('${path}', dest);
  }

  const component = (vanilla.javaVersion && vanilla.javaVersion.component) || 'jre-legacy';
  const javaPath = await ensureJava(component, (text, f) => progress(text, 0.8 + 0.15 * f));

  progress('Bereit zum Starten', 0.97);
  return { merged, classpath, nativesDir, assetIndex: idx.id, javaPath, loggingArg, gameAssets, mapToResources: !!index.map_to_resources };
}

function substitute(str, vars) {
  return str.replace(/\$\{([a-zA-Z_]+)\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function collect(list, features, out) {
  for (const a of list || []) {
    if (typeof a === 'string') out.push(a);
    else if (ruleAllows(a.rules, features)) out.push(...(Array.isArray(a.value) ? a.value : [a.value]));
  }
}

function buildArgs(prep, profile, account, opts = {}) {
  const instanceDir = P.instance(profile.id);
  const m = prep.merged;
  const vars = {
    natives_directory: prep.nativesDir,
    launcher_name: 'novara-launcher',
    launcher_version: '2.0',
    classpath: prep.classpath.join(path.delimiter),
    classpath_separator: path.delimiter,
    library_directory: P.libraries(),
    version_name: m.id,
    auth_player_name: account.name,
    game_directory: instanceDir,
    assets_root: P.assets(),
    game_assets: prep.gameAssets || P.assets(),
    assets_index_name: prep.assetIndex,
    auth_uuid: account.uuid,
    auth_access_token: account.accessToken,
    auth_session: account.accessToken,
    clientid: '',
    auth_xuid: account.xuid || '',
    user_type: 'msa',
    version_type: m.type || 'release',
    user_properties: '{}',
    resolution_width: String(opts.width || 854),
    resolution_height: String(opts.height || 480),
  };
  const features = { has_custom_resolution: !!(opts.width && opts.height), is_demo_user: false };
  // Quick Join: direkt auf einen Server verbinden
  const server = opts.server ? String(opts.server).trim() : '';
  const supportsQuickPlay = m.arguments && JSON.stringify(m.arguments.game || []).includes('quickPlayMultiplayer');
  if (server && supportsQuickPlay) {
    features.is_quick_play_multiplayer = true;
    vars.quickPlayMultiplayer = server.includes(':') ? server : server + ':25565';
  }

  const jvm = [];
  const game = [];
  if (m.arguments) {
    collect(m.arguments.jvm, features, jvm);
    collect(m.arguments.game, features, game);
  } else {
    jvm.push('-Djava.library.path=${natives_directory}', '-cp', '${classpath}');
    game.push(...String(m.minecraftArguments || '').split(' ').filter(Boolean));
    if (features.has_custom_resolution) game.push('--width', '${resolution_width}', '--height', '${resolution_height}');
  }
  if (opts.fullscreen) game.push('--fullscreen');
  if (server && !supportsQuickPlay) {
    const [h, port] = server.split(':');
    game.push('--server', h, '--port', port || '25565');
  }

  const ram = Math.max(1, Number(profile.ram) || 4);
  const extra = String(profile.jvmArgs || '').split(' ').filter(Boolean);
  const args = [
    `-Xmx${ram}G`, `-Xms${Math.min(2, ram)}G`,
    '-XX:+UseG1GC', '-XX:+ParallelRefProcEnabled', '-XX:MaxGCPauseMillis=200', '-XX:+UnlockExperimentalVMOptions',
    '-XX:G1NewSizePercent=30', '-XX:G1MaxNewSizePercent=40', '-XX:G1HeapRegionSize=8M',
    ...extra,
    `-Dgranit.home=${P.root()}`,
    ...jvm.map((a) => substitute(a, vars)),
  ];
  if (prep.loggingArg) args.push(prep.loggingArg);
  args.push(m.mainClass, ...game.map((a) => substitute(a, vars)));
  return args;
}

/** Startet das Spiel. Gibt den Kindprozess zurueck. */
async function launch(prep, profile, account, opts, onLog) {
  const instanceDir = P.instance(profile.id);
  await fsp.mkdir(path.join(instanceDir, 'logs'), { recursive: true });
  // Ganz alte Versionen lesen Sounds aus dem Ordner "resources"
  if (prep.mapToResources && prep.gameAssets) {
    await fsp.cp(prep.gameAssets, path.join(instanceDir, 'resources'), { recursive: true, force: false }).catch(() => {});
  }
  const args = buildArgs(prep, profile, account, opts);
  const logFile = fs.createWriteStream(path.join(instanceDir, 'logs', 'novara-launcher.log'));
  // detached: Minecraft laeuft in einer eigenen Prozessgruppe weiter, auch wenn der Launcher geschlossen wird.
  const child = spawn(prep.javaPath, args, { cwd: instanceDir, windowsHide: false, detached: true });
  const forward = (d) => {
    // Zugangsdaten nie ins Log schreiben
    const text = d.toString().split(account.accessToken).join('***');
    logFile.write(text);
    if (onLog) onLog(text);
  };
  child.stdout.on('data', forward);
  child.stderr.on('data', forward);
  child.on('close', () => logFile.end());
  child.unref(); // der Launcher darf sich beenden, ohne das Spiel mitzunehmen
  return child;
}

module.exports = { prepare, launch, buildArgs, ruleAllows, libPath, merge, ensureJava };
