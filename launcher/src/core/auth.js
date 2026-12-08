'use strict';
// Microsoft-Anmeldung per Geraetecode (kein eigener Webserver noetig).
// Funktioniert erst, wenn Mojang die eigene Azure-App fuer die Minecraft-Schnittstelle freigeschaltet hat.
const { getJson, postJson, postForm } = require('./http');

const MS = 'https://login.microsoftonline.com/consumers/oauth2/v2.0';
const SCOPE = 'XboxLive.signin offline_access';

class NotApprovedError extends Error {}

async function startDeviceCode(clientId) {
  if (!clientId) throw new Error('Keine Azure-Client-ID eingetragen (Einstellungen → Konto)');
  return postForm(`${MS}/devicecode`, { client_id: clientId, scope: SCOPE });
}

/** Wartet, bis der Nutzer den Code im Browser bestaetigt hat. */
async function pollDeviceCode(clientId, deviceCode, intervalSec, expiresSec, isCancelled = () => false) {
  const until = Date.now() + expiresSec * 1000;
  let wait = Math.max(2, intervalSec || 5) * 1000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, wait));
    if (isCancelled()) throw new Error('Anmeldung abgebrochen');
    try {
      return await postForm(`${MS}/token`, {
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id: clientId, device_code: deviceCode,
      });
    } catch (e) {
      const body = String(e.body || '');
      if (body.includes('authorization_pending')) continue;
      if (body.includes('slow_down')) { wait += 5000; continue; }
      if (body.includes('expired_token')) throw new Error('Code abgelaufen – bitte erneut anmelden');
      if (body.includes('authorization_declined')) throw new Error('Anmeldung abgelehnt');
      throw e;
    }
  }
  throw new Error('Code abgelaufen – bitte erneut anmelden');
}

async function refresh(clientId, refreshToken) {
  return postForm(`${MS}/token`, { grant_type: 'refresh_token', client_id: clientId, refresh_token: refreshToken, scope: SCOPE });
}

/** Microsoft-Token → Xbox → Minecraft-Token + Profil */
async function toMinecraft(msAccessToken) {
  const xbl = await postJson('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msAccessToken}` },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT',
  });
  const uhs = xbl.DisplayClaims.xui[0].uhs;

  let xsts;
  try {
    xsts = await postJson('https://xsts.auth.xboxlive.com/xsts/authorize', {
      Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.Token] },
      RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT',
    });
  } catch (e) {
    const b = String(e.body || '');
    if (b.includes('2148916233')) throw new Error('Dieses Microsoft-Konto hat kein Xbox-Profil. Einmal auf minecraft.net anmelden.');
    if (b.includes('2148916238')) throw new Error('Kinderkonto: Ein Elternteil muss das Konto zu einer Familie hinzufügen.');
    throw e;
  }

  let mc;
  try {
    mc = await postJson('https://api.minecraftservices.com/authentication/login_with_xbox', {
      identityToken: `XBL3.0 x=${uhs};${xsts.Token}`,
    });
  } catch (e) {
    if (e.status === 403 || String(e.body || '').includes('AppReg')) {
      throw new NotApprovedError('Die Azure-App ist von Mojang noch nicht freigeschaltet. Bis dahin startet Minecraft über den offiziellen Launcher.');
    }
    throw e;
  }

  let profile;
  try {
    profile = await getJson('https://api.minecraftservices.com/minecraft/profile', { headers: { Authorization: `Bearer ${mc.access_token}` } });
  } catch (e) {
    if (e.status === 404) throw new Error('Auf diesem Konto ist kein Minecraft: Java Edition gekauft.');
    throw e;
  }
  return { accessToken: mc.access_token, expiresAt: Date.now() + (mc.expires_in - 60) * 1000, uuid: profile.id, name: profile.name, uhs };
}

/** Wie beim Betreten eines Servers – fuer die Anmeldung am Novara-Backend. */
async function joinServer(accessToken, uuid, serverId) {
  const r = await fetch('https://sessionserver.mojang.com/session/minecraft/join', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accessToken, selectedProfile: uuid.replace(/-/g, ''), serverId }),
  });
  if (r.status !== 204 && !r.ok) throw new Error('Mojang-Sitzung abgelehnt (' + r.status + ')');
}

module.exports = { NotApprovedError, startDeviceCode, pollDeviceCode, refresh, toMinecraft, joinServer };
