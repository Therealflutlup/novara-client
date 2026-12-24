// Automatisch aus Emotes.java der Mod erzeugt (port/emotes_js.py) – gleiche Animationen wie im Spiel.
window.GRANIT_EMOTES = (function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (f, a, b) => a + (b - a) * f;
  const ALL = {wave: { id: 'wave', name: 'Winken', seconds: 3, loop: false }, clap: { id: 'clap', name: 'Klatschen', seconds: 3, loop: false }, think: { id: 'think', name: 'Nachdenken', seconds: 4, loop: false }, cheer: { id: 'cheer', name: 'Jubeln', seconds: 3, loop: false }, bow: { id: 'bow', name: 'Verbeugen', seconds: 2.5, loop: false }, facepalm: { id: 'facepalm', name: 'Facepalm', seconds: 3, loop: false }, salute: { id: 'salute', name: 'Salutieren', seconds: 3, loop: false }, sit: { id: 'sit', name: 'Hinsetzen', seconds: 20, loop: true }, zombie: { id: 'zombie', name: 'Zombie', seconds: 10, loop: true }, dance: { id: 'dance', name: 'Tanzen', seconds: 10, loop: true }, dab: { id: 'dab', name: 'Dab', seconds: 2.5, loop: false }, flex: { id: 'flex', name: 'Muskeln zeigen', seconds: 3, loop: false }, spin: { id: 'spin', name: 'Drehen', seconds: 4, loop: false }, robot: { id: 'robot', name: 'Roboter', seconds: 10, loop: true }, helicopter: { id: 'helicopter', name: 'Propeller', seconds: 4, loop: false }, selfie: { id: 'selfie', name: 'Selfie', seconds: 3.2, loop: false }, silvester: { id: 'silvester', name: 'Silvester', seconds: 5, loop: false }};
    const PI = Math.PI;

    
    function ease(x) {
        x = clamp(x, 0, 1);
        return x * x * (3 - 2 * x);
    }

    
    function out(x) {
        x = clamp(x, 0, 1);
        let i = 1 - x;
        return 1 - i * i * i;
    }

    
    function blend(t, dur, loop) {
        let fadeIn = ease(t / 0.35);
        if (loop) return fadeIn;
        return Math.min(fadeIn, ease((dur - t) / 0.4));
    }

    
    function keys(t, ...k) {
        if (t <= k[0]) return k[1];
        for (let i = 0; i + 3 < k.length; i += 2) {
            if (t <= k[i + 2]) return lerp(ease((t - k[i]) / (k[i + 2] - k[i])), k[i + 1], k[i + 3]);
        }
        return k[k.length - 1];
    }

    function mix(p, pitch, yaw, roll, k) {
        p.xRot += (pitch - p.xRot) * k;
        p.yRot += (yaw - p.yRot) * k;
        p.zRot += (roll - p.zRot) * k;
    }

    function mixPos(p, x, y, z, k) {
        p.x += (x - p.x) * k;
        p.y += (y - p.y) * k;
        p.z += (z - p.z) * k;
    }

    
    function lift(m, dy, k) {
        mixPos(m.head, m.head.x, dy, m.head.z, k);
        mixPos(m.body, m.body.x, dy, m.body.z, k);
        mixPos(m.rightArm, m.rightArm.x, 2 + dy, m.rightArm.z, k);
        mixPos(m.leftArm, m.leftArm.x, 2 + dy, m.leftArm.z, k);
        mixPos(m.rightLeg, m.rightLeg.x, 12 + dy, m.rightLeg.z, k);
        mixPos(m.leftLeg, m.leftLeg.x, 12 + dy, m.leftLeg.z, k);
    }

    
    function turn(m, a, k) {
        let c = Math.cos(a), s = Math.sin(a);
        const parts = [m.head, m.body, m.rightArm, m.leftArm, m.rightLeg, m.leftLeg];
        const px = [0, 0, -5, 5, -1.9, 1.9];
        for (let i = 0; i < parts.length; i++) {
            p = parts[i];
            let x = px[i] * c, z = -px[i] * s;
            mixPos(p, x, p.y, z, k);
            p.yRot += a * k;
        }
    }

    
    function bend(m, a, k) {
        let c = Math.cos(a), s = Math.sin(a);
        mixPos(m.body, 0, 12 - 12 * c, -12 * s, k);
        mixPos(m.head, 0, 12 - 12 * c, -12 * s, k);
        mixPos(m.rightArm, -5, 12 - 10 * c, -10 * s, k);
        mixPos(m.leftArm, 5, 12 - 10 * c, -10 * s, k);
        m.body.xRot += (a - m.body.xRot) * k;
    }

    
    function apply(m, id, t) {
        let d = ALL[id];
        if (d == null) return;
        let k = blend(t, d.seconds, d.loop);
        switch (id) {
            case "wave": {
                let up = out(t / 0.45);
                let w = Math.sin(t * 10) * 0.5 * ease((t - 0.3) / 0.3);
                mix(m.rightArm, -PI * 0.82 * up, -0.1, -0.3 * up + w, k);
                mix(m.leftArm, 0.08, 0, -0.08, k);
                mix(m.head, -0.1, -0.25, Math.sin(t * 5) * 0.08, k);
                mix(m.body, 0, -0.1, Math.sin(t * 5) * 0.03, k);
            break; }
            case "clap": {
                let c = Math.abs(Math.sin(t * 7.5));
                let a = 0.12 + (1 - c) * 0.55;
                mix(m.rightArm, -1.3, -a, 0, k);
                mix(m.leftArm, -1.3, a, 0, k);
                mix(m.head, 0.1 + c * 0.08, 0, 0, k);
                lift(m, c * 0.5, k);
            break; }
            case "think": {
                let tap = Math.max(0, Math.sin(t * 4)) * 0.08;
                mix(m.rightArm, -2.05 + tap, -0.7, 0.05, k);
                mix(m.leftArm, -0.75, 0.75, 0, k);
                mix(m.head, keys(t, 0, 0.1, 1.5, 0.3, 2.5, 0.15, 4, 0.3), keys(t, 0, -0.1, 1.8, -0.4, 3, 0.25), Math.sin(t * 1.6) * 0.1, k);
                mix(m.body, 0.05, 0, 0, k);
            break; }
            case "cheer": {
                let b = Math.sin(t * 9);
                let jump = Math.max(0, b);
                mix(m.rightArm, -PI + 0.15 - jump * 0.25, 0, -0.3 - jump * 0.15, k);
                mix(m.leftArm, -PI + 0.15 - jump * 0.25, 0, 0.3 + jump * 0.15, k);
                mix(m.head, -0.35 - jump * 0.1, 0, 0, k);
                mix(m.rightLeg, -jump * 0.2, 0, 0.06, k);
                mix(m.leftLeg, -jump * 0.2, 0, -0.06, k);
                lift(m, -jump * 2.5, k);
            break; }
            case "bow": {
                let e = keys(t, 0, 0, 0.8, 1, 1.6, 1, 2.3, 0);
                bend(m, 0.8 * e, k);
                mix(m.head, 0.8 * e + 0.25 * e, 0, 0, k);
                mix(m.rightArm, 0.8 * e + 0.15, 0, 0.05, k);
                mix(m.leftArm, 0.8 * e - 0.9 * e, 0.5 * e, -0.05, k);
            break; }
            case "facepalm": {
                let hit = out(t / 0.35);
                let shake = Math.sin(t * 7) * 0.12 * ease((t - 0.4) / 0.3);
                mix(m.rightArm, -2.25 * hit, -0.6, 0, k);
                mix(m.head, 0.45 * hit, shake, 0, k);
                mix(m.body, 0.12 * hit, shake * 0.5, 0, k);
                mix(m.leftArm, 0.1, 0, -0.1, k);
            break; }
            case "salute": {
                let snap = out(t / 0.25);
                mix(m.rightArm, -2.45 * snap, -0.8, 0.1, k);
                mix(m.head, -0.08, 0, 0, k);
                mix(m.leftArm, 0, 0, -0.03, k);
                mix(m.rightLeg, 0, 0, 0.02, k);
                mix(m.leftLeg, 0, 0, -0.02, k);
            break; }
            case "sit": {
                let breathe = Math.sin(t * 1.8) * 0.03;
                lift(m, 10, k);
                mix(m.rightLeg, -PI / 2, 0.22, 0, k);
                mix(m.leftLeg, -PI / 2, -0.22, 0, k);
                mix(m.rightArm, -0.65 + breathe, 0, 0.15, k);
                mix(m.leftArm, -0.65 + breathe, 0, -0.15, k);
                mix(m.head, breathe, Math.sin(t * 0.5) * 0.35, 0, k);
                mix(m.body, -0.05, 0, 0, k);
            break; }
            case "zombie": {
                let step = Math.sin(t * 3);
                mix(m.rightArm, -PI / 2 + step * 0.12, -0.05, 0.05, k);
                mix(m.leftArm, -PI / 2 - step * 0.12, 0.05, -0.05, k);
                mix(m.rightLeg, step * 0.35, 0, 0.03, k);
                mix(m.leftLeg, -step * 0.35, 0, -0.03, k);
                mix(m.head, 0.15 + Math.sin(t * 1.4) * 0.1, Math.sin(t * 1.1) * 0.35, 0.25, k);
                mix(m.body, 0.08, step * 0.06, Math.sin(t * 1.5) * 0.05, k);
                lift(m, Math.abs(step) * 0.6, k);
            break; }
            case "dance": {
                let beat = t * 7;
                let b = Math.sin(beat), bounce = Math.abs(Math.sin(beat));
                let move = Math.floor(t / 2.5) % 3; // drei Tanzschritte im Wechsel
                if (move == 0) {
                    mix(m.rightArm, -1.0 - b * 1.1, 0, 0.35, k);
                    mix(m.leftArm, -1.0 + b * 1.1, 0, -0.35, k);
                } else if (move == 1) {
                    mix(m.rightArm, -PI + 0.2, 0, -0.4 - b * 0.4, k);
                    mix(m.leftArm, -0.3, 0, -0.9 - b * 0.4, k);
                } else {
                    mix(m.rightArm, -0.4, 0, 1.2 + b * 0.35, k);
                    mix(m.leftArm, -0.4, 0, -1.2 + b * 0.35, k);
                }
                mix(m.rightLeg, Math.max(0, b) * -0.55, 0, 0.08, k);
                mix(m.leftLeg, Math.max(0, -b) * -0.55, 0, -0.08, k);
                mix(m.body, 0, b * 0.22, 0, k);
                mix(m.head, -0.05 + bounce * 0.12, b * 0.3, Math.sin(beat * 0.5) * 0.18, k);
                lift(m, bounce * 1.2, k);
            break; }
            case "dab": {
                let e = out(t / 0.22);
                mix(m.head, 0.7 * e, 0.6 * e, 0.1 * e, k);
                mix(m.rightArm, -1.6 * e, -0.95 * e, 0, k);
                mix(m.leftArm, -2.4 * e, -0.35, 0.65 * e, k);
                mix(m.body, 0.12 * e, 0.15 * e, 0, k);
                mix(m.rightLeg, 0, 0, 0.12 * e, k);
                mix(m.leftLeg, 0, 0, -0.08 * e, k);
            break; }
            case "flex": {
                let pump = ease(0.5 + 0.5 * Math.sin(t * 6));
                mix(m.rightArm, -0.3 * pump, -0.3, 2.0 + pump * 0.35, k);
                mix(m.leftArm, -0.3 * pump, 0.3, -2.0 - pump * 0.35, k);
                mix(m.head, -0.2, Math.sin(t * 2) * 0.2, 0, k);
                mix(m.body, -0.08 * pump, 0, 0, k);
                mix(m.rightLeg, 0, 0, 0.1, k);
                mix(m.leftLeg, 0, 0, -0.1, k);
            break; }
            case "spin": {
                // zwei volle Drehungen mit Anlauf und Abbremsen
                let a = ease(clamp((t - 0.3) / 3.2, 0, 1)) * PI * 4;
                mix(m.rightArm, -1.35, -0.45, 0, k);
                mix(m.leftArm, -1.35, 0.45, 0, k);
                mix(m.head, -0.15, 0, 0, k);
                m.head.zRot = 0; m.body.zRot = 0; m.rightLeg.zRot = 0; m.leftLeg.zRot = 0;
                turn(m, a, 1);
                lift(m, -Math.abs(Math.sin(a * 0.5)) * 1.5, k);
            break; }
            case "robot": {
                // abgehackte Schritte mit kurzer Bewegung dazwischen
                let ph = t * 2.5;
                let step = Math.floor(ph) % 4;
                let f = out((ph - Math.floor(ph)) / 0.35);
                const ra = [-1.57, 0, -1.57, -0.8], la = [0, -1.57, -0.8, -1.57], hy = [0.5, -0.5, 0, 0.5];
                let prev = (step + 3) % 4;
                mix(m.rightArm, lerp(f, ra[prev], ra[step]), 0, 0, k);
                mix(m.leftArm, lerp(f, la[prev], la[step]), 0, 0, k);
                mix(m.head, 0, lerp(f, hy[prev], hy[step]), 0, k);
                mix(m.rightLeg, step % 2 == 0 ? -0.25 * f : 0, 0, 0, k);
                mix(m.leftLeg, step % 2 == 1 ? -0.25 * f : 0, 0, 0, k);
                mix(m.body, 0, lerp(f, hy[prev], hy[step]) * 0.3, 0, k);
            break; }
            case "helicopter": {
                let spin = ease(clamp(t / 1.2, 0, 1)) * 18;
                mix(m.rightArm, -PI, 0, 0, k);
                m.rightArm.yRot = t * spin;
                mix(m.leftArm, 0.15, 0, -0.25, k);
                mix(m.head, -0.45, 0, 0, k);
                let hover = ease((t - 1.2) / 0.8) * ease((d.seconds - t) / 0.6);
                lift(m, -hover * (2.5 + Math.sin(t * 5) * 0.8), k);
                mix(m.rightLeg, hover * -0.15, 0, 0.1 * hover, k);
                mix(m.leftLeg, hover * 0.1, 0, -0.1 * hover, k);
            break; }
            case "selfie": {
                let up = out(t / 0.4);
                let bob = Math.sin(t * 3.2) * 0.05;
                mix(m.rightArm, -1.75 * up + bob, -0.55, 0.18, k);
                mix(m.leftArm, -0.55 * up, 0.28, -0.22, k);
                mix(m.head, -0.08, -0.12, 0.06, k);
                mix(m.body, 0, -0.18, 0.04, k);
            break; }
            case "silvester": {
                let party = ease((t - 0.7) / 0.6);
                let j = Math.max(0, Math.sin(t * 7));
                mix(m.rightArm, (-PI + 0.15) * party - 0.2, 0, -0.35 - j * 0.2, k);
                mix(m.leftArm, (-PI + 0.15) * party + 0.2, 0, 0.35 + j * 0.2, k);
                mix(m.head, -0.45 * party, Math.sin(t * 2.2) * 0.2, 0, k);
                mix(m.body, -0.06 * party, 0, Math.sin(t * 6) * 0.05, k);
                mix(m.rightLeg, -j * 0.18, 0, 0.06, k);
                mix(m.leftLeg, -j * 0.18, 0, -0.06, k);
                lift(m, -j * 1.6 * party, k);
            break; }
            default: break;
        }
    }

  return { ALL, apply };
})();
