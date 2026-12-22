import math, random
from PIL import Image
OUT = '/tmp/nc/backend/capes/'
def cape(fn, frames=1):
    """fn(u, v, t) -> (r,g,b) mit u 0..1 (Breite), v 0..1 (Hoehe), t Frame 0..1"""
    img = Image.new('RGBA', (64, 32 * frames), (0, 0, 0, 0))
    px = img.load()
    for f in range(frames):
        t = f / frames
        oy = f * 32
        for (fx, fy, w, h, mirror) in ((1, 1, 10, 16, False), (12, 1, 10, 16, True)):
            for y in range(h):
                for x in range(w):
                    u = (w - 1 - x if mirror else x) / (w - 1); v = y / (h - 1)
                    c = fn(u, v, t)
                    px[fx + x, oy + fy + y] = tuple(int(max(0, min(255, k))) for k in c) + (255,)
        edge = lambda v: fn(0.0, v, t)
        for y in range(16):
            for x in (0, 11):
                c = edge(y / 15); px[x, oy + 1 + y] = tuple(int(k * 0.8) for k in c) + (255,)
        for x in range(10):
            c = fn(x / 9, 0, t); px[1 + x, oy] = tuple(int(k * 0.85) for k in c) + (255,)
            c = fn(x / 9, 1, t); px[11 + x, oy] = tuple(int(k * 0.7) for k in c) + (255,)
    return img
def lerp(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def hexc(h): return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
random.seed(42)
N = [[random.random() for _ in range(40)] for _ in range(40)]
def noise(u, v, s=8):
    x, y = u * s, v * s * 1.6; return N[int(y) % 40][int(x) % 40]
G = [".XXXX.", "X....X", "X.....", "X..XXX", "X....X", ".XXXX."]
def granitblock(u, v, t):
    n = noise(u, v, 10)
    base = lerp(hexc('4D515A'), hexc('7A7F8B'), n)
    gx, gy = int(u * 9.99) - 2, int(v * 15.99) - 4
    if 0 <= gy < 6 and 0 <= gx < 6 and G[gy][gx] == 'X': return hexc('F08A3C') if gy else hexc('FFB472')
    return base
def plasma(u, v, t):
    a = math.sin(u * 6 + t * 6.28) + math.sin(v * 9 - t * 6.28 * 2) + math.sin((u + v) * 5 + t * 6.28)
    k = (a + 3) / 6
    return lerp(hexc('5B1E9E'), hexc('FF4FD8'), k) if k < 0.7 else lerp(hexc('FF4FD8'), hexc('FFE0FA'), (k - 0.7) / 0.3)
def herbst(u, v, t):
    n = noise(u, v, 6)
    c = [hexc('B5451B'), hexc('E07B1F'), hexc('F2B33D'), hexc('8C2F14')][int(n * 3.99)]
    return lerp(c, hexc('5A2A10'), max(0, v - 0.7) * 1.5)
def diamant(u, v, t):
    n = noise(u, v, 9)
    base = lerp(hexc('6F6F6F'), hexc('8E8E8E'), n)
    if n > 0.8: base = hexc('4FE6E0') if n > 0.9 else hexc('2BB5B0')
    s = (int(u * 10) * 7 + int(v * 16) * 3 + int(t * 8) * 5) % 37 == 0
    return hexc('FFFFFF') if s else base
def tiger(u, v, t):
    s = math.sin((v * 7 + math.sin(u * 4) * 0.5) * 3.14)
    return hexc('1B1B1B') if s > 0.55 else lerp(hexc('F28A1E'), hexc('FFC266'), u * 0.5)
def tiefsee(u, v, t):
    c = lerp(hexc('0B3A6E'), hexc('02101F'), v)
    for i in range(6):
        bx = (i * 0.17 + 0.08) % 1; by = (1 - ((t + i * 0.19) % 1))
        if abs(u - bx) < 0.08 and abs(v - by) < 0.05: return hexc('9FE3FF')
    return c
def feuerwerk(u, v, t):
    c = lerp(hexc('0A0A24'), hexc('1E1446'), v)
    for (cx, cy, ph, col) in ((0.3, 0.3, 0.0, 'FF5A5A'), (0.7, 0.5, 0.33, '5AE0FF'), (0.45, 0.75, 0.66, 'FFE45A')):
        r = ((t + ph) % 1) * 0.45
        d = math.hypot((u - cx), (v - cy) * 1.6)
        if abs(d - r) < 0.06 and r > 0.05: return hexc(col)
    return c
def zuckerstange(u, v, t):
    return hexc('E11D2E') if int((u * 10 + v * 16) / 2.5) % 2 == 0 else hexc('FFFFFF')
def lebkuchen(u, v, t):
    x, y = u * 10, v * 16
    if abs(y - 2) < 0.6 or abs(y - 14) < 0.6: return hexc('FFFFFF')
    if int(x) % 3 == 1 and int(y) % 4 == 2: return hexc('E11D2E') if int(y) % 8 == 2 else hexc('2FBF71')
    return lerp(hexc('9A5A2B'), hexc('7A4320'), noise(u, v, 8) * 0.5)
def glitch(u, v, t):
    band = int(v * 16)
    off = 0.15 if (band * 7 + int(t * 8) * 3) % 5 == 0 else 0
    k = (u + off) % 1
    c = lerp(hexc('12121A'), hexc('2A2A3A'), noise(k, v, 12))
    if (band + int(t * 8)) % 6 == 0: c = (c[0] + 120, c[1], c[2] + 40) if k < 0.5 else (c[0], c[1] + 120, c[2] + 120)
    return c
def honig(u, v, t):
    x, y = u * 10, v * 16
    row = int(y / 2); xx = x + (1 if row % 2 else 0)
    edge = (y % 2) < 0.35 or (xx % 2) < 0.35
    return hexc('B5760F') if edge else lerp(hexc('F6B21E'), hexc('FFD45A'), noise(u, v, 6))
CAPES = [('granitblock', 'Granit-Block', granitblock, 1, 0), ('plasma', 'Plasma', plasma, 8, 2000), ('herbst', 'Herbstlaub', herbst, 1, 500),
         ('diamant', 'Diamanterz', diamant, 8, 1600), ('tiger', 'Tiger', tiger, 1, 700), ('tiefsee', 'Tiefsee', tiefsee, 8, 1400),
         ('feuerwerk', 'Feuerwerk', feuerwerk, 8, 1800), ('zuckerstange', 'Zuckerstange', zuckerstange, 1, 600), ('lebkuchen', 'Lebkuchen', lebkuchen, 1, 600),
         ('glitch', 'Glitch', glitch, 8, 2200), ('honig', 'Honigwabe', honig, 1, 500)]
if __name__ == '__main__':
    prev = Image.new('RGBA', (60 * len(CAPES), 90), (40, 42, 48, 255))
    for i, (cid, name, fn, fr, price) in enumerate(CAPES):
        im = cape(fn, fr); im.save(OUT + cid + '.png')
        prev.alpha_composite(im.crop((1, 1, 11, 17)).resize((50, 80), Image.NEAREST), (i * 60 + 5, 5))
    prev.save('/tmp/cosgen/capes.png')
