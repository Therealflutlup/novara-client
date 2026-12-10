'use strict';
// Pixel-Landschaft fuer die Startseite: Himmel, Wolken, Berge, Huegel mit Baeumen.
// Wird in niedriger Aufloesung gezeichnet und hart hochskaliert (keine Unschaerfe).
(function () {
  const PALETTES = {
    day: { sky: ['#5fa8e8', '#7dbcf0', '#9ccdf4', '#bfe0f7'], sun: '#fff3b0', far: '#7f9fc4', mid: '#4f8a4a', midDark: '#3d6f39', grass: '#5fae4f', dirt: '#7a5537', dirtDark: '#5d3f28', tree: '#2f6b2c', trunk: '#5b3b22', cloud: '#ffffff', stars: false },
    sunset: { sky: ['#2b2350', '#5a3463', '#a54a5a', '#e9844f', '#f6b45e'], sun: '#ffd27a', far: '#6b4560', mid: '#3d4a3a', midDark: '#2c372b', grass: '#4d7a3e', dirt: '#5e3f2b', dirtDark: '#45301f', tree: '#253a24', trunk: '#3f2a1a', cloud: '#f7b78c', stars: false },
    night: { sky: ['#05070f', '#0a1024', '#111a36', '#182447'], sun: '#e8ecf7', far: '#1c2742', mid: '#16261c', midDark: '#101c15', grass: '#244a2a', dirt: '#2e2118', dirtDark: '#221810', tree: '#0f2214', trunk: '#24180f', cloud: '#2a3555', stars: true },
    nether: { sky: ['#1a0505', '#2e0a08', '#4a120c', '#6b1d10'], sun: '#ff9b3d', far: '#3d0f0c', mid: '#5c1a14', midDark: '#40110d', grass: '#8a2a1e', dirt: '#4a1712', dirtDark: '#33100c', tree: '#2a0a08', trunk: '#1c0605', cloud: '#5a1a12', stars: false },
  };
  const SCALE = 4;

  function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
  function noise1(seed, n) {
    const r = rng(seed); const pts = []; for (let i = 0; i < n; i++) pts.push(r());
    return (x) => { const i = Math.floor(x) % n, f = x - Math.floor(x), a = pts[(i + n) % n], b = pts[(i + 1 + n) % n]; const t = f * f * (3 - 2 * f); return a + (b - a) * t; };
  }

  function create(canvas) {
    const ctx = canvas.getContext('2d');
    let mode = 'auto', w = 0, h = 0, t = 0, raf = 0, last = 0;
    const nFar = noise1(11, 64), nFar2 = noise1(23, 64), nMid = noise1(37, 64), nMid2 = noise1(51, 64);
    const r = rng(99);
    const clouds = Array.from({ length: 7 }, () => ({ x: r() * 400, y: 8 + r() * 40, w: 18 + Math.floor(r() * 26), s: 0.6 + r() * 0.8 }));
    const stars = Array.from({ length: 90 }, () => ({ x: r(), y: r() * 0.55, b: r() }));
    const trees = Array.from({ length: 22 }, () => ({ x: r(), s: 0.7 + r() * 0.6 }));
    const flakes = Array.from({ length: 140 }, () => ({ x: r(), y: r(), v: 0.4 + r() * 0.8, d: r() * 6 }));
    const flies = Array.from({ length: 26 }, () => ({ x: r(), y: 0.55 + r() * 0.35, p: r() * 6, s: 0.3 + r() * 0.7 }));
    const birds = Array.from({ length: 4 }, () => ({ x: r(), y: 0.12 + r() * 0.2, v: 0.25 + r() * 0.2, p: r() * 6 }));
    let mx = 0, tmx = 0;
    const winter = () => [11, 0, 1].includes(new Date().getMonth());
    canvas.parentElement.addEventListener('mousemove', (e) => {
      const rc = canvas.getBoundingClientRect();
      tmx = ((e.clientX - rc.left) / rc.width - 0.5) * 2;
    });

    function pal() {
      if (mode !== 'auto') return PALETTES[mode] || PALETTES.day;
      const hr = new Date().getHours();
      return hr >= 21 || hr < 6 ? PALETTES.night : hr >= 18 || hr < 8 ? PALETTES.sunset : PALETTES.day;
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(80, Math.ceil(rect.width / SCALE));
      h = Math.max(60, Math.ceil(rect.height / SCALE));
      canvas.width = w; canvas.height = h;
      ctx.imageSmoothingEnabled = false;
    }

    function draw() {
      const p = pal();
      // Himmel in Stufen
      const bands = p.sky.length;
      for (let i = 0; i < bands; i++) {
        ctx.fillStyle = p.sky[i];
        const y0 = Math.floor((h * 0.7 * i) / bands), y1 = Math.floor((h * 0.7 * (i + 1)) / bands);
        ctx.fillRect(0, y0, w, (i === bands - 1 ? h : y1) - y0);
      }
      if (p.stars) {
        for (const s of stars) {
          const tw = (Math.sin(t * 0.05 + s.b * 20) + 1) / 2;
          ctx.fillStyle = `rgba(255,255,255,${0.35 + tw * 0.65})`;
          ctx.fillRect(Math.floor(s.x * w), Math.floor(s.y * h), 1, 1);
        }
      }
      // Sonne / Mond (eckig)
      const sx = Math.floor(w * 0.56), sy = Math.floor(h * (p.stars ? 0.14 : p === PALETTES.sunset ? 0.42 : 0.12));
      ctx.fillStyle = p.sun; ctx.globalAlpha = 0.25; ctx.fillRect(sx - 3, sy - 3, 16, 16); ctx.globalAlpha = 1;
      ctx.fillRect(sx, sy, 10, 10);
      if (p.stars) { ctx.fillStyle = '#c9cfe0'; ctx.fillRect(sx + 2, sy + 2, 2, 2); ctx.fillRect(sx + 6, sy + 5, 2, 2); }
      // Wolken
      ctx.fillStyle = p.cloud;
      ctx.globalAlpha = p.stars ? 0.5 : 0.9;
      for (const c of clouds) {
        const x = Math.floor(((c.x + t * 0.04 * c.s) % (w + 60)) - 40);
        ctx.fillRect(x, Math.floor(c.y * h / 120), c.w, 4);
        ctx.fillRect(x + 4, Math.floor(c.y * h / 120) - 3, c.w - 10, 3);
      }
      ctx.globalAlpha = 1;
      // Ferne Berge
      mx += (tmx - mx) * 0.08;
      const pFar = mx * 3, pMid = mx * 7;
      ctx.fillStyle = p.far;
      for (let x = 0; x < w; x++) {
        const v = nFar((x + pFar) / 22 + t * 0.0006) * 0.7 + nFar2((x + pFar) / 7) * 0.3;
        const top = Math.floor(h * 0.34 + (1 - v) * h * 0.2);
        ctx.fillRect(x, top - (top % 2), 1, h);
        if (winter() && v > 0.62) { ctx.fillStyle = '#eef3fa'; ctx.fillRect(x, top - (top % 2), 1, 2 + Math.floor((v - 0.62) * 10)); ctx.fillStyle = p.far; }
      }
      // Voegel am Tag
      if (!p.stars && p !== PALETTES.nether) {
        ctx.fillStyle = 'rgba(30,30,40,.55)';
        for (const b of birds) {
          const bx = Math.floor(((b.x * w + t * b.v) % (w + 40)) - 20), by = Math.floor(b.y * h + Math.sin(t * 0.05 + b.p) * 2);
          const flap = Math.floor(t * 0.25 + b.p) % 2;
          ctx.fillRect(bx, by, 1, 1); ctx.fillRect(bx - 1, by - 1 + flap, 1, 1); ctx.fillRect(bx + 1, by - 1 + flap, 1, 1);
          ctx.fillRect(bx - 2, by - flap, 1, 1); ctx.fillRect(bx + 2, by - flap, 1, 1);
        }
      }
      // Huegel mit Baeumen
      const midTop = (x) => Math.floor(h * 0.55 + (1 - (nMid((x + pMid) / 30) * 0.75 + nMid2((x + pMid) / 9) * 0.25)) * h * 0.14);
      for (let x = 0; x < w; x++) {
        const top = midTop(x);
        ctx.fillStyle = p.mid; ctx.fillRect(x, top - (top % 2), 1, h);
        ctx.fillStyle = p.midDark; ctx.fillRect(x, top - (top % 2) + 6, 1, h);
      }
      for (const tr of trees) {
        const x = Math.floor(tr.x * w - pMid), base = midTop(x) - (midTop(x) % 2);
        const s = Math.max(2, Math.floor(4 * tr.s));
        ctx.fillStyle = p.trunk; ctx.fillRect(x, base - s * 2, 2, s * 2);
        ctx.fillStyle = p.tree; ctx.fillRect(x - s + 1, base - s * 4, s * 2, s * 2); ctx.fillRect(x - s + 2, base - s * 5, s * 2 - 2, s);
        if (winter()) { ctx.fillStyle = '#e8eef6'; ctx.fillRect(x - s + 2, base - s * 5, s * 2 - 2, 1); ctx.fillRect(x - s + 1, base - s * 4, s * 2, 1); }
      }
      // Boden vorne (Gras + Erde)
      const g = Math.floor(h * 0.82);
      ctx.fillStyle = winter() ? '#e6edf5' : p.grass; ctx.fillRect(0, g, w, 3);
      ctx.fillStyle = p.dirt; ctx.fillRect(0, g + 3, w, h);
      ctx.fillStyle = p.dirtDark;
      for (let x = 0; x < w; x += 4) for (let y = g + 5; y < h; y += 4) if (((x * 7 + y * 13) % 11) < 3) ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = p.grass;
      for (let x = 0; x < w; x += 3) if ((x * 5) % 7 < 3) ctx.fillRect(x, g + 3, 1, 1 + (x % 2));
      // Gluehwuermchen in der Nacht
      if (p.stars) {
        for (const f of flies) {
          const a = (Math.sin(t * 0.08 * f.s + f.p) + 1) / 2;
          if (a < 0.35) continue;
          ctx.fillStyle = `rgba(214,255,120,${a})`;
          const fx = Math.floor((f.x * w + Math.sin(t * 0.02 + f.p) * 6) % w), fy = Math.floor(f.y * h + Math.cos(t * 0.03 + f.p) * 4);
          ctx.fillRect(fx, fy, 1, 1);
          if (a > 0.85) { ctx.fillStyle = 'rgba(214,255,120,.25)'; ctx.fillRect(fx - 1, fy, 3, 1); ctx.fillRect(fx, fy - 1, 1, 3); }
        }
      }
      // Schnee im Winter
      if (winter() && p !== PALETTES.nether) {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        for (const f of flakes) {
          const fy = Math.floor(((f.y * h + t * f.v * 0.6) % (h + 4)) - 2);
          const fx = Math.floor(((f.x * w + Math.sin(t * 0.03 + f.d) * 3 - mx * 4 * f.v) % w + w) % w);
          ctx.fillRect(fx, fy, f.v > 0.9 ? 2 : 1, f.v > 0.9 ? 2 : 1);
        }
      }
      // Glut im Nether
      if (p === PALETTES.nether) {
        for (const f of flakes) {
          const fy = Math.floor(h - ((f.y * h + t * f.v * 0.5) % (h + 4)));
          ctx.fillStyle = `rgba(255,${120 + Math.floor(f.d * 20)},40,${0.4 + f.v * 0.4})`;
          ctx.fillRect(Math.floor(f.x * w + Math.sin(t * 0.04 + f.d) * 3), fy, 1, 1);
        }
      }
    }

    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 45) return;
      last = now; t++;
      draw();
    }

    const ro = new ResizeObserver(() => { resize(); draw(); });
    ro.observe(canvas);
    resize(); draw();
    raf = requestAnimationFrame(loop);
    return {
      setMode(m) { mode = m || 'auto'; draw(); },
      palette() { return pal(); },
      stop() { cancelAnimationFrame(raf); ro.disconnect(); },
    };
  }

  window.NovaraLandscape = { create, PALETTES };
})();
