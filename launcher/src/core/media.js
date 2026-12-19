// "Spotify-Overlay": liest die Windows-Mediensteuerung (GlobalSystemMediaTransportControls) –
// funktioniert mit Spotify, YouTube im Browser und allen anderen Playern, ohne Anmeldung.
// Stellt die Daten fuer die Mod unter http://127.0.0.1:47619 bereit.
'use strict';
const http = require('http');
const { spawn } = require('child_process');

const PORT = 47619;

// PowerShell (Windows PowerShell 5.1 kennt die WinRT-Typen) – gibt jede Sekunde eine JSON-Zeile aus
const POLL_PS = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskG = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + '`' + String.raw`1' })[0]
function Await($op, [Type]$t) { $task = $asTaskG.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$lastKey = ''
while ($true) {
  $o = @{ title = ''; artist = ''; app = ''; playing = $false; pos = 0; dur = 0 }
  $s = $mgr.GetCurrentSession()
  if ($s) {
    $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
    $tl = $s.GetTimelineProperties()
    $pb = $s.GetPlaybackInfo()
    $o.title = [string]$p.Title; $o.artist = [string]$p.Artist; $o.app = [string]$s.SourceAppUserModelId
    $o.playing = ([string]$pb.PlaybackStatus -eq 'Playing')
    $o.pos = [int64]$tl.Position.TotalMilliseconds; $o.dur = [int64]$tl.EndTime.TotalMilliseconds
    if ($tl.LastUpdatedTime -and $o.playing) { $age = ([DateTimeOffset]::Now - $tl.LastUpdatedTime).TotalMilliseconds; if ($age -gt 0 -and $age -lt 3600000) { $o.pos = [int64]($o.pos + $age) } }
    $key = $o.title + '|' + $o.artist
    if ($key -ne $lastKey -and $p.Thumbnail) {
      try {
        $st = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
        $size = [uint32]$st.Size
        if ($size -gt 0 -and $size -lt 4000000) {
          $rd = New-Object Windows.Storage.Streams.DataReader($st.GetInputStreamAt(0))
          Await ($rd.LoadAsync($size)) ([uint32]) | Out-Null
          $bytes = New-Object byte[] $size
          $rd.ReadBytes($bytes)
          $o.cover = [Convert]::ToBase64String($bytes)
        }
      } catch {}
      $lastKey = $key
    }
  }
  [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1000
}
`;

const CMD_PS = (method) => String.raw`
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskG = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation` + '`' + String.raw`1' })[0]
function Await($op, [Type]$t) { $task = $asTaskG.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
[Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
$mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$s = $mgr.GetCurrentSession()
if ($s) { Await ($s.${method}()) ([bool]) | Out-Null }
`;

function encodePs(script) { return Buffer.from(script, 'utf16le').toString('base64'); }

function create({ nativeImage, log = () => {} } = {}) {
  let state = { title: '', artist: '', app: '', playing: false, pos: 0, dur: 0, at: 0 };
  let cover = null, coverId = null, coverSeq = 0;
  let proc = null, lastAsk = 0, buf = '';

  function start() {
    if (proc || process.platform !== 'win32') return;
    proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePs(POLL_PS)], { windowsHide: true });
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        if (!line.startsWith('{')) continue;
        try {
          const o = JSON.parse(line);
          if (o.cover) {
            try {
              let img = nativeImage ? nativeImage.createFromBuffer(Buffer.from(o.cover, 'base64')) : null;
              if (img && !img.isEmpty()) { cover = img.resize({ width: 64, height: 64, quality: 'best' }).toPNG(); coverId = 'c' + (++coverSeq); }
            } catch { /* Cover kaputt */ }
          } else if (!o.title) { cover = null; coverId = null; }
          if (o.title !== state.title || o.artist !== state.artist) { if (!o.cover) { cover = null; coverId = null; } }
          state = { title: o.title || '', artist: o.artist || '', app: appName(o.app), playing: !!o.playing, pos: o.pos || 0, dur: o.dur || 0, at: Date.now() };
        } catch { /* halbe Zeile */ }
      }
    });
    proc.on('exit', () => { proc = null; });
    proc.on('error', (e) => { log('[media] ' + e.message); proc = null; });
  }
  function stop() { if (proc) { try { proc.kill(); } catch { /* egal */ } proc = null; } }
  setInterval(() => { if (proc && Date.now() - lastAsk > 15000) stop(); }, 5000).unref();

  function appName(id) {
    const s = String(id || '').toLowerCase();
    if (s.includes('spotify')) return 'Spotify';
    if (s.includes('chrome')) return 'Chrome';
    if (s.includes('firefox')) return 'Firefox';
    if (s.includes('msedge')) return 'Edge';
    if (s.includes('opera')) return 'Opera';
    return id ? String(id).split('!')[0].replace(/\.exe$/i, '') : '';
  }

  function command(cmd) {
    const m = { toggle: 'TryTogglePlayPauseAsync', next: 'TrySkipNextAsync', prev: 'TrySkipPreviousAsync' }[cmd];
    if (!m || process.platform !== 'win32') return false;
    spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePs(CMD_PS(m))], { windowsHide: true }).on('error', () => {});
    return true;
  }

  const server = http.createServer((req, res) => {
    // nur lokale Anfragen (Mod auf demselben PC)
    const ra = req.socket.remoteAddress || '';
    if (!/^(127\.0\.0\.1|::1|::ffff:127\.0\.0\.1)$/.test(ra)) { res.writeHead(403); return res.end(); }
    lastAsk = Date.now();
    start();
    const url = (req.url || '').split('?')[0];
    if (req.method === 'GET' && url === '/media') {
      const fresh = Date.now() - state.at < 5000;
      const body = JSON.stringify(fresh ? { ...state, pos: state.pos + (state.playing ? Date.now() - state.at : 0), coverId } : { title: '', starting: !!proc, supported: process.platform === 'win32' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(body);
    }
    if (req.method === 'GET' && url === '/media/cover') {
      if (!cover) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
      return res.end(cover);
    }
    const c = url.match(/^\/media\/(toggle|next|prev)$/);
    if (req.method === 'POST' && c) { command(c[1]); res.writeHead(200); return res.end('{"ok":true}'); }
    res.writeHead(404); res.end();
  });
  server.on('error', (e) => log('[media] Port ' + PORT + ': ' + e.message));
  server.listen(PORT, '127.0.0.1');

  return { state: () => ({ ...state, hasCover: !!cover }), command, stop, close: () => { stop(); server.close(); } };
}

module.exports = { create, PORT };
