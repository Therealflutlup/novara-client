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
    },
    trail: {
      flame: ['square', ['#ffb020', '#ff7a1a', '#ffe066']], soul: ['square', ['#22d3ee', '#67e8f9']],
      snow: ['star', ['#ffffff', '#dbeafe']], hearts: ['heart', ['#ff3b5c', '#ff6b81']],
      stars: ['star', ['#ffffff', '#fff6c8']], cherry: ['square', ['#f9a8d4', '#fbcfe8']],
      notes: ['note', ['#4ade80', '#60a5fa', '#f472b6', '#facc15']], cloud: ['square', ['#f1f5f9', '#e2e8f0']],
      enchant: ['spark', ['#c4b5fd', '#a78bfa']], bubbles: ['ring', ['#93c5fd', '#bfdbfe']],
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
  async function apply(v, sel) {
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
      const img = await loadImage(`cosm/pet/${sel.pet}.png`);
      if (token !== st.token) return;
      if (img) {
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        cv.getContext('2d').drawImage(img, 0, 0);
        const m = spriteMesh(K, cv, 8);
        const flying = FLYING.has(sel.pet);
        m.userData.base = flying ? { x: -11, y: 1, z: 4 } : { x: -10.5, y: -14.5, z: 5 };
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
        billboard(v, st, st.pet);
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

  window.Cosm3D = { apply, clear };
})();
