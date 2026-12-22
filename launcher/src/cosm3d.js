'use strict';
// Granit-Cosmetics am 3D-Avatar (skinview3d): Huete, Fluegel, Haustier, Aura und Spur.
// Huete/Fluegel kommen als Quader aus cosm-models.js (gleiche Daten wie in der Mod).
(function () {
  const FLYING = new Set(['parrot', 'bee', 'allay', 'bat', 'vex']);

  // Partikel je Aura/Spur: Form + Farben
  const PARTICLES = {
    aura: {
      hearts: ['heart', ['#ff3b5c', '#ff6b81']], notes: ['note', ['#4ade80', '#60a5fa', '#f472b6', '#facc15']],
      flames: ['square', ['#ffb020', '#ff7a1a', '#ffe066']], stars: ['star', ['#ffffff', '#fff6c8']],
      snow: ['star', ['#ffffff', '#dbeafe']], magic: ['square', ['#a855f7', '#c084fc', '#7e22ce']],
      cherry: ['square', ['#f9a8d4', '#fbcfe8', '#f472b6']], souls: ['square', ['#22d3ee', '#67e8f9']],
      sparks: ['spark', ['#fef08a', '#ffffff', '#93c5fd']], portal: ['square', ['#7e22ce', '#a21caf', '#3b0764']],
      totem: ['square', ['#facc15', '#4ade80', '#84cc16']], glow: ['spark', ['#5eead4', '#99f6e4']],
      happy: ['square', ['#4ade80', '#22c55e']], sculk: ['square', ['#0e7490', '#22d3ee', '#164e63']],
      nautilus: ['ring', ['#38bdf8', '#7dd3fc', '#0ea5e9']], crits: ['spark', ['#a78bfa', '#c4b5fd', '#ffffff']],
      spores: ['square', ['#86efac', '#f9a8d4']], ash: ['square', ['#e5e7eb', '#9ca3af']], wax: ['spark', ['#fbbf24', '#fde68a']],
      fireworks: ['spark', ['#ffffff', '#fde68a', '#f9a8d4', '#93c5fd']], ink: ['square', ['#111827', '#1f2937']], glowink: ['square', ['#2dd4bf', '#5eead4', '#99f6e4']], reverse: ['square', ['#c084fc', '#a855f7', '#e9d5ff']], tears: ['square', ['#7c3aed', '#a78bfa']], dolphin: ['square', ['#38bdf8', '#7dd3fc']], trial: ['square', ['#fb923c', '#fdba74', '#f97316']], mist: ['square', ['#f1f5f9', '#cbd5e1']],
    },
    trail: {
      flame: ['square', ['#ffb020', '#ff7a1a', '#ffe066']], soul: ['square', ['#22d3ee', '#67e8f9']],
      snow: ['star', ['#ffffff', '#dbeafe']], hearts: ['heart', ['#ff3b5c', '#ff6b81']],
      stars: ['star', ['#ffffff', '#fff6c8']], cherry: ['square', ['#f9a8d4', '#fbcfe8']],
      notes: ['note', ['#4ade80', '#60a5fa', '#f472b6', '#facc15']], cloud: ['square', ['#f1f5f9', '#e2e8f0']],
      enchant: ['spark', ['#c4b5fd', '#a78bfa']], bubbles: ['ring', ['#93c5fd', '#bfdbfe']],
      honey: ['square', ['#f59e0b', '#fbbf24']], crit: ['spark', ['#e5e7eb', '#ffffff']], leaf: ['square', ['#4ade80', '#16a34a']],
      fireworks: ['spark', ['#ffffff', '#fde68a', '#f9a8d4', '#93c5fd']], ink: ['square', ['#111827', '#1f2937']], smallflame: ['square', ['#ffb020', '#ffe066']], copper: ['spark', ['#f97316', '#fdba74', '#2dd4bf']], mycel: ['square', ['#a78bfa', '#d4d4d8']], tears: ['square', ['#7c3aed', '#a78bfa']], glowink: ['square', ['#2dd4bf', '#5eead4', '#99f6e4']],
    },
  };
  const SHAPES = {
    heart: ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
    square: ['XXX', 'XXX', 'XXX'],
    star: ['...X...', '...X...', '.X.X.X.', 'XXXXXXX', '.X.X.X.', '...X...', '...X...'],
    spark: ['.X.', 'XXX', '.X.'],
    note: ['..XXX', '..X.X', '..X..', 'XXX..', 'XXX..'],
    ring: ['.XXX.', 'X...X', 'X...X', 'X...X', '.XXX.'],
  };

  function tint(argb, hex) {
    if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return argb;
    const t = parseInt(hex.slice(1), 16);
    const r = (argb >> 16) & 255, g = (argb >> 8) & 255, b = argb & 255;
    const k = 0.35 + 0.9 * ((0.3 * r + 0.59 * g + 0.11 * b) / 255);
    const c = (v) => Math.min(255, Math.floor(v * k));
    return ((argb >>> 24) << 24 >>> 0) + (c((t >> 16) & 255) << 16) + (c((t >> 8) & 255) << 8) + c(t & 255);
  }

  /** three.js-Klassen aus dem skinview3d-Bundle holen (es exportiert sie nicht direkt). */
  function kit(v) {
    const part = v.playerObject.skin.body;
    const mesh = part.innerLayer;
    return {
      Group: Object.getPrototypeOf(part.constructor.prototype).constructor,
      Mesh: mesh.constructor,
      Box: mesh.geometry.constructor,
      Mat: mesh.material.constructor,
      Quat: mesh.quaternion.constructor,
      Attr: mesh.geometry.attributes.position.constructor,
      Tex: v.skinTexture ? v.skinTexture.constructor : null,
      colorSpace: v.skinTexture ? v.skinTexture.colorSpace : undefined,
    };
  }

  function texture(K, canvas) {
    const t = new K.Tex(canvas);
    t.magFilter = 1003; t.minFilter = 1003; // NearestFilter
    if (K.colorSpace) t.colorSpace = K.colorSpace;
    t.needsUpdate = true;
    return t;
  }

  function boxMesh(K, b, hex) {
    const [x1, y1, z1, x2, y2, z2, color, glow] = b;
    const c = tint(color, hex);
    const alpha = (c >>> 24) / 255;
    const rgb = c & 0xffffff;
    const mat = new K.Mat({ color: rgb, transparent: alpha < 1, opacity: alpha, roughness: 0.9, metalness: 0 });
    if (glow) { mat.emissive.setHex(rgb); mat.emissiveIntensity = 0.85; }
    const m = new K.Mesh(new K.Box(Math.max(0.05, x2 - x1), Math.max(0.05, y2 - y1), Math.max(0.05, z2 - z1)), mat);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    return m;
  }

  function spriteMesh(K, canvas, size) {
    const tex = texture(K, canvas);
    const mat = new K.Mat({ map: tex, transparent: true, alphaTest: 0.1, roughness: 1, metalness: 0, side: 2 });
    mat.emissive.setHex(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = 0.45;
    return new K.Mesh(new K.Box(size, size, 0.01), mat);
  }

  const texCache = new Map();
  function particleCanvas(shape, color) {
    const key = shape + color;
    if (texCache.has(key)) return texCache.get(key);
    const rows = SHAPES[shape] || SHAPES.square;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 8;
    const g = cv.getContext('2d');
    g.fillStyle = color;
    const ox = Math.floor((8 - rows[0].length) / 2), oy = Math.floor((8 - rows.length) / 2);
    rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') g.fillRect(ox + x, oy + y, 1, 1); }));
    texCache.set(key, cv);
    return cv;
  }

  function disposeTree(o) {
    o.traverse((x) => {
      if (x.geometry) x.geometry.dispose();
      if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); }
    });
  }

  // ---- Echte Minecraft-Tiermodelle (Daten aus cosm-pets.js, Textur aus der eigenen MC-Jar) ----
  const petTexCache = new Map();
  async function petTexture(id) {
    if (!petTexCache.has(id)) {
      const url = window.novara && window.novara.cosmetics && window.novara.cosmetics.petTexture
        ? await window.novara.cosmetics.petTexture(id).catch(() => null) : null;
      petTexCache.set(id, url ? await loadImage(url) : null);
    }
    return petTexCache.get(id);
  }

  function petGeometry(K, data) {
    const n = data.length / 5;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      // Minecraft-Modellraum (Bloecke, y nach unten, vorne = -z) -> Viewer-Pixel (y nach oben, vorne = +z)
      pos[i * 3] = data[o] * 16;
      pos[i * 3 + 1] = (1.501 - data[o + 1]) * 16;
      pos[i * 3 + 2] = -data[o + 2] * 16;
      uv[i * 2] = data[o + 3];
      uv[i * 2 + 1] = data[o + 4];
    }
    for (let q = 0; q < n; q += 4) idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    const G = Object.getPrototypeOf(K.Box.prototype).constructor; // BufferGeometry
    const g = new G();
    g.setAttribute('position', new K.Attr(pos, 3));
    g.setAttribute('uv', new K.Attr(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  function petPart(K, id, img) {
    const P = window.GRANIT_PETS;
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    cv.getContext('2d').drawImage(img, 0, 0);
    const tex = texture(K, cv);
    tex.flipY = false;
    const mat = new K.Mat({ map: tex, transparent: true, alphaTest: 0.1, roughness: 1, metalness: 0, side: 2 });
    mat.emissive.setHex(0xffffff); mat.emissiveMap = tex; mat.emissiveIntensity = 0.25;
    return new K.Mesh(petGeometry(K, P.models[id]), mat);
  }

  async function petMesh(K, id) {
    const P = window.GRANIT_PETS;
    if (P && P.models[id] && K.Attr) {
      const img = await petTexture(id);
      if (img) {
        const g = new K.Group();
        g.add(petPart(K, id, img));
        if (P.models[id + '_wool']) {
          const wool = await petTexture(id + '_wool');
          if (wool) g.add(petPart(K, id + '_wool', wool));
        }
        g.scale.setScalar(P.scale[id] || 1);
        g.rotation.y = 0.55; // leicht zur Kamera gedreht
        g.userData.model = true;
        return g;
      }
    }
    // Rueckfall: flaches Bild, falls keine Minecraft-Jar gefunden wurde
    const img = await loadImage(`cosm/pet/${id}.png`);
    if (!img) return null;
    const cv = document.createElement('canvas');
    cv.width = img.width; cv.height = img.height;
    cv.getContext('2d').drawImage(img, 0, 0);
    const m = spriteMesh(K, cv, 8);
    const holder = new K.Group();
    m.position.y = 4;
    holder.add(m);
    holder.userData.sprite = m;
    return holder;
  }

  const states = new WeakMap();

  function clear(v) {
    const st = states.get(v);
    if (!st) return;
    for (const o of st.objects) { if (o.parent) o.parent.remove(o); disposeTree(o); }
    for (const p of st.particles) { if (p.mesh.parent) p.mesh.parent.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.material.dispose(); }
    st.objects = []; st.particles = []; st.wings = []; st.pet = null; st.aura = null; st.trail = null;
  }

  function loadImage(src) {
    return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  }

  /**
   * Cosmetics an einen Viewer haengen. sel = { hat, wings, pet, aura, trail, hatColor, wingsColor }
   * Ein erneuter Aufruf ersetzt alles.
   */
  async function apply(v, sel, opts) {
    opts = opts || {};
    if (!v || !window.GRANIT_MODELS) return;
    let st = states.get(v);
    if (!st) { st = { objects: [], particles: [], wings: [], t: 0, token: 0 }; states.set(v, st); startLoop(v, st); }
    const token = ++st.token;
    clear(v);
    sel = sel || {};
    const K = kit(v);
    const skin = v.playerObject.skin;
    const M = window.GRANIT_MODELS;

    const hat = sel.hat && M.hats[sel.hat];
    if (hat) {
      const g = new K.Group();
      g.rotation.x = Math.PI; // Minecraft-Modellraum (y nach unten, vorne = -z)
      for (const b of hat) g.add(boxMesh(K, b, sel.hatColor));
      skin.head.add(g);
      st.objects.push(g);
    }

    const wing = sel.wings && M.wings[sel.wings];
    if (wing) {
      const root = new K.Group();
      root.position.y = 6; // Koerper-Ursprung liegt in der Mitte, Fluegel haengen am Hals
      root.rotation.x = Math.PI;
      for (const side of [-1, 1]) {
        const w = new K.Group();
        w.position.set(side * 1.5, 2.5, 2.6);
        for (const b of wing) {
          const m = side > 0 ? b : [-b[3], b[1], b[2], -b[0], b[4], b[5], b[6], b[7]];
          w.add(boxMesh(K, m, sel.wingsColor));
        }
        root.add(w);
        st.wings.push({ g: w, side });
      }
      skin.body.add(root);
      st.objects.push(root);
    }

    if (sel.pet && K.Tex) {
      const m = await petMesh(K, sel.pet);
      if (token !== st.token) { if (m) disposeTree(m); return; }
      if (m) {
        const flying = FLYING.has(sel.pet);
        m.userData.base = flying ? { x: -15, y: -8, z: 4 } : { x: -14, y: -16, z: 4 };
        // enge Ansichten (Lobby): Haustier naeher an die Figur und etwas kleiner, damit nichts abgeschnitten wird
        if (opts.pet) {
          const p = opts.pet;
          m.userData.base = { x: flying ? p.x - 1 : p.x, y: flying ? -8 : p.y, z: p.z };
          if (p.scale) m.scale.multiplyScalar(p.scale);
        }
        m.userData.flying = flying;
        v.playerObject.add(m);
        st.objects.push(m);
        st.pet = m;
      }
    }

    st.aura = sel.aura && PARTICLES.aura[sel.aura] && K.Tex ? PARTICLES.aura[sel.aura] : null;
    st.trail = sel.trail && PARTICLES.trail[sel.trail] && K.Tex ? PARTICLES.trail[sel.trail] : null;
    st.K = K;
  }

  function billboard(v, st, m) {
    const pq = m.parent.getWorldQuaternion(new st.K.Quat());
    m.quaternion.copy(pq.invert().multiply(v.camera.quaternion));
  }

  function spawn(v, st, spec, kind) {
    const [shape, colors] = spec;
    const color = colors[Math.floor(Math.random() * colors.length)];
    const m = spriteMesh(st.K, particleCanvas(shape, color), kind === 'trail' ? 2.2 : 2.6);
    let p;
    if (kind === 'aura') {
      const a = Math.random() * Math.PI * 2, r = 6 + Math.random() * 4;
      m.position.set(Math.cos(a) * r, -22 + Math.random() * 30, Math.sin(a) * r);
      p = { mesh: m, vx: 0, vy: 0.06 + Math.random() * 0.05, vz: 0, life: 70 };
    } else {
      m.position.set(-3 + Math.random() * 6, -23 + Math.random() * 2, -2 - Math.random() * 2);
      p = { mesh: m, vx: (Math.random() - 0.5) * 0.04, vy: 0.02 + Math.random() * 0.03, vz: -0.18 - Math.random() * 0.08, life: 50 };
    }
    p.max = p.life;
    v.playerObject.add(m);
    st.particles.push(p);
  }

  function startLoop(v, st) {
    const step = () => {
      if (v.disposed) return;
      st.t++;
      // Fluegel schlagen wie in der Mod
      const t = st.t * 0.06;
      for (const w of st.wings) {
        const flap = 20 + Math.sin(t) * 12;
        w.g.rotation.set(0, (w.side * -flap * Math.PI) / 180, (w.side * 12 * Math.PI) / 180, 'YZX');
      }
      if (st.pet) {
        const b = st.pet.userData.base;
        const bob = st.pet.userData.flying ? Math.sin(st.t * 0.05) * 1.6 : Math.abs(Math.sin(st.t * 0.08)) * 0.6;
        st.pet.position.set(b.x, b.y + bob, b.z);
        if (st.pet.userData.sprite) billboard(v, st, st.pet.userData.sprite);
        else st.pet.rotation.y = 0.55 + Math.sin(st.t * 0.012) * 0.25;
      }
      if (st.K && st.particles.length < 70) {
        if (st.aura && st.t % 4 === 0) spawn(v, st, st.aura, 'aura');
        if (st.trail && st.t % 3 === 0) spawn(v, st, st.trail, 'trail');
      }
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.life--;
        p.mesh.position.x += p.vx; p.mesh.position.y += p.vy; p.mesh.position.z += p.vz;
        const k = Math.min(1, p.life / 15);
        p.mesh.scale.setScalar(Math.max(0.05, k));
        billboard(v, st, p.mesh);
        if (p.life <= 0) {
          p.mesh.parent && p.mesh.parent.remove(p.mesh);
          p.mesh.geometry.dispose(); p.mesh.material.map.dispose(); p.mesh.material.dispose();
          st.particles.splice(i, 1);
        }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---- Emote-Vorschau: gleiche Animation wie im Spiel (emote-anim.js), auf das skinview3d-Modell uebertragen ----
  const PARTS = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];
  const MC_BASE = { head: [0, 0, 0], body: [0, 0, 0], rightArm: [-5, 2, 0], leftArm: [5, 2, 0], rightLeg: [-1.9, 12, 0], leftLeg: [1.9, 12, 0] };
  const SV_BASE = { head: [0, 0, 0], body: [0, -6, 0], rightArm: [-5, -2, 0], leftArm: [5, -2, 0], rightLeg: [-1.9, -12, -0.1], leftLeg: [1.9, -12, -0.1] };

  function resetPose(v) {
    if (!v || !v.playerObject) return;
    const skin = v.playerObject.skin;
    for (const n of PARTS) { skin[n].position.set(...SV_BASE[n]); skin[n].rotation.set(0, 0, 0, 'XYZ'); }
  }

  function poseEmote(skin, id, t) {
    const E = window.GRANIT_EMOTES;
    const m = {};
    for (const n of PARTS) m[n] = { x: MC_BASE[n][0], y: MC_BASE[n][1], z: MC_BASE[n][2], xRot: 0, yRot: 0, zRot: 0 };
    E.apply(m, id, t);
    for (const n of PARTS) {
      const p = m[n], o = skin[n];
      // Minecraft (y nach unten, vorne = -z) -> skinview3d (y nach oben, vorne = +z)
      o.rotation.set(p.xRot, -p.yRot, -p.zRot, 'ZYX');
      o.position.set(p.x, -p.y, -p.z + (n.endsWith('Leg') ? -0.1 : 0));
      if (n === 'body') { // Drehpunkt in Minecraft = Hals, in skinview3d = Koerpermitte
        const off = new o.position.constructor(0, -6, 0).applyQuaternion(o.quaternion);
        o.position.add(off);
      }
    }
  }

  /** skinview3d-Animation, die ein Granit-Emote in Schleife abspielt. */
  function emoteAnimation(id) {
    const E = window.GRANIT_EMOTES;
    const Base = window.skinview3d && Object.getPrototypeOf(window.skinview3d.IdleAnimation);
    if (!E || !E.ALL[id] || !Base) return null;
    const d = E.ALL[id];
    const cycle = d.seconds + 0.7;
    class EmoteAnimation extends Base {
      animate(player) {
        const t = d.loop ? this.progress : this.progress % cycle;
        if (d.loop || t <= d.seconds) poseEmote(player.skin, id, t);
        else resetPose({ playerObject: player });
      }
    }
    return new EmoteAnimation();
  }

  window.Cosm3D = { apply, clear, emoteAnimation, resetPose };
})();
