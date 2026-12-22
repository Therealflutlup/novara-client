import math, json, re, sys, colorsys
ns = {'__name__': 'models'}
exec(open('/tmp/nc/tools/models.py').read(), ns)
B, ring, disc, circle_ring, sh, mix = ns['B'], ns['ring'], ns['disc'], ns['circle_ring'], ns['sh'], ns['mix']
feather_wing, membrane_wing, lobe_wing = ns['feather_wing'], ns['membrane_wing'], ns['lobe_wing']
HATS, WINGS = {}, {}
HN, WN = {}, {}
def hat(i, n, b): HATS[i] = b; HN[i] = n
def wing(i, n, b): WINGS[i] = b; WN[i] = n

# ---------------- Huete ----------------
def cowboy():
    BR, BR2, BAND = 0xFF8B5A2B, 0xFF6E4420, 0xFF3B2414
    b = disc(-8.6, -8.0, 7.2, BR)
    b += [B(-7.6, -9.6, -2.5, -6.2, -8.4, 2.5, BR2), B(6.2, -9.6, -2.5, 7.6, -8.4, 2.5, BR2)]
    b += [B(-3.6, -11.2, -3.6, 3.6, -8.6, 3.6, BR), B(-3.0, -11.8, -3.0, -0.4, -11.2, 3.0, BR2), B(0.4, -11.8, -3.0, 3.0, -11.2, 3.0, BR2)]
    b += ring(-9.4, -8.6, 3.8, 0.3, BAND)
    b += [B(-0.5, -9.3, -3.95, 0.5, -8.7, -3.8, 0xFFE8B84A, True)]
    return b
def mushroom():
    R, R2, W = 0xFFD62828, 0xFFB51F1F, 0xFFF5F5F5
    b = disc(-9.0, -8.0, 5.6, R2) + disc(-10.2, -9.0, 5.0, R) + disc(-11.2, -10.2, 4.0, R) + disc(-11.9, -11.2, 2.6, R2)
    for (x, y, z) in ((-3.2, -10.6, -3.4), (2.6, -10.8, -3.6), (0, -11.6, -1.8), (-3.8, -9.8, 1.6), (3.6, -9.8, 1.2), (0.6, -11.1, 2.4), (-1.6, -12.0, 0.4)):
        b.append(B(x - 0.7, y - 0.6, z - 0.7, x + 0.7, y + 0.6, z + 0.7, W))
    return b
def propeller():
    C = (0xFFE23B3B, 0xFF3B7BE2, 0xFFF5C542, 0xFF2FBF71)
    b = [B(-4.5, -9.6, -4.5, 0, -8.0, 0, C[0]), B(0, -9.6, -4.5, 4.5, -8.0, 0, C[1]), B(-4.5, -9.6, 0, 0, -8.0, 4.5, C[2]), B(0, -9.6, 0, 4.5, -8.0, 4.5, C[3])]
    b += [B(-3.4, -10.4, -3.4, 3.4, -9.6, 3.4, 0xFFF5F5F5), B(-0.3, -12.2, -0.3, 0.3, -10.4, 0.3, 0xFF8A8A99)]
    b += [B(-5.6, -12.6, -0.5, 5.6, -12.2, 0.5, 0xFFE23B3B), B(-0.5, -12.6, -5.6, 0.5, -12.2, 5.6, 0xFF3B7BE2), B(-0.7, -12.9, -0.7, 0.7, -12.2, 0.7, 0xFFF5C542, True)]
    return b
def witch():
    K, K2, P = 0xFF231A2E, 0xFF34283F, 0xFF8E44AD
    b = disc(-8.7, -8.0, 7.0, K)
    shift = 0.0
    r = 4.0
    y = -8.7
    for i in range(9):
        h = 1.1
        b.append(B(-r, y - h, -r + shift * 0.3, r, y, r + shift * 0.3, K2 if i % 2 else K))
        y -= h; r *= 0.82; shift += 0.55
    b.append(B(-0.5 + 0.1, y - 1.2, 2.2, 0.6, y, 3.6, K))
    b += ring(-9.6, -8.7, 4.1, 0.35, P)
    b += [B(-0.8, -9.7, -4.3, 0.8, -8.6, -4.1, 0xFFF5C542, True)]
    return b
def graduation():
    K = 0xFF15151B
    b = [B(-4.4, -9.6, -4.4, 4.4, -8.0, 4.4, K), B(-6.2, -10.2, -6.2, 6.2, -9.6, 6.2, 0xFF1F1F27), B(-0.6, -10.5, -0.6, 0.6, -10.2, 0.6, 0xFFF5C542, True)]
    b += [B(0.0, -10.4, -0.2, 5.4, -10.2, 0.2, 0xFFF5C542), B(5.2, -10.2, -0.25, 5.6, -7.0, 0.25, 0xFFF5C542), B(5.0, -7.0, -0.5, 5.8, -5.6, 0.5, 0xFFFFD84A, True)]
    return b
def reindeer():
    A, A2 = 0xFF8A5A33, 0xFFA8744A
    b = [B(-4.3, -8.7, -0.6, 4.3, -8.0, 0.6, 0xFF6B4423)]
    for s in (-1, 1):
        pts = [(2.6, -8.6), (3.2, -10.0), (3.6, -11.4), (4.4, -12.6), (5.4, -13.6)]
        for (x, y) in pts:
            b.append(B(s * x - 0.45, y - 0.8, -0.45, s * x + 0.45, y + 0.6, 0.45, A))
        for (x0, y0, x1, y1) in ((3.6, -11.2, 5.4, -11.8), (4.4, -12.4, 4.0, -14.4), (3.2, -10.0, 1.8, -11.2)):
            n = 3
            for k in range(n + 1):
                u = k / n
                x, y = x0 + (x1 - x0) * u, y0 + (y1 - y0) * u
                b.append(B(s * x - 0.35, y - 0.35, -0.35, s * x + 0.35, y + 0.35, 0.35, A2))
    b.append(B(-0.6, -3.2, -4.6, 0.6, -2.2, -4.05, 0xFFE11D1D, True))
    return b
def dino():
    G, G2, T = 0xFF2FBF71, 0xFF23965A, 0xFFB7FFC9
    b = ring(-8.8, -8.0, 4.3, 0.5, G2)
    for i, z in enumerate((-3.4, -1.8, -0.2, 1.4, 3.0)):
        h = (1.6, 2.6, 3.2, 2.6, 1.8)[i]
        b.append(B(-0.6, -8.2 - h, z - 0.6, 0.6, -8.0, z + 0.6, G))
        b.append(B(-0.35, -8.2 - h - 0.7, z - 0.35, 0.35, -8.2 - h, z + 0.35, T, True))
    return b
def sombrero():
    S, S2, R, Gr = 0xFFE8C170, 0xFFC99A47, 0xFFE23B3B, 0xFF2FBF71
    b = disc(-8.5, -8.0, 9.2, S) + circle_ring(-9.1, -8.5, 9.0, 0.6, R, n=32)
    b += disc(-9.0, -8.5, 6.5, S2)
    r, y = 3.8, -9.0
    for i in range(5):
        b.append(B(-r, y - 0.9, -r, r, y, r, S if i % 2 == 0 else S2)); y -= 0.9; r *= 0.86
    b += ring(-9.9, -9.0, 3.9, 0.3, Gr) + ring(-10.7, -9.9, 3.5, 0.3, R)
    return b
def samurai():
    R, R2, G = 0xFF7A1F1F, 0xFF5A1414, 0xFFF5C542
    b = ring(-9.4, -6.0, 4.6, 0.6, R) + disc(-10.4, -9.4, 4.3, R2) + disc(-11.0, -10.4, 3.2, R)
    b += [B(-0.4, -11.6, -0.4, 0.4, -11.0, 0.4, G, True)]
    for s in (-1, 1):
        for k in range(6):
            x = s * (0.6 + k * 0.75); y = -9.2 - k * 1.0
            b.append(B(x - 0.4, y - 0.5, -5.1, x + 0.4, y + 0.5, -4.6, G, k == 5))
        b.append(B(s * 4.6 - (0.6 if s > 0 else 0), -6.2, -2.8, s * 4.6 + (0 if s > 0 else 0.6), -2.4, 3.6, R2))
    b.append(B(-1.0, -9.6, -5.2, 1.0, -8.4, -4.6, G))
    return b

hat('cowboy', 'Cowboyhut', cowboy())
hat('mushroom', 'Pilzhut', mushroom())
hat('propeller', 'Propellermütze', propeller())
hat('witch', 'Hexenhut', witch())
hat('graduation', 'Doktorhut', graduation())
hat('reindeer', 'Rentiergeweih', reindeer())
hat('dino', 'Dino-Kamm', dino())
hat('sombrero', 'Sombrero', sombrero())
hat('samurai', 'Samurai-Helm', samurai())

# ---------------- Fluegel ----------------
L = lambda t: 9 + 5 * math.sin(t * math.pi * 0.9) - 6 * t * t
wing('emerald', 'Smaragdflügel', feather_wing(12.5, 4.5, L, (0xFF7CF5B0, 0xFF2FBF71, 0xFF14804A), 0xFFC8FFE0, glow=False, tip_glow=0xFFB7FFD9))
rb = feather_wing(12.5, 4.5, L, (0xFFFFFFFF, 0xFFFFFFFF, 0xFFFFFFFF), 0xFFFFFFFF)
out = []
for bx in rb:
    if bx[6] == 0xFFFFFFFF and bx[2] == 0.0:
        out.append(bx); continue
    cx = (bx[0] + bx[3]) / 2
    r, g, bb = colorsys.hsv_to_rgb((cx / 13.0) * 0.85, 0.75, 1.0)
    bx = list(bx); bx[6] = 0xFF000000 | (int(r * 255) << 16) | (int(g * 255) << 8) | int(bb * 255); bx[7] = True
    out.append(bx)
wing('rainbow', 'Regenbogenflügel', out)
wing('void', 'Leerenflügel', membrane_wing(13, [(0.3, 8), (0.58, 9.5), (0.82, 7)], 0xFF0B0612, 0xFF4A1475, 0xFF12021F, claw=0xFFC084FC))
lava = membrane_wing(12.5, [(0.28, 7), (0.55, 8.5), (0.8, 6)], 0xFF1A0A05, 0xFFFF7A1A, 0xFF9A1A0A, claw=0xFFFFD23F)
lava = [list(b[:7]) + [b[6] != 0xFF1A0A05] for b in lava]
wing('lava', 'Lavaflügel', lava)
wing('leaf', 'Blätterflügel', lobe_wing(
    [(4.8, -3.0, 5.0, 3.6, 0xFF86EFAC, 0xFF15803D), (3.4, 3.0, 3.6, 2.8, 0xFF4ADE80, 0xFF166534)],
    [(0.3, -0.2, 9.0, -5.4, 0xFF14532D), (0.3, 0.3, 6.0, 4.6, 0xFF14532D), (2.5, -1.2, 4.6, -5.6, 0xFF14532D), (4.6, -2.6, 7.6, -0.8, 0xFF14532D)],
    [], alpha=0xFF))
st = feather_wing(12.5, 4.5, L, (0xFF1E2A6E, 0xFF15204F, 0xFF0B1033), 0xFF2A3A8A)
import random
random.seed(7)
for _ in range(16):
    x, y = random.uniform(1, 11), random.uniform(-3, 9)
    st.append(B(x - 0.3, y - 0.3, 1.0, x + 0.3, y + 0.3, 1.15, 0xFFFFF6C8, True))
wing('starlight', 'Sternenflügel', st)

# ---------------- Partikel ----------------
AURAS = [('fireworks', 'Feuerwerk', 'FIREWORK', 3), ('ink', 'Tinte', 'SQUID_INK', 4), ('glowink', 'Leuchttinte', 'GLOW_SQUID_INK', 4),
         ('reverse', 'Rückportal', 'REVERSE_PORTAL', 2), ('tears', 'Weinende Tränen', 'FALLING_OBSIDIAN_TEAR', 3),
         ('dolphin', 'Delfin', 'DOLPHIN', 1), ('trial', 'Prüfungsfeuer', 'TRIAL_SPAWNER_DETECTION', 3), ('mist', 'Nebel', 'WHITE_SMOKE', 3)]
TRAILS = [('fireworks', 'Feuerwerkspur', 'FIREWORK', 1), ('ink', 'Tintenspur', 'SQUID_INK', 2), ('smallflame', 'Kerzenspur', 'SMALL_FLAME', 1),
          ('copper', 'Kupferspur', 'SCRAPE', 1), ('mycel', 'Pilzspur', 'MYCELIUM', 1), ('tears', 'Tränenspur', 'FALLING_OBSIDIAN_TEAR', 2), ('glowink', 'Leuchtspur', 'GLOW_SQUID_INK', 2)]
PCOL = {'FIREWORK': ('spark', ['#ffffff', '#fde68a', '#f9a8d4', '#93c5fd']), 'SQUID_INK': ('square', ['#111827', '#1f2937']),
        'GLOW_SQUID_INK': ('square', ['#2dd4bf', '#5eead4', '#99f6e4']), 'REVERSE_PORTAL': ('square', ['#c084fc', '#a855f7', '#e9d5ff']),
        'FALLING_OBSIDIAN_TEAR': ('square', ['#7c3aed', '#a78bfa']), 'DOLPHIN': ('square', ['#38bdf8', '#7dd3fc']),
        'TRIAL_SPAWNER_DETECTION': ('square', ['#fb923c', '#fdba74', '#f97316']), 'WHITE_SMOKE': ('square', ['#f1f5f9', '#cbd5e1']),
        'SMALL_FLAME': ('square', ['#ffb020', '#ffe066']), 'SCRAPE': ('spark', ['#f97316', '#fdba74', '#2dd4bf']), 'MYCELIUM': ('square', ['#a78bfa', '#d4d4d8'])}
json.dump({'hats': HATS, 'wings': WINGS, 'hn': HN, 'wn': WN, 'auras': AURAS, 'trails': TRAILS, 'pcol': PCOL}, open('/tmp/cosgen/new.json', 'w'))
print({k: len(v) for k, v in HATS.items()}, {k: len(v) for k, v in WINGS.items()})
