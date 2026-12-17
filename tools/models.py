"""Granit-Cosmetics: detailliertere Huete und Fluegel als Quader (Minecraft-Pixel).

Erzeugt
  * den Java-Block fuer CosmeticRegistry (alle drei Mod-Versionen) und
  * launcher/src/cosm-models.js (gleiche Daten fuer die 3D-Vorschau).

Kopf-Raum: x -4..4, y -8 (oben) .. 0, z -4 (vorne) .. 4.  y zeigt nach unten.
Fluegel: rechter Fluegel, x zeigt nach aussen, y nach unten, z nach hinten.
"""
import json, math, re, sys

HATS, WINGS, NAMES = {}, {}, {}


def B(x1, y1, z1, x2, y2, z2, c, glow=False):
    return [round(min(x1, x2), 3), round(min(y1, y2), 3), round(min(z1, z2), 3),
            round(max(x1, x2), 3), round(max(y1, y2), 3), round(max(z1, z2), 3), c & 0xFFFFFFFF, bool(glow)]


def sh(c, f):
    """Farbe heller (f>1) oder dunkler (f<1) machen, Alpha bleibt."""
    a = (c >> 24) & 255
    r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
    k = lambda v: max(0, min(255, int(v * f + (f - 1) * 40 if f > 1 else v * f)))
    return (a << 24) | (k(r) << 16) | (k(g) << 8) | k(b)


def mix(c1, c2, t):
    a = [(c1 >> s) & 255 for s in (24, 16, 8, 0)]
    b = [(c2 >> s) & 255 for s in (24, 16, 8, 0)]
    v = [int(a[i] + (b[i] - a[i]) * t) for i in range(4)]
    return (v[0] << 24) | (v[1] << 16) | (v[2] << 8) | v[3]


def ring(y1, y2, r, t, c, glow=False):
    """Quadratischer Ring um den Kopf (aussen +-r, Dicke t)."""
    return [B(-r, y1, -r, r, y2, -r + t, c, glow), B(-r, y1, r - t, r, y2, r, c, glow),
            B(-r, y1, -r + t, -r + t, y2, r - t, c, glow), B(r - t, y1, -r + t, r, y2, r - t, c, glow)]


def disc(y1, y2, r, c, cx=0, cz=0, glow=False, step=1.0):
    """Runde Scheibe aus Streifen."""
    out = []
    z = -r
    while z < r - 1e-6:
        zm = z + step / 2
        hw = math.sqrt(max(0, r * r - zm * zm))
        hw = round(hw * 2) / 2
        if hw > 0:
            out.append(B(cx - hw, y1, cz + z, cx + hw, y2, cz + z + step, c, glow))
        z += step
    return out


def circle_ring(y1, y2, r, t, c, glow=False, n=20, cx=0, cz=0):
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, z = cx + math.cos(a) * r, cz + math.sin(a) * r
        s = max(t, 2 * math.pi * r / n * 0.62)
        out.append(B(x - s / 2, y1, z - s / 2, x + s / 2, y2, z + s / 2, c, glow))
    return out


def hat(i, name, boxes):
    HATS[i] = boxes
    NAMES['hat:' + i] = name


def wing(i, name, boxes):
    WINGS[i] = boxes
    NAMES['wings:' + i] = name


# ---------------------------------------------------------------- Huete
GOLD, GOLD_D, GOLD_L = 0xFFF5C542, 0xFFC9971C, 0xFFFFE07A
RED, BLUE, GREEN = 0xFFE23B3B, 0xFF3B7BE2, 0xFF2FBF71
BLACK, WHITE = 0xFF1B1B22, 0xFFF5F5F5


def crown():
    b = []
    b += ring(-9.6, -8, 4.6, 0.9, GOLD)                       # Reif
    b += ring(-8.4, -8.0, 4.75, 0.2, GOLD_D)                  # untere Kante
    b += ring(-9.8, -9.5, 4.75, 0.2, GOLD_L)                  # obere Kante
    b.append(B(-3.8, -9.0, -3.8, 3.8, -8.6, 3.8, 0xFF8E1B2E))  # Samt innen
    b.append(B(-3.0, -10.2, -3.0, 3.0, -9.0, 3.0, 0xFFA3213A))
    # Zacken: je Seite drei, die mittlere hoeher
    for side in range(4):
        for k, (pos, h) in enumerate(((-3.6, 2.4), (0, 3.4), (3.6, 2.4))):
            w = 0.9 if k != 1 else 1.1
            y_top = -9.6 - h
            for sx, sz in (((pos - w, pos + w), (-4.6, -3.7)),):
                pass
            x1, x2 = pos - w, pos + w
            if side == 0: bx = (x1, -4.6, x2, -3.7)
            elif side == 1: bx = (x1, 3.7, x2, 4.6)
            elif side == 2: bx = (-4.6, x1, -3.7, x2)
            else: bx = (3.7, x1, 4.6, x2)
            b.append(B(bx[0], y_top + 0.8, bx[1], bx[2], -9.6, bx[3], GOLD))
            # Spitze schmaler + Kugel
            cx, cz = (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2
            b.append(B(cx - 0.45, y_top, cz - 0.45, cx + 0.45, y_top + 0.8, cz + 0.45, GOLD_L))
            b.append(B(cx - 0.55, y_top - 0.9, cz - 0.55, cx + 0.55, y_top, cz + 0.55, 0xFFFFF4C2, True))
    # Edelsteine
    gems = [((-0.8, -9.3, -4.85, 0.8, -8.3, -4.55), RED), ((-0.8, -9.3, 4.55, 0.8, -8.3, 4.85), RED),
            ((-4.85, -9.3, -0.8, -4.55, -8.3, 0.8), BLUE), ((4.55, -9.3, -0.8, 4.85, -8.3, 0.8), BLUE),
            ((-3.2, -9.1, -4.8, -2.4, -8.5, -4.55), GREEN), ((2.4, -9.1, -4.8, 3.2, -8.5, -4.55), GREEN)]
    for g, c in gems:
        b.append(B(*g, c, True))
    # Kreuz oben
    b.append(B(-0.35, -13.2, -0.35, 0.35, -10.2, 0.35, GOLD))
    b.append(B(-1.1, -12.5, -0.35, 1.1, -11.8, 0.35, GOLD))
    b.append(B(-0.4, -12.6, -0.45, 0.4, -11.7, -0.35, RED, True))
    return b


def tophat():
    b = []
    b += disc(-8.9, -8.0, 6.6, BLACK)
    b += circle_ring(-9.2, -8.7, 6.3, 0.7, 0xFF2A2A33, n=28)        # aufgebogener Rand
    for i, y in enumerate([(-10.6, -8.9), (-16.6, -10.6)]):
        b += disc(y[0], y[1], 4.1 if i else 4.2, 0xFF22222B if i else BLACK)
    b += disc(-17.0, -16.6, 4.2, 0xFF2E2E39)                       # Deckel
    b += circle_ring(-10.8, -9.3, 4.25, 0.5, 0xFFB3243A, n=24)     # Band
    b.append(B(-1.2, -10.9, -4.6, 1.2, -9.2, -4.3, GOLD))          # Schnalle
    b.append(B(-0.6, -10.4, -4.7, 0.6, -9.7, -4.6, BLACK))
    b.append(B(2.6, -14.5, -3.3, 3.3, -11.0, -2.6, 0xFF3A3A48))   # Glanzstreifen
    return b


def halo():
    b = circle_ring(-12.0, -11.3, 5.0, 0.9, 0xFFFFF27A, True, n=26)
    b += circle_ring(-11.85, -11.45, 4.2, 0.5, 0xFFFFFBD0, True, n=22)
    # kleine Funken
    for a in (0.4, 2.2, 4.1):
        x, z = math.cos(a) * 6.2, math.sin(a) * 6.2
        b.append(B(x - 0.3, -12.8, z - 0.3, x + 0.3, -12.2, z + 0.3, 0xFFFFFFFF, True))
    return b


def horns():
    b = []
    cols = [0xFF8E1010, 0xFFB01818, 0xFFC92020, 0xFFDD3030, 0xFFEE5050, 0xFFFF7A6A]
    for side in (-1, 1):
        x, y, s = 2.6, -8.0, 1.6
        for i, c in enumerate(cols):
            nx = x + 0.45 + i * 0.12
            ny = y - 1.15
            b.append(B(side * x, ny, -1.0 + i * 0.25, side * (x + s), y + 0.2, -1.0 + i * 0.25 + s * 0.9, c))
            x, y, s = nx, ny, max(0.45, s * 0.8)
        b.append(B(side * x, y - 0.6, 0.3, side * (x + 0.4), y, 0.7, 0xFFFFC0A0, True))
    return b


def partyhat():
    b = []
    cols = [0xFF8B5CF6, 0xFF22D3EE, 0xFFF472B6, 0xFFFACC15]
    n = 8
    for i in range(n):
        r = 3.3 - i * 0.38
        y2 = -8.0 - i * 0.85
        b.append(B(-r, y2 - 0.85, -r, r, y2, r, cols[i % 4]))
    b.append(B(-1.1, -16.2, -1.1, 1.1, -14.7, 1.1, 0xFFFFE066, True))  # Bommel
    b.append(B(-0.6, -16.6, -0.6, 0.6, -16.2, 0.6, 0xFFFFF4B0, True))
    # Konfetti-Punkte
    for (x, y, z, c) in ((-2.6, -9.5, -2.7, 0xFFFFFFFF), (1.5, -11.1, -2.1, 0xFFFFE066), (-1.0, -12.6, -1.7, 0xFFFFFFFF)):
        b.append(B(x, y, z - 0.1, x + 0.6, y + 0.6, z, c, True))
    return b


def catears():
    b = []
    for side in (-1, 1):
        base = [(1.2, 4.2, -9.2, -8.0), (1.6, 3.9, -10.2, -9.2), (2.0, 3.6, -11.0, -10.2), (2.4, 3.3, -11.6, -11.0)]
        for (a, c, y1, y2) in base:
            b.append(B(side * a, y1, -0.6, side * c, y2, 0.6, 0xFF2B2B2B))
        b.append(B(side * 1.8, -10.0, -0.7, side * 3.6, -8.4, -0.6, 0xFFF7A8C8))
        b.append(B(side * 2.3, -10.8, -0.7, side * 3.2, -10.0, -0.6, 0xFFF7A8C8))
        b.append(B(side * 2.6, -12.1, -0.2, side * 2.9, -11.6, 0.2, 0xFF555555))   # Haarbueschel
    b.append(B(-4.1, -8.6, -0.5, 4.1, -8.0, 0.5, 0xFF2B2B2B))                     # Haarreif
    return b


def santa():
    S, S2, FUR = 0xFFD62828, 0xFFB71F1F, 0xFFF2F2F2
    b = ring(-9.6, -7.8, 4.7, 1.3, FUR)
    b += ring(-9.4, -8.0, 4.8, 0.3, 0xFFE4E4E4)
    b.append(B(-3.6, -10.4, -3.6, 3.6, -9.6, 3.6, S))
    segs = [(-3.8, -11.5, 3.6, 0, 0), (-3.3, -12.5, 3.0, 0.6, 0.3), (-2.8, -13.4, 2.4, 1.6, 0.8), (-2.2, -14.0, 1.8, 2.8, 1.4),
            (-1.6, -14.2, 1.4, 3.9, 2.0), (-1.2, -13.9, 1.1, 4.8, 2.6), (-0.9, -13.2, 0.9, 5.4, 3.1)]
    prev = -10.4
    for i, (x, y, r, ox, oz) in enumerate(segs):
        c = S if i % 2 == 0 else S2
        b.append(B(ox - r, y, oz - r, ox + r, y + 1.1, oz + r, c))
    b += [B(4.6, -13.4, 2.4, 6.6, -11.4, 4.4, FUR), B(4.9, -13.7, 2.7, 6.3, -11.1, 4.1, 0xFFFFFFFF)]
    return b


def wizard():
    W, W2, W3 = 0xFF2E2A7A, 0xFF3D3799, 0xFF4B45B5
    b = disc(-8.9, -8.0, 7.0, W)
    b += circle_ring(-9.3, -8.8, 6.6, 0.6, W2, n=30)
    tiers = [(4.2, -10.0, 0, 0), (3.6, -11.2, 0.0, 0.2), (3.0, -12.4, 0.1, 0.5), (2.4, -13.6, 0.2, 0.9),
             (1.9, -14.7, 0.4, 1.4), (1.4, -15.7, 0.6, 2.0), (1.0, -16.6, 0.8, 2.7), (0.7, -17.4, 1.0, 3.4), (0.45, -18.0, 1.2, 4.1)]
    yb = -8.9
    for i, (r, yt, ox, oz) in enumerate(tiers):
        b.append(B(ox - r, yt, oz - r, ox + r, yb, oz + r, W2 if i % 2 else W3))
        yb = yt
    b += circle_ring(-10.4, -9.2, 4.3, 0.5, GOLD, n=24)
    b.append(B(-1.0, -10.6, -4.65, 1.0, -9.0, -4.4, GOLD_L))
    b.append(B(-0.5, -10.1, -4.7, 0.5, -9.5, -4.65, W))
    stars = [(-1.8, -12.6, -3.3), (1.2, -14.4, -1.5), (-0.6, -16.2, 0.5), (2.6, -11.6, 2.4), (-3.3, -11.0, 1.8)]
    for (x, y, z) in stars:
        b.append(B(x - 0.5, y - 0.15, z - 0.15, x + 0.5, y + 0.15, z + 0.15, 0xFFFFF27A, True))
        b.append(B(x - 0.15, y - 0.5, z - 0.15, x + 0.15, y + 0.5, z + 0.15, 0xFFFFF27A, True))
    return b


def viking():
    IRON, IRON_D, IRON_L, HORN, HORN_D = 0xFF9AA0A8, 0xFF6E747C, 0xFFC2C7CE, 0xFFEDE3C8, 0xFFBFAE88
    b = ring(-9.2, -7.4, 4.75, 0.8, IRON_D)
    b.append(B(-4.3, -10.6, -4.3, 4.3, -9.2, 4.3, IRON))
    b.append(B(-3.5, -11.4, -3.5, 3.5, -10.6, 3.5, IRON))
    b.append(B(-2.4, -11.9, -2.4, 2.4, -11.4, 2.4, IRON_L))
    b.append(B(-0.5, -12.0, -4.5, 0.5, -9.2, 4.5, IRON_L))          # Kamm
    b.append(B(-0.7, -8.0, -5.0, 0.7, -4.4, -4.7, IRON_D))          # Nasenschutz
    for x in (-3.6, -1.8, 1.8, 3.6):                                 # Nieten
        b.append(B(x - 0.3, -8.7, -4.95, x + 0.3, -8.1, -4.75, IRON_L))
    for side in (-1, 1):
        pts = [(4.4, -9.8, 1.6, HORN_D), (5.6, -10.6, 1.4, HORN_D), (6.6, -11.6, 1.2, HORN), (7.3, -12.8, 1.0, HORN),
               (7.6, -14.0, 0.8, HORN), (7.6, -15.0, 0.6, 0xFFFFF8E6)]
        for (x, y, s, c) in pts:
            b.append(B(side * x, y, -s / 2, side * (x + s), y + s, s / 2, c))
        b.append(B(side * 4.2, -10.2, -1.0, side * 4.9, -8.6, 1.0, IRON_D))
    return b


def headphones():
    HP, HP2, ACC, PAD = 0xFF202028, 0xFF34343F, 0xFF22D3EE, 0xFF4A4A58
    b = [B(-4.4, -9.0, -1.0, 4.4, -8.3, 1.0, HP), B(-3.0, -9.3, -0.8, 3.0, -9.0, 0.8, PAD)]
    for side in (-1, 1):
        b.append(B(side * 4.4, -8.9, -1.0, side * 5.1, -6.0, 1.0, HP))
        b.append(B(side * 4.7, -6.2, -0.4, side * 5.0, -5.4, 0.4, 0xFF8A8A99))
        b.append(B(side * 4.2, -5.8, -2.3, side * 5.9, -1.2, 2.3, HP2))
        b.append(B(side * 5.9, -5.4, -1.9, side * 6.4, -1.6, 1.9, HP))
        b.append(B(side * 4.05, -5.6, -2.0, side * 4.25, -1.4, 2.0, PAD))
        b.append(B(side * 6.4, -4.4, -1.0, side * 6.55, -2.6, 1.0, ACC, True))
    b.append(B(-6.0, -2.0, -2.6, -5.5, -1.4, -1.6, HP))                # Mikro
    b.append(B(-5.6, -1.6, -5.2, -5.3, -1.3, -2.4, HP))
    b.append(B(-5.8, -1.8, -5.9, -5.1, -1.1, -5.2, 0xFF555566))
    return b


def bunnyears():
    BUN, IN, SH = 0xFFF4F4F4, 0xFFF7A8C8, 0xFFE2E2E2
    b = [B(-4.1, -8.6, -0.6, 4.1, -8.0, 0.6, 0xFFF7A8C8)]
    # linkes Ohr gerade, rechtes geknickt
    for i, y in enumerate((-9.6, -11.0, -12.4, -13.8)):
        b.append(B(-3.6, y, -0.6, -1.6, y + 1.4 + 0.01, 0.6, BUN if i % 2 == 0 else SH))
    b.append(B(-3.1, -13.4, -0.7, -2.1, -9.2, -0.6, IN))
    b.append(B(-3.3, -14.4, -0.5, -1.9, -13.8, 0.5, BUN))
    b.append(B(1.6, -11.0, -0.6, 3.6, -8.6, 0.6, BUN))
    b.append(B(2.1, -10.6, -0.7, 3.1, -9.0, -0.6, IN))
    b.append(B(2.0, -12.2, -0.6, 5.4, -11.0, 0.6, SH))                 # Knick
    b.append(B(3.6, -12.0, -0.7, 5.0, -11.2, -0.6, IN))
    b.append(B(5.0, -12.0, -0.6, 6.4, -10.6, 0.6, BUN))
    return b


def flowercrown():
    LEAF, LEAF2, VINE = 0xFF3F9A3A, 0xFF5BBF50, 0xFF2F7A2B
    b = ring(-8.9, -8.0, 4.6, 0.7, VINE)
    petals = [0xFFFF6FA8, 0xFFFFE066, 0xFF8EC5FF, 0xFFC084FC, 0xFFFFFFFF, 0xFFFF9F43]
    spots = []
    for i, t in enumerate([-3.2, -0.2, 2.8]):
        spots += [((t, -4.75), 'z'), ((t, 4.75), 'z'), ((-4.75, t), 'x'), ((4.75, t), 'x')]
    for k, ((a, c), ax) in enumerate(spots):
        col = petals[k % len(petals)]
        cx, cz = (a, c) if ax == 'z' else (a, c)
        d = 0.35
        if ax == 'z':
            b.append(B(cx - 0.9, -9.4, cz - d, cx + 0.9, -8.6, cz + d, col))
            b.append(B(cx - 0.4, -9.9, cz - d, cx + 0.4, -8.1, cz + d, col))
            b.append(B(cx - 0.3, -9.3, cz - d - 0.1 * (1 if cz < 0 else -1), cx + 0.3, -8.7, cz + d, 0xFFFFD23F, True))
            b.append(B(cx + 0.9, -8.9, cz - 0.2, cx + 1.7, -8.4, cz + 0.2, LEAF2))
        else:
            b.append(B(cx - d, -9.4, cz - 0.9, cx + d, -8.6, cz + 0.9, col))
            b.append(B(cx - d, -9.9, cz - 0.4, cx + d, -8.1, cz + 0.4, col))
            b.append(B(cx - d - 0.05, -9.3, cz - 0.3, cx + d + 0.05, -8.7, cz + 0.3, 0xFFFFD23F, True))
            b.append(B(cx - 0.2, -8.9, cz + 0.9, cx + 0.2, -8.4, cz + 1.7, LEAF2))
    return b


def cap():
    C, C2, C3 = 0xFF1F4FA8, 0xFF173D82, 0xFF2A62C4
    b = [B(-4.45, -9.0, -4.45, 4.45, -7.5, 4.45, C),
         B(-4.0, -9.7, -4.0, 4.0, -9.0, 4.0, C3),
         B(-3.0, -10.1, -3.0, 3.0, -9.7, 3.0, C3),
         B(-0.6, -10.4, -0.6, 0.6, -10.1, 0.6, WHITE)]
    for x in (-2.0, 2.0):
        b.append(B(x - 0.08, -10.0, -4.05, x + 0.08, -7.6, 4.05, C2))
    # Schirm leicht gewoelbt
    b.append(B(-3.6, -7.9, -8.2, 3.6, -7.5, -4.45, C2))
    b.append(B(-4.2, -7.75, -7.4, 4.2, -7.35, -4.45, C2))
    b.append(B(-3.0, -7.6, -8.6, 3.0, -7.3, -8.2, C2))
    # Logo
    b.append(B(-1.0, -8.8, -4.6, 1.0, -8.0, -4.45, 0xFFFFFFFF))
    b.append(B(-0.5, -9.2, -4.65, 0.5, -8.4, -4.6, 0xFFE8833A, True))
    # hinten Verschluss
    b.append(B(-1.2, -8.4, 4.45, 1.2, -7.6, 4.6, 0xFF0E2550))
    return b


def chefhat():
    W, W2, W3 = 0xFFFFFFFF, 0xFFF0F0F0, 0xFFE2E2E2
    b = ring(-10.2, -7.8, 4.6, 0.5, W2)
    b.append(B(-4.2, -10.2, -4.2, 4.2, -9.6, 4.2, W))
    for (x, z) in ((-2.6, -2.6), (2.6, -2.6), (-2.6, 2.6), (2.6, 2.6), (0, 0)):
        b.append(B(x - 2.8, -13.6, z - 2.8, x + 2.8, -10.2, z + 2.8, W if (x + z) % 2 == 0 else W2))
    for (x, z) in ((0, -3.2), (0, 3.2), (-3.2, 0), (3.2, 0)):
        b.append(B(x - 2.4, -14.4, z - 2.4, x + 2.4, -13.4, z + 2.4, W3))
    b.append(B(-2.6, -15.0, -2.6, 2.6, -14.2, 2.6, W))
    return b


def antenna():
    ROD, ROD2 = 0xFF333340, 0xFF555566
    b = [B(-4.2, -8.7, -0.8, 4.2, -8.0, 0.8, ROD)]
    for side in (-1, 1):
        x = 2.0
        for i in range(6):
            y1 = -8.7 - i * 0.9
            xo = x + (0.35 if i % 2 else -0.35)
            b.append(B(side * (xo - 0.35), y1 - 0.9, -0.35, side * (xo + 0.35), y1, 0.35, ROD if i % 2 else ROD2))
        b.append(B(side * 1.15, -15.8, -0.95, side * 2.85, -14.1, 0.95, 0xFF4ADE80, True))
        b.append(B(side * 1.5, -16.1, -0.6, side * 2.5, -15.8, 0.6, 0xFFB7FFC9, True))
    return b


hat('crown', 'Krone', crown())
hat('tophat', 'Zylinder', tophat())
hat('halo', 'Heiligenschein', halo())
hat('horns', 'Teufelshörner', horns())
hat('partyhat', 'Partyhut', partyhat())
hat('catears', 'Katzenohren', catears())
hat('santa', 'Weihnachtsmütze', santa())
hat('wizard', 'Zauberhut', wizard())
hat('viking', 'Wikingerhelm', viking())
hat('headphones', 'Kopfhörer', headphones())
hat('bunnyears', 'Hasenohren', bunnyears())
hat('flowercrown', 'Blumenkranz', flowercrown())
hat('cap', 'Basecap', cap())
hat('chefhat', 'Kochmütze', chefhat())
hat('antenna', 'Antennen', antenna())


# ---------------------------------------------------------------- Fluegel
def runs(grid, depth, px=1.0, ox=0.0, oy=-5.0):
    """grid: dict (x,y)->(farbe, glow, z1, z2). Zeilen zu Quadern zusammenfassen."""
    out = []
    ys = sorted({y for (_, y) in grid})
    for y in ys:
        xs = sorted(x for (x, yy) in grid if yy == y)
        start = prev = None
        cur = None
        for x in xs + [None]:
            v = grid.get((x, y)) if x is not None else None
            if v is not None and cur == v and prev is not None and x == prev + 1:
                prev = x
                continue
            if cur is not None:
                c, g, z1, z2 = cur
                out.append(B(ox + start * px, oy + y * px, z1, ox + (prev + 1) * px, oy + (y + 1) * px, z2, c, g))
            if v is None:
                break
            start = prev = x
            cur = v
    return out


def feather_wing(span, top_rise, lengths, cols, bone, glow=False, alpha=0xFF, tip_glow=None, jag=1, px=0.85):
    """Gefiederter Fluegel. lengths(t) -> Federlaenge, cols: (Deckfedern, Armfedern, Schwungfedern)."""
    grid = {}
    W = int(span / px)
    for xi in range(W):
        t = xi / (W - 1)
        top = int(round(-top_rise * math.sin(t * math.pi * 0.62) / px))
        L = int(round(lengths(t) / px)) + (jag if xi % 2 == 0 else 0)
        for yi in range(top, top + L):
            d = (yi - top) / max(1, L - 1)
            if yi - top <= 1:
                c, z1, z2, g = bone, 0.0, 1.1, glow
            elif d < 0.33:
                c, z1, z2, g = cols[0], 0.1, 0.95, glow
            elif d < 0.66:
                c, z1, z2, g = cols[1], 0.15, 0.9, glow
            else:
                c, z1, z2, g = cols[2], 0.2, 0.85, glow
            if xi % 2 == 1 and yi - top > 1:
                c = sh(c, 0.9)
            if tip_glow is not None and yi >= top + L - 2:
                c, g = tip_glow, True
            c = (c & 0xFFFFFF) | (alpha << 24) if alpha != 0xFF else c
            grid[(xi, yi)] = (c, g, z1, z2)
    return runs(grid, 1, px=px, oy=0.0)


def membrane_wing(span, fingers, bone, mem, mem2, px=0.75, claw=None):
    """Fledermaus/Drache: Knochen-Finger mit Haut dazwischen, gewellter Unterrand."""
    grid = {}
    W = int(span / px)
    tops = {}
    for xi in range(W + 1):
        t = xi / W
        tops[xi] = int(round((-3.2 * math.sin(t * math.pi * 0.9)) / px))
    # Fingerspitzen (x, y) in Pixel
    tips = [(0, int(3 / px))] + [(int(fx * W), int(fy / px)) for (fx, fy) in fingers] + [(W, tops[W] + 1)]
    for xi in range(W + 1):
        # unterer Rand: zwischen zwei Spitzen bogenfoermig nach oben
        for k in range(len(tips) - 1):
            (ax, ay), (bx, by) = tips[k], tips[k + 1]
            if ax <= xi <= bx:
                u = (xi - ax) / max(1, bx - ax)
                bottom = ay + (by - ay) * u - math.sin(u * math.pi) * (2.2 / px)
                break
        for yi in range(tops[xi], int(round(bottom)) + 1):
            depth = min(1, max(0, (yi * px + 3) / 12))
            c = mix(mem, mem2, round(depth * 3) / 3)
            grid[(xi, yi)] = (c, False, 0.25, 0.75)
    # Knochen: Oberkante + Finger
    for xi in range(W + 1):
        grid[(xi, tops[xi])] = (bone, False, 0.0, 1.0)
    for (fx, fy) in tips[1:-1]:
        steps = max(abs(fy - tops[fx]), 1)
        for s in range(steps + 1):
            u = s / steps
            x = int(round(fx * 0.85 + fx * 0.15 * u))
            y = int(round(tops[fx] + (fy - tops[fx]) * u))
            grid[(x, y)] = (bone, False, 0.0, 1.0)
    if claw:
        out = runs(grid, 1, px=px, oy=0.0)
        tx = W * px
        out.append(B(tx - 0.4, tops[W] * px - 1.6, 0.1, tx + 0.5, tops[W] * px, 0.9, claw))
        return out
    return runs(grid, 1, px=px, oy=0.0)


def lobe_wing(lobes, veins, spots, alpha=0xD0, px=0.6, glow=False):
    """Schmetterling/Fee: Ellipsen-Lappen mit Adern und Punkten."""
    grid = {}
    for (cx, cy, rx, ry, c1, c2) in lobes:
        for xi in range(int((cx - rx) / px) - 1, int((cx + rx) / px) + 2):
            for yi in range(int((cy - ry) / px) - 1, int((cy + ry) / px) + 2):
                x, y = (xi + 0.5) * px, (yi + 0.5) * px
                d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
                if d <= 1 and x >= 0:
                    c = mix(c1, c2, min(1, d))
                    if d > 0.82:
                        c = sh(c, 0.55)
                    grid[(xi, yi)] = (((c & 0xFFFFFF) | (alpha << 24)), glow, 0.3, 0.7)
    for (x1, y1, x2, y2, c) in veins:
        n = int(max(abs(x2 - x1), abs(y2 - y1)) / px) + 1
        for s in range(n + 1):
            u = s / n
            k = (int((x1 + (x2 - x1) * u) / px), int((y1 + (y2 - y1) * u) / px))
            if k in grid:
                grid[k] = (c, glow, 0.25, 0.75)
    for (x, y, r, c, g) in spots:
        for k in list(grid):
            if ((k[0] + 0.5) * px - x) ** 2 + ((k[1] + 0.5) * px - y) ** 2 <= r * r:
                grid[k] = (c, g, 0.25, 0.75)
    return runs(grid, 1, px=px, oy=0.0)


wing('angel', 'Engelsflügel', feather_wing(12.5, 4.5, lambda t: 9 + 5 * math.sin(t * math.pi * 0.9) - 6 * t * t,
                                          (0xFFFFFFFF, 0xFFEEF2F8, 0xFFD5DEEB), 0xFFE9EEF5))
wing('demon', 'Dämonenflügel', feather_wing(12.5, 4.5, lambda t: 9 + 5 * math.sin(t * math.pi * 0.9) - 6 * t * t,
                                           (0xFF3A0E0E, 0xFF5A1010, 0xFF8A1A1A), 0xFF1E0606, tip_glow=0xFFFF3A2A))
wing('phoenix', 'Phönixflügel', feather_wing(13, 5, lambda t: 10 + 5 * math.sin(t * math.pi * 0.9) - 6 * t * t,
                                             (0xFFFFD23F, 0xFFFF8A1C, 0xFFE63912), 0xFFFFE680, glow=True, tip_glow=0xFFFFF4A0, jag=2))
wing('ice', 'Eisflügel', feather_wing(12, 4.5, lambda t: 8 + 5 * math.sin(t * math.pi * 0.9) - 5 * t * t,
                                     (0xFFE0F7FF, 0xFFA5E4FF, 0xFF6CC2EE), 0xFFFFFFFF, glow=True, jag=2))
wing('dragon', 'Drachenflügel', membrane_wing(13, [(0.3, 8), (0.58, 9.5), (0.82, 7)], 0xFF2A0E3A, 0xFF7E3AA6, 0xFF4E1D6E, claw=0xFFEDE3C8))
wing('bat', 'Fledermausflügel', membrane_wing(12.5, [(0.28, 6.5), (0.55, 7.5), (0.8, 5.5)], 0xFF1A1A20, 0xFF4A4250, 0xFF2E2834, claw=0xFFBFBFBF))
wing('butterfly', 'Schmetterlingsflügel', lobe_wing(
    [(4.6, -3.2, 4.8, 4.0, 0xFFFFB067, 0xFFFF6A1F), (3.2, 3.2, 3.4, 3.2, 0xFFFF9A40, 0xFFE0520F)],
    [(0.3, -0.2, 8.6, -5.6, 0xFF1B1B22), (0.3, 0.2, 5.4, 5.0, 0xFF1B1B22), (0.3, -0.5, 7.5, -1.2, 0xFF1B1B22)],
    [(7.4, -4.6, 0.8, 0xFFFFFFFF, False), (5.6, -1.6, 0.7, 0xFF1B1B22, False), (3.4, 4.4, 0.8, 0xFFFFF27A, True), (8.0, -2.6, 0.5, 0xFFFFFFFF, False)]))
wing('fairy', 'Feenflügel', lobe_wing(
    [(4.2, -3.6, 4.4, 3.0, 0xFFB8FFF2, 0xFF5EEAD4), (3.0, 2.8, 3.0, 2.8, 0xFFE9C8FF, 0xFFA78BFA)],
    [(0.3, -0.2, 8.0, -5.4, 0xE0FFFFFF), (0.3, 0.3, 5.2, 4.6, 0xE0FFFFFF)],
    [(6.8, -4.0, 0.5, 0xFFFFFFFF, True), (2.6, 3.4, 0.45, 0xFFFFFFFF, True), (4.6, -2.0, 0.35, 0xFFFFFFFF, True)],
    alpha=0xFF, glow=True))


def mech():
    M, M2, M3, ACC = 0xFF4B5058, 0xFF7A808A, 0xFF5E646E, 0xFF22D3EE
    b = [B(0, -1.8, 0, 10.5, 0.4, 1.3, M), B(9.4, -3.4, 0, 11.4, 9.0, 1.3, M), B(10.6, -4.2, 0.2, 11.2, -3.4, 1.1, 0xFFFF5A3A, True)]
    for i in range(5):
        y = 0.6 + i * 1.8
        x1 = 1 + i * 0.6
        b.append(B(x1, y, 0.3, 9.4, y + 1.4, 1.0, M2 if i % 2 == 0 else M3))
        b.append(B(x1, y + 1.4, 0.35, 9.4, y + 1.7, 0.95, ACC, True))
        b.append(B(x1 + 0.3, y + 0.4, 0.25, x1 + 0.9, y + 1.0, 0.3, 0xFF2A2E34))
    b.append(B(-0.2, -2.6, 0.1, 1.6, -0.8, 1.2, M3))                  # Gelenk
    b.append(B(0.3, -2.1, 0.05, 1.1, -1.3, 0.1, ACC, True))
    b.append(B(9.6, 9.0, 0.2, 11.2, 10.2, 1.1, M3))                   # Duese
    b.append(B(9.9, 10.2, 0.35, 10.9, 10.8, 0.95, 0xFFFFB020, True))
    return b


wing('mech', 'Mech-Flügel', mech())


# ---------------------------------------------------------------- Ausgabe
def fmt(v):
    s = ('%.3f' % v).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def encode(boxes):
    return ';'.join(','.join(fmt(v) for v in b[:6]) + ',' + '%08X' % b[6] + (',1' if b[7] else '') for b in boxes)


def java_block():
    out = ['        // ---------------- Huete & Kopfschmuck (erzeugt von port/models.py) ----------------']
    for i, boxes in HATS.items():
        out.append('        hat("%s", "%s", parse("%s"));' % (i, NAMES['hat:' + i], encode(boxes)))
    out.append('')
    out.append('        // ---------------- Fluegel (rechter Fluegel, x zeigt nach aussen; erzeugt von port/models.py) ----------------')
    for i, boxes in WINGS.items():
        out.append('        wing("%s", "%s", parse("%s"));' % (i, NAMES['wings:' + i], encode(boxes)))
    return '\n'.join(out) + '\n'


PARSE = '''    /** Quader aus "x1,y1,z1,x2,y2,z2,AARRGGBB[,1];..." (1 = leuchtet). */
    private static List<Box> parse(String s) {
        java.util.ArrayList<Box> out = new java.util.ArrayList<>();
        for (String part : s.split(";")) {
            String[] v = part.split(",");
            out.add(new Box(Float.parseFloat(v[0]), Float.parseFloat(v[1]), Float.parseFloat(v[2]),
                    Float.parseFloat(v[3]), Float.parseFloat(v[4]), Float.parseFloat(v[5]),
                    (int) Long.parseLong(v[6], 16), v.length > 7 && v[7].equals("1")));
        }
        return List.copyOf(out);
    }
'''


def patch_java(path):
    s = open(path).read()
    a = s.index('        // ---------------- Huete')
    b = s.index('        // ---------------- Haustiere')
    s = s[:a] + java_block() + '\n' + s[b:]
    if 'private static List<Box> feathers' in s:
        i = s.index('    private static List<Box> feathers')
        j = s.index('    }\n', i) + 6
        s = s[:i] + PARSE + s[j:]
    elif 'private static List<Box> parse' not in s:
        raise SystemExit('kein feathers/parse in ' + path)
    open(path, 'w').write(s)


if __name__ == '__main__':
    for p in sys.argv[1:]:
        if p.endswith('.js'):
            open(p, 'w').write('// Automatisch erzeugt (port/models.py) – Huete und Fluegel als Quader (Minecraft-Pixel).\nwindow.GRANIT_MODELS = '
                               + json.dumps({'hats': HATS, 'wings': WINGS}, separators=(',', ':')) + ';\n')
        else:
            patch_java(p)
    print({k: len(v) for k, v in HATS.items()}, {k: len(v) for k, v in WINGS.items()})
