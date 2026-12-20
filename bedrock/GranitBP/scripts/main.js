// Granit-Pack fuer Minecraft Bedrock (Handy, Konsole, Windows)
// Granit-Kompass = Menue: Koordinaten-Anzeige, Wegpunkte mit Navigation, Zuhause, Todespunkt, Tagesbelohnung
import { world, system, ItemStack, EquipmentSlot, EntityComponentTypes, Player, GameMode } from '@minecraft/server';
import { ActionFormData, ModalFormData, MessageFormData } from '@minecraft/server-ui';

const KOMPASS = 'granit:granit_kompass';
const SCHWERT = 'granit:granit_schwert';
const KRISTALL = 'granit:granit_kristall';
const MAX_WAYPOINTS = 12;
const HOME_COOLDOWN = 60 * 20; // 60 Sekunden

// ---------- gespeicherte Daten am Spieler ----------
function load(p, key, def) {
  try { const v = p.getDynamicProperty('granit:' + key); return v === undefined ? def : JSON.parse(String(v)); } catch { return def; }
}
function store(p, key, value) {
  p.setDynamicProperty('granit:' + key, value === undefined ? undefined : JSON.stringify(value));
}

const DIMS = { 'minecraft:overworld': 'Oberwelt', 'minecraft:nether': 'Nether', 'minecraft:the_end': 'End' };
const dimName = (id) => DIMS[id] || id;
const pos = (p) => ({ x: Math.floor(p.location.x), y: Math.floor(p.location.y), z: Math.floor(p.location.z), dim: p.dimension.id });
const fmt = (l) => `${l.x} ${l.y} ${l.z}`;

// Himmelsrichtung, in die der Spieler schaut
function facing(yaw) {
  const dirs = ['S', 'SW', 'W', 'NW', 'N', 'NO', 'O', 'SO'];
  return dirs[Math.round((((yaw % 360) + 360) % 360) / 45) % 8];
}
// Pfeil zum Ziel relativ zur Blickrichtung
function arrow(p, t) {
  const dx = t.x + 0.5 - p.location.x, dz = t.z + 0.5 - p.location.z;
  const target = (Math.atan2(-dx, dz) * 180) / Math.PI;
  let d = target - p.getRotation().y;
  d = ((d % 360) + 540) % 360 - 180;
  const arrows = ['⬆', '⬈', '➡', '⬊', '⬇', '⬋', '⬅', '⬉'];
  return arrows[Math.round(((d + 360) % 360) / 45) % 8];
}

// ---------- Erster Beitritt: Kompass geschenkt ----------
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return;
  if (!load(player, 'welcomed', false)) {
    store(player, 'welcomed', true);
    const inv = player.getComponent(EntityComponentTypes.Inventory);
    inv?.container?.addItem(new ItemStack(KOMPASS, 1));
    player.sendMessage('§6[Granit] §fWillkommen! Mit dem §6Granit-Kompass§f öffnest du das Granit-Menü.');
  }
});

// ---------- Todespunkt merken ----------
world.afterEvents.entityDie.subscribe(({ deadEntity }) => {
  if (deadEntity.typeId !== 'minecraft:player') return;
  const p = deadEntity;
  store(p, 'death', pos(p));
}, { entityTypes: ['minecraft:player'] });

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) return;
  const d = load(player, 'death', null);
  if (d) player.sendMessage(`§6[Granit] §fDein Todespunkt: §e${fmt(d)} §7(${dimName(d.dim)}) – im Granit-Menü kannst du dich hinführen lassen.`);
});

// ---------- Granit-Schwert: Treffer-Effekt ----------
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (!(damagingEntity instanceof Player)) return;
  const eq = damagingEntity.getComponent(EntityComponentTypes.Equippable);
  const item = eq?.getEquipment(EquipmentSlot.Mainhand);
  if (item?.typeId !== SCHWERT) return;
  // Haltbarkeit: jeder Treffer kostet 1
  const dur = item.getComponent('minecraft:durability');
  if (dur && damagingEntity.getGameMode() !== GameMode.Creative) {
    if (dur.damage + 1 >= dur.maxDurability) { eq.setEquipment(EquipmentSlot.Mainhand, undefined); damagingEntity.playSound('random.break'); }
    else { dur.damage += 1; eq.setEquipment(EquipmentSlot.Mainhand, item); }
  }
  try {
    const l = hitEntity.location;
    hitEntity.dimension.spawnParticle('minecraft:dragon_breath_trail', { x: l.x, y: l.y + 1, z: l.z });
    hitEntity.dimension.spawnParticle('minecraft:critical_hit_emitter', { x: l.x, y: l.y + 1, z: l.z });
  } catch { /* Ziel weg */ }
});

// ---------- Kompass benutzen = Menue ----------
world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack.typeId !== KOMPASS) return;
  system.run(() => mainMenu(source));
});

async function mainMenu(p) {
  const hud = load(p, 'hud', false);
  const nav = load(p, 'nav', null);
  const f = new ActionFormData()
    .title('§lGranit')
    .body(`§7Position: §f${fmt(pos(p))} §7(${dimName(p.dimension.id)})`)
    .button(`Koordinaten-Anzeige: ${hud ? '§aAN' : '§cAUS'}`, 'textures/items/compass_item')
    .button('Wegpunkte', 'textures/items/granit_kristall')
    .button('Zuhause', 'textures/items/bed_red')
    .button('Letzter Todespunkt', 'textures/items/totem')
    .button('Tagesbelohnung', 'textures/items/emerald')
    .button(nav ? `§cNavigation beenden §7(${nav.name})` : '§8Keine Navigation aktiv', 'textures/items/map_filled');
  const r = await f.show(p);
  if (r.canceled) return;
  switch (r.selection) {
    case 0: store(p, 'hud', !hud); p.sendMessage(`§6[Granit] §fKoordinaten-Anzeige ${!hud ? '§aan' : '§caus'}`); break;
    case 1: return waypointMenu(p);
    case 2: return homeMenu(p);
    case 3: {
      const d = load(p, 'death', null);
      if (!d) return p.sendMessage('§6[Granit] §fDu bist noch nicht gestorben.');
      store(p, 'nav', { ...d, name: 'Todespunkt' });
      p.sendMessage(`§6[Granit] §fNavigation zum Todespunkt §e${fmt(d)}§f gestartet.`);
      break;
    }
    case 4: return daily(p);
    case 5: if (nav) { store(p, 'nav', undefined); p.sendMessage('§6[Granit] §fNavigation beendet.'); } break;
  }
}

// ---------- Wegpunkte ----------
async function waypointMenu(p) {
  const list = load(p, 'waypoints', []);
  const f = new ActionFormData().title('Wegpunkte').body(list.length ? '§7Tippe einen Wegpunkt an, um dich hinführen zu lassen.' : '§7Noch keine Wegpunkte.');
  f.button('§a+ Hier speichern');
  for (const w of list) f.button(`${w.name}\n§7${fmt(w)} · ${dimName(w.dim)}`);
  const r = await f.show(p);
  if (r.canceled || r.selection === undefined) return;
  if (r.selection === 0) {
    if (list.length >= MAX_WAYPOINTS) return p.sendMessage(`§6[Granit] §cHöchstens ${MAX_WAYPOINTS} Wegpunkte.`);
    const m = await new ModalFormData().title('Wegpunkt speichern').textField('Name', 'z. B. Basis, Mine, Dorf').show(p);
    if (m.canceled || !m.formValues) return;
    const name = String(m.formValues[0] || '').trim().slice(0, 24) || `Punkt ${list.length + 1}`;
    list.push({ ...pos(p), name });
    store(p, 'waypoints', list);
    return p.sendMessage(`§6[Granit] §fWegpunkt §e${name}§f gespeichert.`);
  }
  const w = list[r.selection - 1];
  const a = await new ActionFormData().title(w.name).body(`§7${fmt(w)} · ${dimName(w.dim)}`).button('Hinführen').button('§cLöschen').show(p);
  if (a.canceled) return;
  if (a.selection === 0) { store(p, 'nav', w); p.sendMessage(`§6[Granit] §fNavigation zu §e${w.name}§f gestartet.`); }
  if (a.selection === 1) { list.splice(r.selection - 1, 1); store(p, 'waypoints', list); p.sendMessage(`§6[Granit] §fWegpunkt §e${w.name}§f gelöscht.`); }
}

// ---------- Zuhause (nur wenn die Welt es erlaubt: Regel per /scriptevent granit:homes an|aus) ----------
const homesAllowed = () => world.getDynamicProperty('granit:homes') !== false;
async function homeMenu(p) {
  const home = load(p, 'home', null);
  const f = new ActionFormData().title('Zuhause').body(home ? `§7Dein Zuhause: §f${fmt(home)} §7(${dimName(home.dim)})` : '§7Noch kein Zuhause gesetzt.')
    .button('Zuhause hier setzen')
    .button(homesAllowed() ? 'Nach Hause teleportieren' : '§8Teleport auf dieser Welt aus')
    .button('Hinführen (ohne Teleport)');
  const r = await f.show(p);
  if (r.canceled) return;
  if (r.selection === 0) { store(p, 'home', pos(p)); return p.sendMessage('§6[Granit] §fZuhause gesetzt.'); }
  if (!home) return p.sendMessage('§6[Granit] §fSetz zuerst ein Zuhause.');
  if (r.selection === 2) { store(p, 'nav', { ...home, name: 'Zuhause' }); return p.sendMessage('§6[Granit] §fNavigation nach Hause gestartet.'); }
  if (!homesAllowed()) return p.sendMessage('§6[Granit] §cTeleport ist auf dieser Welt ausgeschaltet.');
  const last = load(p, 'homeAt', 0);
  if (system.currentTick - last < HOME_COOLDOWN && system.currentTick > last) return p.sendMessage(`§6[Granit] §cWarte noch ${Math.ceil((HOME_COOLDOWN - (system.currentTick - last)) / 20)} s.`);
  store(p, 'homeAt', system.currentTick);
  p.teleport({ x: home.x + 0.5, y: home.y, z: home.z + 0.5 }, { dimension: world.getDimension(home.dim) });
  p.playSound('mob.endermen.portal');
}

// ---------- Tagesbelohnung (einmal pro echtem Tag) ----------
async function daily(p) {
  const today = new Date().toISOString().slice(0, 10);
  const st = load(p, 'daily', { last: '', streak: 0 });
  if (st.last === today) {
    return new MessageFormData().title('Tagesbelohnung').body(`§7Heute schon abgeholt – komm morgen wieder!\n§fSerie: §e${st.streak} Tage`).button1('OK').button2('Schließen').show(p);
  }
  const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  st.streak = st.last === y ? st.streak + 1 : 1;
  st.last = today;
  store(p, 'daily', st);
  const crystals = Math.min(1 + Math.floor(st.streak / 3), 4);
  const inv = p.getComponent(EntityComponentTypes.Inventory);
  inv?.container?.addItem(new ItemStack(KRISTALL, crystals));
  p.addExperience(20 + st.streak * 5);
  p.playSound('random.levelup');
  p.sendMessage(`§6[Granit] §fTagesbelohnung: §e${crystals}× Granit-Kristall §fund Erfahrung! Serie: §e${st.streak} Tage`);
}

// ---------- Anzeige in der Aktionsleiste (alle halbe Sekunde) ----------
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    const hud = load(p, 'hud', false);
    const nav = load(p, 'nav', null);
    if (!hud && !nav) continue;
    const l = pos(p);
    const parts = [];
    if (hud) {
      const t = world.getTimeOfDay();
      const hh = Math.floor((t / 1000 + 6) % 24), mm = Math.floor(((t % 1000) / 1000) * 60);
      parts.push(`§fXYZ §e${fmt(l)} §7| §f${facing(p.getRotation().y)} §7| §f${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} §7| Tag ${world.getDay() + 1}`);
    }
    if (nav) {
      if (nav.dim !== l.dim) parts.push(`§6${nav.name}: §cin ${dimName(nav.dim)}`);
      else {
        const dist = Math.round(Math.hypot(nav.x - l.x, nav.z - l.z));
        if (dist < 3) { store(p, 'nav', undefined); p.sendMessage(`§6[Granit] §fDu bist bei §e${nav.name}§f angekommen!`); p.playSound('random.orb'); continue; }
        parts.push(`§6${nav.name} §f${arrow(p, nav)} §e${dist} m §7(Höhe ${nav.y - l.y >= 0 ? '+' : ''}${nav.y - l.y})`);
      }
    }
    p.onScreenDisplay.setActionBar(parts.join('\n'));
  }
}, 10);

// ---------- Welt-Einstellung fuer Operatoren: /scriptevent granit:homes aus ----------
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceEntity }) => {
  if (id !== 'granit:homes') return;
  const on = !/^(aus|off|false|0)$/i.test(message.trim());
  world.setDynamicProperty('granit:homes', on);
  const txt = `§6[Granit] §fTeleport nach Hause ist jetzt ${on ? '§aerlaubt' : '§causgeschaltet'}.`;
  const pl = sourceEntity && world.getAllPlayers().find((x) => x.id === sourceEntity.id);
  if (pl) pl.sendMessage(txt); else world.sendMessage(txt);
});
