// Macht den Launcher-Code vor dem Bauen unlesbar (Kopierschutz).
// Wird nur im Build (GitHub Actions) auf einer Kopie ausgefuehrt: node scripts/obfuscate.js src
const fs = require('fs');
const path = require('path');
const Obf = require('javascript-obfuscator');

const root = path.resolve(process.argv[2] || 'src');
// Reine Daten oder fremde Bibliotheken: nicht anfassen
const SKIP = new Set(['cosm-models.js', 'cosm-pets.js']);
const SKIP_DIRS = new Set(['vendor', 'node_modules', 'fonts', 'cosm']);

const options = {
  compact: true,
  identifierNamesGenerator: 'hexadecimal',
  renameGlobals: false,          // Skripte im Fenster teilen sich globale Namen
  stringArray: true,
  stringArrayEncoding: ['base64'],
  stringArrayThreshold: 0.75,
  splitStrings: true,
  splitStringsChunkLength: 8,
  numbersToExpressions: true,
  simplify: true,
  controlFlowFlattening: false,  // kostet zu viel Leistung im 3D-Teil
  deadCodeInjection: false,
  selfDefending: false,
  transformObjectKeys: false,
  unicodeEscapeSequence: false,
  target: 'node',
};

let n = 0;
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); continue; }
    if (!e.name.endsWith('.js') || SKIP.has(e.name)) continue;
    const code = fs.readFileSync(p, 'utf8');
    const out = Obf.obfuscate(code, { ...options, target: /renderer|cosm3d|emote-anim/.test(e.name) ? 'browser' : 'node' }).getObfuscatedCode();
    fs.writeFileSync(p, out);
    n++;
  }
}
walk(root);
console.log(`Verschleiert: ${n} Dateien in ${root}`);
